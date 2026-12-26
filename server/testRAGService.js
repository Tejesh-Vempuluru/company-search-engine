const assert = require('node:assert/strict');

const db = require('./db');

const {
  askQuestion,
  RAG_RETRIEVAL_LIMIT,
  NO_ANSWER_MESSAGE
} = require('./services/ragService');

const {
  checkLLMHealth,
  CONTEXT_WINDOW,
  MAX_OUTPUT_TOKENS,
  MODEL_NAME
} = require('./services/llmService');

const {
  DEFAULT_MAX_CHUNKS,
  DEFAULT_CONTEXT_BUDGET
} = require('./services/contextSelector');

const {
  extractCitationIDs
} = require('./services/answerValidator');

let passed = 0;
let failed = 0;

const summary = [];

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

async function runQuestion(question) {
  const result = await askQuestion(question);

  console.log(`Question: ${question}`);
if (!result.success) {
    console.log("RAG failure details:");
    console.dir(result, { depth: null });
}

  assert.equal(
    result.success,
    true,
    result.error || 'RAG request failed.'
  );

  console.log(`Status: ${result.status}`);

  console.log(`Answer: ${result.answer}`);

  console.log(`Model: ${result.model}`);

  if (result.reason) {
    console.log(`Reason: ${result.reason}`);
  }

  console.log('\n===== SOURCES =====');

  console.table(
    result.sources.map(source => ({
      source_id: source.source_id,
      chunk_id: source.chunk_id,
      filename: source.filename,
      rank: source.rank
    }))
  );

  for (const source of result.sources) {
    console.log(
      `\n[${source.source_id}] ${source.filename}`
    );

    console.log(source.chunk_text);
  }

  console.log('\n===== PIPELINE STATISTICS =====');

  console.table(result.stats);

  summary.push({
    question,
    status: result.status,
    retrieved: result.stats.retrieved_candidates,
    selected: result.stats.selected_chunks,
    included: result.stats.included_sources,
    cited: result.stats.cited_sources,
    prompt_tokens: result.stats.actual_prompt_tokens,
    output_tokens: result.stats.generated_tokens,
    llm_called: result.stats.llm_called,
    total_ms: result.stats.total_latency_ms.toFixed(2)
  });

  return result;
}

function verifyStatistics(result) {
  const stats = result.stats;

  for (const field of [
    'retrieval_latency_ms',
    'context_selection_latency_ms',
    'prompt_building_latency_ms',
    'generation_latency_ms',
     'answer_validation_latency_ms',
    'total_latency_ms'
  ]) {
    assert.ok(
      Number.isFinite(stats[field]) &&
      stats[field] >= 0,
      `Invalid statistic: ${field}`
    );
  }

  assert.ok(
    stats.retrieved_candidates <=
      RAG_RETRIEVAL_LIMIT
  );

  assert.ok(
    stats.selected_chunks <=
      DEFAULT_MAX_CHUNKS
  );

  assert.ok(
    stats.estimated_context_tokens <=
      DEFAULT_CONTEXT_BUDGET
  );

  assert.equal(
    stats.included_sources +
      stats.excluded_sources,
    stats.selected_chunks
  );

   assert.ok(
  Number.isSafeInteger(stats.cited_sources) &&
  stats.cited_sources >= 0
);

assert.ok(
  stats.cited_sources <= stats.included_sources
);

assert.equal(
  result.sources.length,
  stats.cited_sources
);

if (result.status === 'insufficient_information') {
  assert.equal(stats.cited_sources, 0);

  assert.deepEqual(result.citation_ids, []);
}

  if (stats.llm_called) {
    assert.ok(stats.actual_prompt_tokens > 0);

    assert.ok(stats.generated_tokens > 0);

    assert.ok(
      stats.generated_tokens <= MAX_OUTPUT_TOKENS
    );

    assert.ok(
      stats.actual_prompt_tokens +
        stats.generated_tokens <= CONTEXT_WINDOW
    );
  } else {
    assert.equal(stats.actual_prompt_tokens, 0);
    assert.equal(stats.generated_tokens, 0);
    assert.equal(stats.generation_latency_ms, 0);
  }
}

