
const assert = require('node:assert/strict');

const {
    reciprocalRankFusion,
    DEFAULT_RRF_K
} = require('./utils/reciprocalRankFusion');

let passed = 0;
let failed = 0;

// Create sample search results.
function createResult(id, score, terms = []) {
    return {
        chunk_id: id,
        chunk_text: `Sample content for chunk ${id}`,
        document_id: 1,
        filename: 'sample.pdf',
        chunk_index: id - 1,
        estimated_tokens: 20,
        start_offset: 0,
        end_offset: 80,
        score,
        matched_query_terms: terms
    };
}

// Compare floating-point numbers safely.
function assertAlmostEqual(actual, expected) {
    assert.ok(
        Math.abs(actual - expected) < 1e-10,
        `Expected ${expected}, received ${actual}`
    );
}

// Simple test runner.
function test(name, callback) {
    try {
        callback();
        passed++;
        console.log(`PASS: ${name}`);
    } catch (error) {
        failed++;
        console.error(`FAIL: ${name}`);
        console.error(error.message);
    }
}

const keywordResults = [
    createResult(101, 12.5, ['pointer']),
    createResult(102, 10.2, ['pointer']),
    createResult(103, 8.4, ['memory'])
];

const semanticResults = [
    createResult(102, 0.85),
    createResult(104, 0.78),
    createResult(101, 0.71)
];

console.log('===== RRF TESTS =====\n');

// Test 1: Default RRF constant.
test('Default RRF constant', () => {
    assert.equal(DEFAULT_RRF_K, 60);
});

// Test 2: Correct combined ranking.
test('Correct combined ranking', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    assert.deepEqual(
        results.map(result => result.chunk_id),
        [102, 101, 104, 103]
    );
});

// Test 3: Correct RRF calculation.
test('Correct RRF score calculation', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    const expectedScore = 1 / 62 + 1 / 61;

    assertAlmostEqual(
        results[0].rrf_score,
        expectedScore
    );

    assertAlmostEqual(
        results[0].score,
        expectedScore
    );
});

// Test 4: Overlapping chunks appear only once.
test('Duplicate chunk IDs are merged', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    const ids = results.map(result => result.chunk_id);

    assert.equal(results.length, 4);
    assert.equal(new Set(ids).size, ids.length);
});

// Test 5: Retrieval source identification.
test('Correct matched_by values', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    assert.equal(
        results.find(r => r.chunk_id === 102).matched_by,
        'both'
    );

    assert.equal(
        results.find(r => r.chunk_id === 103).matched_by,
        'keyword'
    );

    assert.equal(
        results.find(r => r.chunk_id === 104).matched_by,
        'semantic'
    );
});

// Test 6: Original ranks and scores are preserved.
test('Original ranks and scores are preserved', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    const result = results.find(
        r => r.chunk_id === 102
    );

    assert.equal(result.keyword_rank, 2);
    assert.equal(result.semantic_rank, 1);

    assert.equal(result.keyword_score, 10.2);
    assert.equal(result.semantic_score, 0.85);
});

// Test 7: Metadata is preserved.
test('Chunk metadata is preserved', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    const result = results.find(
        r => r.chunk_id === 101
    );

    const original = keywordResults[0];

    const fields = [
        'chunk_id',
        'chunk_text',
        'document_id',
        'filename',
        'chunk_index',
        'estimated_tokens',
        'start_offset',
        'end_offset',
        'matched_query_terms'
    ];

    for (const field of fields) {
        assert.deepEqual(
            result[field],
            original[field]
        );
    }
});

// Test 8: Only keyword results available.
test('Keyword-only results', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        []
    );

    assert.deepEqual(
        results.map(r => r.chunk_id),
        [101, 102, 103]
    );

    assert.ok(
        results.every(r =>
            r.matched_by === 'keyword' &&
            r.semantic_rank === null &&
            r.semantic_score === null
        )
    );

    assertAlmostEqual(
        results[0].rrf_score,
        1 / 61
    );
});

// Test 9: Only semantic results available.
test('Semantic-only results', () => {
    const results = reciprocalRankFusion(
        [],
        semanticResults
    );

    assert.deepEqual(
        results.map(r => r.chunk_id),
        [102, 104, 101]
    );

    assert.ok(
        results.every(r =>
            r.matched_by === 'semantic' &&
            r.keyword_rank === null &&
            r.keyword_score === null
        )
    );
});

