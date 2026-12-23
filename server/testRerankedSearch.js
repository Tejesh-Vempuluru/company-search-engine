
const assert = require('node:assert/strict');

const db = require('./db');

const { getReranker } = require('./reranker');

const {
  hybridSearch
} = require('./services/hybridSearch');

const {
  rerankedSearch
} = require('./services/rerankedSearch');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();

    passed++;

    console.log(`PASS: ${name}`);
  } catch (error) {
    failed++;

    console.error(`FAIL: ${name}`);
    console.error(error.message);
  }
}

async function main() {
  console.log(
    '===== RERANKED SEARCH INTEGRATION TESTS =====\n'
  );

  const query =
    'How can I prevent dangling pointers in C++?';

  console.log('Loading Cross-Encoder...');

  await getReranker();

  console.log('Cross-Encoder ready.');

  console.log('\nQuery:', query);

  const hybridResponse = await hybridSearch(
    query,
    20
  );

  assert.equal(hybridResponse.success, true);

  const response = await rerankedSearch(query);

  assert.equal(response.success, true);

  const results = response.results;
  const stats = response.stats;

  // Test 1
  await test('Valid query returns results', () => {
    assert.ok(results.length > 0);
  });

  // Test 2
  await test('Default result limit is respected', () => {
    assert.ok(results.length <= 10);
  });

  // Test 3
  await test('Result chunk IDs are unique', () => {
    const ids = results.map(
      result => result.chunk_id
    );

    assert.equal(
      new Set(ids).size,
      ids.length
    );
  });

  // Test 4
  await test('Results originate from hybrid candidates', () => {
    const candidateIds = new Set(
      hybridResponse.results.map(
        result => result.chunk_id
      )
    );

    for (const result of results) {
      assert.ok(
        candidateIds.has(result.chunk_id)
      );
    }
  });

  // Test 5
  await test('Results are sorted by reranking score', () => {
    for (let i = 1; i < results.length; i++) {
      assert.ok(
        results[i - 1].rerank_score >=
        results[i].rerank_score
      );
    }
  });

  // Test 6
  await test('All relevance scores are finite', () => {
    for (const result of results) {
      assert.ok(
        Number.isFinite(result.rerank_score)
      );
    }
  });

  // Test 7
  await test('Original hybrid ranks are preserved', () => {
    for (const result of results) {
      const original = hybridResponse.results.find(
        candidate =>
          candidate.chunk_id === result.chunk_id
      );

      assert.equal(
        result.previous_rank,
        original.rank
      );

      assert.equal(
        result.rrf_score,
        original.rrf_score
      );
    }
  });

  // Test 8
  await test('Rank changes are correct', () => {
    results.forEach((result, index) => {
      assert.equal(result.rank, index + 1);

      assert.equal(
        result.rank_change,
        result.previous_rank - result.rank
      );
    });
  });

  // Test 9
  await test('Result metadata is preserved', () => {
    for (const result of results) {
      const original = hybridResponse.results.find(
        candidate =>
          candidate.chunk_id === result.chunk_id
      );

      const fields = [
        'document_id',
        'filename',
        'chunk_text',
        'keyword_rank',
        'semantic_rank',
        'keyword_score',
        'semantic_score',
        'matched_by',
        'chunk_index',
        'estimated_tokens',
        'start_offset',
        'end_offset'
      ];

      for (const field of fields) {
        assert.deepEqual(
          result[field],
          original[field]
        );
      }

      assert.equal(
        result.search_type,
        'reranked'
      );

      assert.equal(
        result.score,
        result.rerank_score
      );
    }
  });

  // Test 10
  await test('Candidate statistics are correct', () => {
    assert.equal(
      stats.rerank_candidate_limit,
      20
    );

    assert.equal(
      stats.rerank_candidates,
      hybridResponse.results.length
    );

    assert.equal(
      stats.returned_results,
      results.length
    );

    assert.equal(
      stats.promoted_results +
      stats.demoted_results +
      stats.unchanged_results,
      results.length
    );
  });

  // Test 11
  await test('Latency statistics are valid', () => {
    const fields = [
      'hybrid_latency_ms',
      'rerank_latency_ms',
      'total_latency_ms'
    ];

    for (const field of fields) {
      assert.ok(Number.isFinite(stats[field]));
      assert.ok(stats[field] >= 0);
    }

    assert.ok(
      stats.total_latency_ms >=
      stats.hybrid_latency_ms +
      stats.rerank_latency_ms
    );
  });

  // Test 12
  await test('Custom result limit works', async () => {
    const custom = await rerankedSearch(
      query,
      3
    );

    assert.equal(custom.success, true);

    assert.equal(
      custom.results.length,
      Math.min(3, hybridResponse.results.length)
    );

    assert.deepEqual(
      custom.results.map(result => result.chunk_id),
      results.slice(0, 3).map(result => result.chunk_id)
    );
  });

  // Test 13
  await test('Invalid queries are rejected', async () => {
    const invalidQueries = [
      '',
      '   ',
      null,
      123,
      '!!!',
      'a'.repeat(501)
    ];

    for (const invalidQuery of invalidQueries) {
      const invalid = await rerankedSearch(
        invalidQuery
      );

      assert.equal(invalid.success, false);
      assert.ok(invalid.error);
    }
  });

  // Test 14
  await test('Invalid result limits are rejected', async () => {
    const invalidLimits = [
      0,
      -1,
      51,
      2.5,
      '10',
      null
    ];

    for (const limit of invalidLimits) {
      const invalid = await rerankedSearch(
        query,
        limit
      );

      assert.equal(invalid.success, false);
      assert.ok(invalid.error);
    }
  });

  // Test 15
  await test('SQLite document metadata matches results', () => {
    const statement = db.prepare(`
      SELECT
        c.chunk_text,
        c.document_id,
        d.filename
      FROM chunks c
      JOIN documents d
        ON c.document_id = d.id
      WHERE c.id = ?
    `);

    for (const result of results) {
      const row = statement.get(result.chunk_id);

      assert.ok(row);

      assert.equal(
        row.chunk_text,
        result.chunk_text
      );

      assert.equal(
        row.document_id,
        result.document_id
      );

      assert.equal(
        row.filename,
        result.filename
      );
    }
  });

  // Test 16
  await test('Unrelated query is handled without crashing', async () => {
    const unrelated = await rerankedSearch(
      'How do penguins survive in Antarctica?',
      5
    );

    assert.equal(unrelated.success, true);

    assert.ok(
      Array.isArray(unrelated.results)
    );

    console.log(
      '  Unrelated query result count:',
      unrelated.results.length
    );
  });

  console.log('\n===== BEFORE RERANKING =====');

  console.table(
    hybridResponse.results.map(result => ({
      rank: result.rank,
      chunk_id: result.chunk_id,
      rrf_score: result.rrf_score.toFixed(6),
      preview: result.chunk_text
        .replace(/\s+/g, ' ')
        .slice(0, 90)
    }))
  );

  console.log('\n===== AFTER RERANKING =====');

  console.table(
    results.map(result => ({
      rank: result.rank,
      chunk_id: result.chunk_id,
      previous_rank: result.previous_rank,
      rank_change: result.rank_change,
      rerank_score: result.rerank_score.toFixed(6)
    }))
  );

  console.log('\n===== TOP 3 RERANKED CHUNKS =====');

  for (const result of results.slice(0, 3)) {
    console.log(`\nRank: ${result.rank}`);
    console.log(`Chunk ID: ${result.chunk_id}`);
    console.log(`Document: ${result.filename}`);

    console.log(
      `Previous rank: ${result.previous_rank}`
    );

    console.log(
      `Rerank score: ${result.rerank_score.toFixed(6)}`
    );

    console.log(result.chunk_text);
  }

  console.log('\n===== SEARCH STATISTICS =====');

  console.log(stats);

  console.log('\n===== TEST SUMMARY =====');

  console.log('Passed:', passed);
  console.log('Failed:', failed);

  if (failed > 0) {
    process.exitCode = 1;
  } else {
    console.log(
      'All reranked search integration tests passed.'
    );
  }
}

main()
  .catch(error => {
    console.error('Fatal test error:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close();
  });
