
const assert = require('node:assert/strict');

const BASE_URL = 'http://localhost:5000/api';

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

async function search(endpoint, body) {
  const response = await fetch(
    `${BASE_URL}${endpoint}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    }
  );

  return {
    status: response.status,
    data: await response.json()
  };
}

async function main() {
  console.log('===== RERANKED SEARCH API TESTS =====\n');

  const query =
    'How can I prevent dangling pointers in C++?';

  let results;

  // Test 1
  await test('Reranked endpoint returns HTTP 200', async () => {
    const response = await search('/search/reranked', {
      query,
      limit: 5
    });

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data));
    assert.ok(response.data.length > 0);
    assert.ok(response.data.length <= 5);

    results = response.data;
  });

  // Test 2
  await test('Response contains reranking metadata', () => {
    assert.ok(results);

    for (const result of results) {
      assert.equal(result.search_type, 'reranked');
      assert.ok(Number.isFinite(result.rerank_score));
      assert.ok(Number.isFinite(result.rrf_score));
      assert.ok(Number.isInteger(result.previous_rank));

      assert.equal(
        result.rank_change,
        result.previous_rank - result.rank
      );
    }
  });

  // Test 3
  await test('Results are correctly ranked', () => {
    assert.ok(results);

    results.forEach((result, index) => {
      assert.equal(result.rank, index + 1);

      if (index > 0) {
        assert.ok(
          results[index - 1].rerank_score >=
          result.rerank_score
        );
      }
    });
  });

  // Test 4
  await test('Default result limit works', async () => {
    const response = await search('/search/reranked', {
      query
    });

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data));
    assert.ok(response.data.length > 0);
    assert.ok(response.data.length <= 10);
  });

  // Test 5
  await test('Empty query returns HTTP 400', async () => {
    const response = await search('/search/reranked', {
      query: ''
    });

    assert.equal(response.status, 400);
    assert.ok(response.data.error);
  });

  // Test 6
  await test('Missing query returns HTTP 400', async () => {
    const response = await search('/search/reranked', {});

    assert.equal(response.status, 400);
    assert.ok(response.data.error);
  });

  // Test 7
  await test('Invalid limits return HTTP 400', async () => {
    for (const limit of [0, -1, 51, 2.5, '10']) {
      const response = await search('/search/reranked', {
        query,
        limit
      });

      assert.equal(response.status, 400);
      assert.ok(response.data.error);
    }
  });

  // Test 8
  await test('Keyword endpoint still works', async () => {
    const response = await search('/search', {
      query: 'dangling pointer',
      limit: 5
    });

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data));
    assert.ok(response.data.length > 0);

    for (const result of response.data) {
      assert.equal(result.search_type, 'keyword');
    }
  });

  // Test 9
  await test('Semantic endpoint still works', async () => {
    const response = await search('/search/semantic', {
      query: 'dangling pointer',
      limit: 5
    });

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data));
    assert.ok(response.data.length > 0);

    for (const result of response.data) {
      assert.equal(result.search_type, 'semantic');
    }
  });

  // Test 10
  await test('Hybrid endpoint still works', async () => {
    const response = await search('/search/hybrid', {
      query: 'dangling pointer',
      limit: 5
    });

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data));
    assert.ok(response.data.length > 0);

    for (const result of response.data) {
      assert.equal(result.search_type, 'hybrid');
    }
  });

  if (results) {
    console.log('\n===== SAMPLE API RESULTS =====');

    console.table(
      results.map(result => ({
        chunk_id: result.chunk_id,
        rank: result.rank,
        previous_rank: result.previous_rank,
        rank_change: result.rank_change,
        rrf_score: result.rrf_score.toFixed(6),
        rerank_score: result.rerank_score.toFixed(6)
      }))
    );

    console.log('\n===== TOP RESULT =====');

    console.log('Document:', results[0].filename);
    console.log('Chunk ID:', results[0].chunk_id);
    console.log(results[0].chunk_text);
  }

  console.log('\n===== TEST SUMMARY =====');
  console.log('Passed:', passed);
  console.log('Failed:', failed);

  if (failed > 0) {
    process.exitCode = 1;
  } else {
    console.log('All reranked search API tests passed.');
  }
}

main().catch(error => {
  console.error('Fatal test error:', error);
  process.exitCode = 1;
});