function verifySources(result) {
  const sourceIDs = result.sources.map(
  source => source.source_id
);

assert.equal(
  new Set(sourceIDs).size,
  sourceIDs.length
);

for (const id of sourceIDs) {
  assert.ok(
    Number.isSafeInteger(id) &&
    id > 0 &&
    id <= result.stats.included_sources
  );
}

const answerCitationIDs =
  extractCitationIDs(result.answer);

assert.deepEqual(
  result.citation_ids,
  answerCitationIDs
);

assert.deepEqual(
  [...sourceIDs].sort((a, b) => a - b),
  [...answerCitationIDs].sort((a, b) => a - b)
);

  const chunkIDs = result.sources.map(
    source => source.chunk_id
  );

  assert.equal(
    new Set(chunkIDs).size,
    chunkIDs.length
  );

  for (const source of result.sources) {
    const stored = db.prepare(`
      SELECT
        c.id AS chunk_id,
        c.document_id,
        c.chunk_text,
        d.filename
      FROM chunks c
      JOIN documents d
        ON c.document_id = d.id
      WHERE c.id = ?
    `).get(source.chunk_id);

    assert.ok(
      stored,
      'Source chunk not found in SQLite.'
    );

    assert.equal(
      stored.document_id,
      source.document_id
    );

    assert.equal(
      stored.filename,
      source.filename
    );

    assert.equal(
      stored.chunk_text.trim(),
      source.chunk_text
    );
  }
}

function verifyAnswered(result) {
  assert.equal(result.status, 'answered');

  assert.ok(
    typeof result.answer === 'string' &&
    result.answer.trim().length > 0
  );

  assert.ok(result.sources.length > 0);

  assert.equal(result.model, MODEL_NAME);

  assert.equal(result.stats.llm_called, true);

  assert.equal(
  result.sources.length,
  result.stats.cited_sources
);

assert.ok(
  result.sources.length <=
    result.stats.included_sources
);

assert.ok(
  result.citation_ids.length > 0,
  'Generated answer must contain citations.'
);

  verifyStatistics(result);

  verifySources(result);
}

async function main() {
  console.log('===== RAG SERVICE TEST =====');

  const health = await checkLLMHealth();

  assert.equal(
    health.available,
    true,
    health.error || 'Ollama is unavailable.'
  );

  console.log('Ollama is ready.');

  // TEST 1

  await test(
    'Answer dangling pointer question',
    async () => {
      const result = await runQuestion(
        'What is a dangling pointer?'
      );

      verifyAnswered(result);
    }
  );

  // TEST 2

  await test(
    'Answer dangling pointer prevention question',
    async () => {
      const result = await runQuestion(
        'How can I prevent dangling pointers in C++?'
      );

      verifyAnswered(result);
    }
  );

  // TEST 3

  await test(
    'Answer stack and heap memory question',
    async () => {
      const result = await runQuestion(
        'What is the difference between stack and heap memory?'
      );

      verifyAnswered(result);
    }
  );

  // TEST 4

  await test(
    'Answer polymorphism question',
    async () => {
      const result = await runQuestion(
        'What is polymorphism in C++?'
      );

      verifyAnswered(result);
    }
  );

  // TEST 5

  await test(
    'Handle unrelated question',
    async () => {
      const result = await runQuestion(
        'How do penguins survive in Antarctica?'
      );

      assert.equal(
        result.status,
        'insufficient_information'
      );

      assert.equal(
        result.answer,
        NO_ANSWER_MESSAGE
      );

      assert.deepEqual(result.sources, []);

      verifyStatistics(result);

      if (result.stats.retrieved_candidates === 0) {
        assert.equal(
          result.stats.llm_called,
          false
        );

        assert.equal(
          result.reason,
          'NO_RETRIEVAL_RESULTS'
        );
      }
    }
  );

  // TEST 6

  await test(
    'Handle unanswerable company revenue question',
    async () => {
      const result = await runQuestion(
        'What was the annual revenue of the company in 2025?'
      );

      assert.equal(
        result.status,
        'insufficient_information'
      );

      assert.equal(
        result.answer,
        NO_ANSWER_MESSAGE
      );

      assert.deepEqual(result.sources, []);

      verifyStatistics(result);
    }
  );

  // TEST 7

  await test(
    'Reject invalid questions',
    async () => {
      for (const question of [
        '',
        '   ',
        null,
        undefined,
        123,
        {},
        []
      ]) {
        const result = await askQuestion(question);

        assert.equal(result.success, false);

        assert.match(
          result.error,
          /Question must be a non-empty string/
        );
      }
    }
  );

  // TEST 8

  await test(
    'Reject excessively long question',
    async () => {
      const result = await askQuestion(
        'a'.repeat(501)
      );

      assert.equal(result.success, false);

      assert.match(
        result.error,
        /Question must not exceed/
      );
    }
  );

  console.log('\n===== OVERALL SUMMARY =====');

  console.table(summary);

  console.log('\n===== FINAL TEST SUMMARY =====');

  console.log(`Total tests: ${passed + failed}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close();
  });