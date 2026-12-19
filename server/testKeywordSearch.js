const assert = require('node:assert/strict');
const db = require('./db');

const {
    keywordSearch,
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT
} = require('./services/keywordSearch');

try {
    console.log('\n===== KEYWORD SEARCH SERVICE TEST =====\n');

    // Test 1: Valid search
    let response = keywordSearch(
        'What is a dangling pointer?'
    );

    assert.equal(response.success, true);
    assert.ok(response.results.length > 0);

    console.log('PASS: Valid keyword search.');

    // Test 2: Query processing integration
    assert.deepEqual(
        response.terms,
        ['dangling', 'pointer']
    );

    assert.equal(
        response.ftsQuery,
        '"dangling" OR "pointer"'
    );

    console.log('PASS: Query processing integration.');

    // Test 3: Result structure
    for (const result of response.results) {
        assert.ok(Number.isInteger(result.chunk_id));
        assert.ok(Number.isInteger(result.document_id));

        assert.equal(typeof result.chunk_text, 'string');
        assert.equal(typeof result.filename, 'string');

        assert.ok(Number.isFinite(result.bm25_score));
        assert.ok(Number.isFinite(result.score));

        assert.equal(result.search_type, 'keyword');

        assert.equal(
            result.score,
            -result.bm25_score
        );
    }

    console.log('PASS: Result structure and scores.');

    // Test 4: Ranking order
    for (let i = 0; i < response.results.length; i++) {
        assert.equal(
            response.results[i].rank,
            i + 1
        );

        if (i > 0) {
            assert.ok(
                response.results[i - 1].score >=
                response.results[i].score
            );
        }
    }

    console.log('PASS: BM25 ranking order.');

    // Test 5: Default result limit
    assert.ok(
        response.results.length <= DEFAULT_RESULT_LIMIT
    );

    console.log('PASS: Default result limit.');

    // Test 6: Custom result limit
    response = keywordSearch('pointer', 3);

    assert.equal(response.success, true);
    assert.equal(response.results.length, 3);

    console.log('PASS: Custom result limit.');

    // Test 7: Invalid result limits
    const invalidLimits = [
        0,
        -1,
        MAX_RESULT_LIMIT + 1,
        2.5,
        '10',
        null
    ];

    for (const limit of invalidLimits) {
        response = keywordSearch('pointer', limit);

        assert.equal(response.success, false);
    }

    console.log('PASS: Invalid limits rejected.');

    // Test 8: Invalid queries
    for (const query of ['', '   ', null, 123, '!!!']) {
        response = keywordSearch(query);

        assert.equal(response.success, false);
    }

    console.log('PASS: Invalid queries rejected.');

    // Test 9: No matching results
    response = keywordSearch(
        'zzzxxyynonexistent987654'
    );

    assert.equal(response.success, true);
    assert.equal(response.results.length, 0);

    console.log('PASS: No-result handling.');

    // Test 10: Special characters
    response = keywordSearch(
        'pointer" OR (memory*)'
    );

    assert.equal(response.success, true);

    console.log('PASS: Special character handling.');

    // Test 11: Verify returned metadata
    response = keywordSearch('pointer');

    for (const result of response.results) {
        const stored = db.prepare(`
            SELECT
                chunk_index,
                estimated_tokens,
                start_offset,
                end_offset
            FROM chunks
            WHERE id = ?
        `).get(result.chunk_id);

        assert.equal(
            result.chunk_index,
            stored.chunk_index
        );

        assert.equal(
            result.estimated_tokens,
            stored.estimated_tokens
        );

        assert.equal(
            result.start_offset,
            stored.start_offset
        );

        assert.equal(
            result.end_offset,
            stored.end_offset
        );
    }

    console.log('PASS: Chunk metadata verified.');

    // Display sample ranked results
    response = keywordSearch(
        'What is a dangling pointer?',
        5
    );

    console.log('\n===== SAMPLE RANKED RESULTS =====\n');

    console.table(
        response.results.map(result => ({
            rank: result.rank,
            chunk_id: result.chunk_id,
            filename: result.filename,
            score: result.score.toFixed(4),
            chunk_index: result.chunk_index
        }))
    );

    console.log('\nAll keyword search service tests passed.');

} catch (error) {
    console.error('\nKeyword search test failed:', error);

    process.exitCode = 1;

} finally {
    db.close();
}