// Test 10: Both result lists are empty.
test('Empty result lists', () => {
    assert.deepEqual(
        reciprocalRankFusion([], []),
        []
    );
});

// Test 11: Duplicate within one search list.
test('Repeated chunk contributes only once', () => {
    const results = reciprocalRankFusion(
        [
            createResult(101, 12),
            createResult(101, 10)
        ],
        [
            createResult(101, 0.9)
        ]
    );

    assert.equal(results.length, 1);

    assertAlmostEqual(
        results[0].rrf_score,
        2 / 61
    );
});

// Test 12: Custom RRF constant.
test('Custom RRF constant', () => {
    const results = reciprocalRankFusion(
        [createResult(101, 10)],
        [createResult(101, 0.8)],
        10
    );

    assertAlmostEqual(
        results[0].rrf_score,
        2 / 11
    );
});

// Test 13: Invalid RRF constants.
test('Invalid RRF constants are rejected', () => {
    const invalidValues = [
        0,
        -1,
        NaN,
        Infinity,
        '60',
        null
    ];

    for (const value of invalidValues) {
        assert.throws(() =>
            reciprocalRankFusion(
                keywordResults,
                semanticResults,
                value
            )
        );
    }
});

// Test 14: Invalid input arrays.
test('Invalid result arrays are rejected', () => {
    assert.throws(() =>
        reciprocalRankFusion(null, [])
    );

    assert.throws(() =>
        reciprocalRankFusion([], {})
    );

    assert.throws(() =>
        reciprocalRankFusion('invalid', [])
    );
});

// Test 15: Invalid chunk IDs.
test('Invalid chunk IDs are rejected', () => {
    const invalidIds = [
        0,
        -1,
        null,
        undefined,
        '101',
        1.5,
        NaN
    ];

    for (const id of invalidIds) {
        assert.throws(() =>
            reciprocalRankFusion(
                [createResult(id, 10)],
                []
            )
        );
    }
});

// Test 16: Equal scores have deterministic ordering.
test('Deterministic tie-breaking', () => {
    const results = reciprocalRankFusion(
        [createResult(202, 10)],
        [createResult(201, 0.9)]
    );

    assertAlmostEqual(
        results[0].rrf_score,
        results[1].rrf_score
    );

    assert.deepEqual(
        results.map(r => r.chunk_id),
        [201, 202]
    );
});

// Test 17: Raw score scales do not affect RRF.
test('Independent of original score scales', () => {
    const original = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    const modifiedKeyword = keywordResults.map(r => ({
        ...r,
        score: r.score * 1000
    }));

    const modified = reciprocalRankFusion(
        modifiedKeyword,
        semanticResults
    );

    assert.deepEqual(
        original.map(r => r.chunk_id),
        modified.map(r => r.chunk_id)
    );

    assert.deepEqual(
        original.map(r => r.rrf_score),
        modified.map(r => r.rrf_score)
    );
});

// Test 18: Final ranks and search type.
test('Correct final ranks and search type', () => {
    const results = reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    results.forEach((result, index) => {
        assert.equal(result.rank, index + 1);
        assert.equal(result.search_type, 'hybrid');

        if (index > 0) {
            assert.ok(
                results[index - 1].rrf_score >=
                result.rrf_score
            );
        }
    });
});

// Test 19: Original inputs are not modified.
test('Original input arrays remain unchanged', () => {
    const beforeKeyword = JSON.stringify(keywordResults);
    const beforeSemantic = JSON.stringify(semanticResults);

    reciprocalRankFusion(
        keywordResults,
        semanticResults
    );

    assert.equal(
        JSON.stringify(keywordResults),
        beforeKeyword
    );

    assert.equal(
        JSON.stringify(semanticResults),
        beforeSemantic
    );
});

console.log('\n===== SAMPLE HYBRID RESULTS =====');

const sampleResults = reciprocalRankFusion(
    keywordResults,
    semanticResults
);

console.table(
    sampleResults.map(result => ({
        chunk_id: result.chunk_id,
        rank: result.rank,
        keyword_rank: result.keyword_rank,
        semantic_rank: result.semantic_rank,
        rrf_score: result.rrf_score.toFixed(6),
        matched_by: result.matched_by
    }))
);

console.log('\n===== TEST SUMMARY =====');
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);

if (failed > 0) {
    process.exitCode = 1;
} else {
    console.log('\nAll RRF tests passed.');
}
