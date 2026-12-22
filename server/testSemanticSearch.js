
const assert = require('node:assert/strict');
const db = require('./db');

const {
    semanticSearch,
    SIMILARITY_THRESHOLD
} = require('./services/semanticSearch');

async function runTests() {
    console.log('\n===== SEMANTIC SEARCH TESTS =====\n');

    // Test 1: Valid semantic search.
    const result = await semanticSearch(
        'What is a dangling pointer?'
    );

    assert.equal(result.success, true);
    assert.ok(result.results.length > 0);

    console.log('PASS: Valid semantic search');

    // Test 2: Default result limit.
    assert.ok(result.results.length <= 10);

    console.log('PASS: Default result limit');

    // Test 3: Verify result fields.
    for (const item of result.results) {
        assert.ok(Number.isSafeInteger(item.chunk_id));
        assert.ok(Number.isSafeInteger(item.document_id));
        assert.equal(typeof item.chunk_text, 'string');
        assert.equal(typeof item.filename, 'string');
        assert.ok(Number.isFinite(item.score));
        assert.equal(item.search_type, 'semantic');
    }

    console.log('PASS: Result structure');

    // Test 4: Similarity threshold.
    for (const item of result.results) {
        assert.ok(
            item.score >= SIMILARITY_THRESHOLD - 0.000001
        );
    }

    console.log('PASS: Similarity threshold');

    // Test 5: Ranking order.
    for (let i = 0; i < result.results.length; i++) {
        assert.equal(
            result.results[i].rank,
            i + 1
        );

        if (i > 0) {
            assert.ok(
                result.results[i - 1].score >=
                result.results[i].score
            );
        }
    }

    console.log('PASS: Ranking order');

    // Test 6: Custom result limit.
    const limited = await semanticSearch(
        'What is a dangling pointer?',
        3
    );

    assert.equal(limited.success, true);
    assert.equal(limited.results.length, 3);

    console.log('PASS: Custom result limit');

    // Test 7: Invalid queries.
    const invalidQueries = [
        '',
        '   ',
        null,
        123,
        'a'.repeat(501)
    ];

    for (const query of invalidQueries) {
        const invalid = await semanticSearch(query);

        assert.equal(invalid.success, false);
    }

    console.log('PASS: Invalid query validation');

    // Test 8: Invalid result limits.
    const invalidLimits = [
        0,
        -1,
        51,
        2.5,
        '10',
        null
    ];

    for (const limit of invalidLimits) {
        const invalid = await semanticSearch(
            'pointer',
            limit
        );

        assert.equal(invalid.success, false);
    }

    console.log('PASS: Invalid result limits');

    // Test 9: Verify SQLite metadata.
    const getChunk = db.prepare(`
        SELECT
            document_id,
            chunk_index,
            chunk_text
        FROM chunks
        WHERE id = ?
    `);

    for (const item of result.results) {
        const chunk = getChunk.get(item.chunk_id);

        assert.ok(chunk);

        assert.equal(
            item.document_id,
            chunk.document_id
        );

        assert.equal(
            item.chunk_index,
            chunk.chunk_index
        );

        assert.equal(
            item.chunk_text,
            chunk.chunk_text
        );
    }

    console.log('PASS: SQLite metadata verification');

 // Test 10: Unrelated query handling.
const unrelated = await semanticSearch(
    'How do penguins survive in Antarctica?'
);

assert.equal(unrelated.success, true);

assert.equal(
    unrelated.results.length,
    0,
    'Unexpected results for unrelated query.'
);

console.log('PASS: Unrelated query handling');

    console.log('\n===== SAMPLE RESULTS =====\n');

    console.table(
        result.results.slice(0, 5).map(item => ({
            rank: item.rank,
            chunk_id: item.chunk_id,
            filename: item.filename,
            score: item.score.toFixed(4),
            chunk_index: item.chunk_index
        }))
    );

    console.log('\nAll semantic search tests passed.');
}

runTests()
    .catch(error => {
        console.error('Test failed:', error);
        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
