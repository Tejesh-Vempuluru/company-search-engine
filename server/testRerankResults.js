
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');

const {
  getReranker,
  scorePair
} = require('./reranker');

const {
  rerankResults,
  MAX_RERANK_CANDIDATES
} = require('./services/rerankResults');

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
  console.log('===== RERANKING SERVICE TESTS =====\n');

  const query =
    'How can I prevent dangling pointers in C++?';

  const candidates = [
    {
      chunk_id: 101,
      chunk_text:
        'A dangling pointer refers to deallocated memory.',
      document_id: 1,
      filename: 'cpp.pdf',
      rank: 1,
      rrf_score: 0.032787,
      keyword_rank: 1,
      semantic_rank: 1,
      matched_by: 'both',
      score: 0.032787,
      search_type: 'hybrid'
    },
    {
      chunk_id: 102,
      chunk_text:
        'A stack follows the Last In First Out principle.',
      document_id: 1,
      filename: 'cpp.pdf',
      rank: 2,
      rrf_score: 0.032258,
      keyword_rank: 2,
      semantic_rank: 2,
      matched_by: 'both',
      score: 0.032258,
      search_type: 'hybrid'
    },
    {
      chunk_id: 103,
      chunk_text:
        'Use smart pointers and avoid accessing freed memory to prevent dangling pointers in C++.',
      document_id: 2,
      filename: 'memory.pdf',
      rank: 3,
      rrf_score: 0.031498,
      keyword_rank: 4,
      semantic_rank: 3,
      matched_by: 'both',
      score: 0.031498,
      search_type: 'hybrid'
    }
  ];

  const originalCandidates =
    JSON.parse(JSON.stringify(candidates));

  console.log('Loading reranker...');

  await getReranker();

  console.log('Reranker ready.\n');

  const start = performance.now();

  const results = await rerankResults(
    query,
    candidates,
    3
  );

  const elapsed = performance.now() - start;

  // Test 1
  await test('Model instance is reused', async () => {
    const first = await getReranker();
    const second = await getReranker();

    assert.strictEqual(first, second);
  });

  // Test 2
  await test('All candidates receive finite scores', () => {
    assert.equal(results.length, candidates.length);

    for (const result of results) {
      assert.ok(Number.isFinite(result.rerank_score));
    }
  });

  // Test 3
  await test('Directly relevant passage ranks first', () => {
    assert.equal(results[0].chunk_id, 103);
  });

  // Test 4
  await test('Unrelated passage ranks last', () => {
    assert.equal(
      results[results.length - 1].chunk_id,
      102
    );
  });

  // Test 5
  await test('Results are sorted by descending score', () => {
    for (let i = 1; i < results.length; i++) {
      assert.ok(
        results[i - 1].rerank_score >=
        results[i].rerank_score
      );
    }
  });

  // Test 6
  await test('Final ranks are sequential', () => {
    results.forEach((result, index) => {
      assert.equal(result.rank, index + 1);
    });
  });

  // Test 7
  await test('Previous ranks are preserved', () => {
    for (const result of results) {
      const originalIndex = candidates.findIndex(
        candidate =>
          candidate.chunk_id === result.chunk_id
      );

      assert.equal(
        result.previous_rank,
        originalIndex + 1
      );
    }
  });

  // Test 8
  await test('Rank changes are calculated correctly', () => {
    for (const result of results) {
      assert.equal(
        result.rank_change,
        result.previous_rank - result.rank
      );
    }

    assert.equal(results[0].rank_change, 2);
  });

  // Test 9
  await test('Original hybrid metadata is preserved', () => {
    const fields = [
      'chunk_id',
      'chunk_text',
      'document_id',
      'filename',
      'rrf_score',
      'keyword_rank',
      'semantic_rank',
      'matched_by'
    ];

    for (const result of results) {
      const original = candidates.find(
        candidate =>
          candidate.chunk_id === result.chunk_id
      );

      for (const field of fields) {
        assert.deepEqual(
          result[field],
          original[field]
        );
      }
    }
  });

  // Test 10
  await test('Reranked result fields are correct', () => {
    for (const result of results) {
      assert.equal(result.search_type, 'reranked');

      assert.equal(
        result.score,
        result.rerank_score
      );
    }
  });

  // Test 11
  await test('Original candidates are not modified', () => {
    assert.deepEqual(
      candidates,
      originalCandidates
    );
  });

  // Test 12
  await test('Custom result limit works', async () => {
    const limited = await rerankResults(
      query,
      candidates,
      2
    );

    assert.equal(limited.length, 2);

    assert.deepEqual(
      limited.map(result => result.chunk_id),
      results.slice(0, 2).map(result => result.chunk_id)
    );
  });

  // Test 13
  await test('Empty candidate list returns empty results', async () => {
    const empty = await rerankResults(query, []);

    assert.deepEqual(empty, []);
  });

  // Test 14
  await test('Invalid queries are rejected', async () => {
    const invalidQueries = [
      '',
      '   ',
      null,
      undefined,
      123
    ];

    for (const invalidQuery of invalidQueries) {
      await assert.rejects(
        () => rerankResults(
          invalidQuery,
          candidates
        ),
        /Query must be a non-empty string/
      );
    }
  });

  // Test 15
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
      await assert.rejects(
        () => rerankResults(
          query,
          candidates,
          limit
        ),
        /Result limit must be between/
      );
    }
  });

  // Test 16
  await test('Invalid candidate arrays are rejected', async () => {
    for (const invalid of [null, {}, 'text', 123]) {
      await assert.rejects(
        () => rerankResults(query, invalid),
        /Candidates must be an array/
      );
    }
  });

  // Test 17
  await test('Invalid candidate IDs are rejected', async () => {
    for (const id of [0, -1, 1.5, '101', null]) {
      await assert.rejects(
        () => rerankResults(query, [
          {
            chunk_id: id,
            chunk_text: 'Valid passage.'
          }
        ]),
        /Invalid candidate chunk ID/
      );
    }
  });

  // Test 18
  await test('Invalid candidate text is rejected', async () => {
    for (const text of ['', '   ', null, 123]) {
      await assert.rejects(
        () => rerankResults(query, [
          {
            chunk_id: 101,
            chunk_text: text
          }
        ]),
        /Invalid candidate chunk text/
      );
    }
  });

  // Test 19
  await test('Duplicate candidate IDs are rejected', async () => {
    await assert.rejects(
      () => rerankResults(query, [
        candidates[0],
        candidates[0]
      ]),
      /Duplicate candidate chunk ID/
    );
  });

  // Test 20
  await test('Maximum candidate limit is enforced', async () => {
    const oversized = Array.from(
      { length: MAX_RERANK_CANDIDATES + 1 },
      (_, index) => ({
        chunk_id: index + 1,
        chunk_text: 'Sample passage.'
      })
    );

    await assert.rejects(
      () => rerankResults(query, oversized),
      /Cannot rerank more than/
    );
  });

  // Test 21
  await test('Equal scores preserve previous ordering', async () => {
    const identicalPassages = [
      {
        chunk_id: 201,
        chunk_text: 'A dangling pointer refers to freed memory.'
      },
      {
        chunk_id: 202,
        chunk_text: 'A dangling pointer refers to freed memory.'
      }
    ];

    const tied = await rerankResults(
      query,
      identicalPassages
    );

    assert.equal(
      tied[0].rerank_score,
      tied[1].rerank_score
    );

    assert.deepEqual(
      tied.map(result => result.chunk_id),
      [201, 202]
    );
  });

  // Test 22
  await test('Long passages produce finite scores', async () => {
    const longPassage =
      'Smart pointers help manage object lifetimes. ' +
      'Memory management is important in C++. '.repeat(300);

    const score = await scorePair(
      query,
      longPassage
    );

    assert.ok(Number.isFinite(score));
  });

  console.log('\n===== SAMPLE RERANKED RESULTS =====');

  console.table(
    results.map(result => ({
      chunk_id: result.chunk_id,
      previous_rank: result.previous_rank,
      new_rank: result.rank,
      rank_change: result.rank_change,
      rrf_score: result.rrf_score.toFixed(6),
      rerank_score: result.rerank_score.toFixed(6)
    }))
  );

  console.log('\n===== PERFORMANCE =====');

  console.log(
    `Reranking 3 candidates: ${elapsed.toFixed(2)} ms`
  );

  console.log(
    `Average per candidate: ${(elapsed / candidates.length).toFixed(2)} ms`
  );

  console.log(
    `Process memory (RSS): ${(process.memoryUsage().rss / 1024 / 1024).toFixed(2)} MB`
  );

  console.log('\n===== TEST SUMMARY =====');

  console.log('Passed:', passed);
  console.log('Failed:', failed);

  if (failed > 0) {
    process.exitCode = 1;
  } else {
    console.log('All reranking tests passed.');
  }
}

main().catch(error => {
  console.error('Fatal test error:', error);
  process.exitCode = 1;
});
