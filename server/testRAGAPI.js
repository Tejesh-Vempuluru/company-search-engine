const assert = require('node:assert/strict');

const {
  extractCitationIDs
} = require('./services/answerValidator');

const {
  NO_ANSWER_MESSAGE
} = require('./services/ragService');

const {
  MODEL_NAME
} = require('./services/llmService');

const BASE_URL = 'http://localhost:5000/api';

const REQUEST_TIMEOUT_MS = 240000;

let passed = 0;
let failed = 0;

async function post(path, body) {
  const response = await fetch(
    `${BASE_URL}${path}`,
    {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify(body),

      signal: AbortSignal.timeout(
        REQUEST_TIMEOUT_MS
      )
    }
  );

  const data = await response.json();

  return {
    status: response.status,
    data
  };
}

async function test(name, callback) {
  console.log('\n========================================');
  console.log(`TEST: ${name}`);
  console.log('========================================');

  try {
    await callback();

    passed++;

    console.log(`PASS: ${name}`);
  } catch (error) {
    failed++;

    console.error(`FAIL: ${name}`);
    console.error(error.message);
  }
}

let answeredResponse;

let insufficientResponse;

async function main() {
  console.log('===== RAG API TEST =====');

  // TEST 1

  await test(
    'Generate answer through REST API',
    async () => {
      const result = await post('/ask', {
        question: 'What is a dangling pointer?'
      });

      assert.equal(
        result.status,
        200,
        JSON.stringify(result.data)
      );

      assert.equal(result.data.success, true);

      assert.equal(
        result.data.status,
        'answered'
      );

      assert.ok(
        typeof result.data.answer === 'string' &&
        result.data.answer.trim().length > 0
      );

      answeredResponse = result.data;

      console.log(
        'Answer:',
        result.data.answer
      );
    }
  );

  // TEST 2

  await test(
    'Return valid citation IDs',
    async () => {
      assert.ok(
        answeredResponse,
        'Previous answer request failed.'
      );

      const citations = extractCitationIDs(
        answeredResponse.answer
      );

      assert.ok(citations.length > 0);

      assert.deepEqual(
        answeredResponse.citation_ids,
        citations
      );
    }
  );

  // TEST 3

  await test(
    'Return only cited document sources',
    async () => {
      assert.ok(answeredResponse);

      const sources =
        answeredResponse.sources;

      assert.ok(Array.isArray(sources));

      assert.ok(sources.length > 0);

      const sourceIDs = sources.map(
        source => source.source_id
      );

      assert.deepEqual(
        [...sourceIDs].sort((a, b) => a - b),

        [...answeredResponse.citation_ids]
          .sort((a, b) => a - b)
      );

      for (const source of sources) {
        assert.ok(
          Number.isSafeInteger(source.chunk_id)
        );

        assert.ok(
          Number.isSafeInteger(source.document_id)
        );

        assert.ok(
          typeof source.filename === 'string' &&
          source.filename.length > 0
        );

        assert.ok(
          typeof source.chunk_text === 'string' &&
          source.chunk_text.length > 0
        );
      }

      console.table(
        sources.map(source => ({
          source_id: source.source_id,
          chunk_id: source.chunk_id,
          filename: source.filename
        }))
      );
    }
  );

  // TEST 4

  await test(
    'Return model and pipeline statistics',
    async () => {
      assert.ok(answeredResponse);

      assert.equal(
        answeredResponse.model,
        MODEL_NAME
      );

      const stats = answeredResponse.stats;

      assert.equal(stats.llm_called, true);

      assert.ok(
        Number.isFinite(stats.total_latency_ms)
      );

      assert.ok(stats.total_latency_ms >= 0);

      assert.ok(stats.actual_prompt_tokens > 0);

      assert.ok(stats.generated_tokens > 0);

      assert.equal(
        stats.cited_sources,
        answeredResponse.sources.length
      );

      assert.ok(
        stats.cited_sources <=
        stats.included_sources
      );

      console.table(stats);
    }
  );

  // TEST 5

  await test(
    'Handle insufficient information',
    async () => {
      const result = await post('/ask', {
        question:
          'How do penguins survive in Antarctica?'
      });

      assert.equal(
        result.status,
        200,
        JSON.stringify(result.data)
      );

      assert.equal(result.data.success, true);

      assert.equal(
        result.data.status,
        'insufficient_information'
      );

      assert.equal(
        result.data.answer,
        NO_ANSWER_MESSAGE
      );

      insufficientResponse = result.data;

      console.log(
        'Answer:',
        result.data.answer
      );
    }
  );

  // TEST 6

  await test(
    'Return no citations for insufficient information',
    async () => {
      assert.ok(insufficientResponse);

      assert.deepEqual(
        insufficientResponse.sources,
        []
      );

      assert.deepEqual(
        insufficientResponse.citation_ids,
        []
      );

      assert.equal(
        insufficientResponse.stats.cited_sources,
        0
      );
    }
  );

  // TEST 7

  await test(
    'Reject empty question',
    async () => {
      const result = await post('/ask', {
        question: ''
      });

      assert.equal(result.status, 400);

      assert.equal(result.data.success, false);

      assert.equal(
        result.data.code,
        'INVALID_QUESTION'
      );
    }
  );

  // TEST 8

  await test(
    'Reject whitespace-only question',
    async () => {
      const result = await post('/ask', {
        question: '    '
      });

      assert.equal(result.status, 400);

      assert.equal(result.data.success, false);
    }
  );

  // TEST 9

  await test(
    'Reject missing question',
    async () => {
      const result = await post('/ask', {});

      assert.equal(result.status, 400);

      assert.equal(result.data.success, false);
    }
  );

  // TEST 10

  await test(
    'Reject invalid question types',
    async () => {
      for (const question of [
        null,
        123,
        {},
        [],
        true
      ]) {
        const result = await post('/ask', {
          question
        });

        assert.equal(result.status, 400);

        assert.equal(result.data.success, false);
      }
    }
  );

  // TEST 11

  await test(
    'Reject excessively long question',
    async () => {
      const result = await post('/ask', {
        question: 'a'.repeat(501)
      });

      assert.equal(result.status, 400);

      assert.equal(result.data.success, false);

      assert.match(
        result.data.error,
        /Question must not exceed/
      );
    }
  );

  // TEST 12

  await test(
    'Keyword search regression',
    async () => {
      const result = await post('/search', {
        query: 'dangling pointer',
        limit: 5
      });

      assert.equal(result.status, 200);

      assert.ok(Array.isArray(result.data));

      assert.ok(result.data.length > 0);
    }
  );

  // TEST 13

  await test(
    'Semantic search regression',
    async () => {
      const result = await post(
        '/search/semantic',
        {
          query: 'What is a dangling pointer?',
          limit: 5
        }
      );

      assert.equal(result.status, 200);

      assert.ok(Array.isArray(result.data));

      assert.ok(result.data.length > 0);
    }
  );

  // TEST 14

  await test(
    'Hybrid search regression',
    async () => {
      const result = await post(
        '/search/hybrid',
        {
          query: 'What is a dangling pointer?',
          limit: 5
        }
      );

      assert.equal(result.status, 200);

      assert.ok(Array.isArray(result.data));

      assert.ok(result.data.length > 0);
    }
  );

  // TEST 15

  await test(
    'Reranked search regression',
    async () => {
      const result = await post(
        '/search/reranked',
        {
          query: 'What is a dangling pointer?',
          limit: 5
        }
      );

      assert.equal(result.status, 200);

      assert.ok(Array.isArray(result.data));

      assert.ok(result.data.length > 0);
    }
  );

  console.log('\n===== FINAL TEST SUMMARY =====');

  console.log(`Total tests: ${passed + failed}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});