const assert = require('node:assert/strict');

const {
    processSearchQuery,
    MAX_QUERY_LENGTH,
    MAX_QUERY_TERMS
} = require('./utils/processSearchQuery');

try {
    console.log('\n===== QUERY PROCESSING TEST =====\n');

    // Test 1: Natural language query
    let result = processSearchQuery(
        'What is a dangling pointer?'
    );

    assert.equal(result.valid, true);

    assert.deepEqual(
        result.terms,
        ['dangling', 'pointer']
    );

    assert.equal(
        result.ftsQuery,
        '"dangling" OR "pointer"'
    );

    console.log('PASS: Natural language query.');

    // Test 2: Case normalization
    result = processSearchQuery('ARRAY STACK QUEUE');

    assert.deepEqual(
        result.terms,
        ['array', 'stack', 'queue']
    );

    console.log('PASS: Case normalization.');

    // Test 3: Duplicate terms
    result = processSearchQuery(
        'pointer pointer memory pointer'
    );

    assert.deepEqual(
        result.terms,
        ['pointer', 'memory']
    );

    console.log('PASS: Duplicate term removal.');

    // Test 4: Punctuation handling
    result = processSearchQuery(
        'malloc(), free(); pointer?'
    );

    assert.deepEqual(
        result.terms,
        ['malloc', 'free', 'pointer']
    );

    console.log('PASS: Punctuation handling.');

    // Test 5: Stop-word removal
    result = processSearchQuery(
        'Please explain the concept of polymorphism'
    );

    assert.deepEqual(
        result.terms,
        ['concept', 'polymorphism']
    );

    console.log('PASS: Stop-word removal.');

    // Test 6: Stop-word-only fallback
    result = processSearchQuery('what is the');

    assert.equal(result.valid, true);

    assert.deepEqual(
        result.terms,
        ['what', 'is', 'the']
    );

    console.log('PASS: Stop-word-only fallback.');

    // Test 7: Empty query
    result = processSearchQuery('   ');

    assert.equal(result.valid, false);

    console.log('PASS: Empty query rejected.');

    // Test 8: Invalid input types
    for (const input of [null, undefined, 123, {}, []]) {
        result = processSearchQuery(input);

        assert.equal(result.valid, false);
    }

    console.log('PASS: Invalid input types rejected.');

    // Test 9: Punctuation-only query
    result = processSearchQuery('!!! ??? ()');

    assert.equal(result.valid, false);

    console.log('PASS: Punctuation-only query rejected.');

    // Test 10: FTS5 special syntax
    result = processSearchQuery(
        'pointer" OR (memory*)'
    );

    assert.equal(result.valid, true);

    assert.equal(
        result.ftsQuery,
        '"pointer" OR "memory"'
    );

    console.log('PASS: FTS5 syntax safely processed.');

    // Test 11: Maximum query length
    result = processSearchQuery(
        'a'.repeat(MAX_QUERY_LENGTH + 1)
    );

    assert.equal(result.valid, false);

    console.log('PASS: Maximum query length enforced.');

    // Test 12: Maximum search terms
    const longQuery = Array.from(
        { length: 40 },
        (_, index) => `term${index}`
    ).join(' ');

    result = processSearchQuery(longQuery);

    assert.equal(result.valid, true);

    assert.equal(
        result.terms.length,
        MAX_QUERY_TERMS
    );

    console.log('PASS: Maximum term count enforced.');

    // Test 13: Unicode letters
    result = processSearchQuery('Café database');

    assert.deepEqual(
        result.terms,
        ['café', 'database']
    );

    console.log('PASS: Unicode text handling.');

    // Test 14: Programming-related query
    result = processSearchQuery(
        'Explain C++ pointers'
    );

    assert.deepEqual(
        result.terms,
        ['c', 'pointers']
    );

    console.log('PASS: Programming query tokenization.');

    // Display example outputs
    const examples = [
        'What is an array?',
        'What is a dangling pointer?',
        'Difference between stack and queue',
        'What is polymorphism?',
        'What is a virtual function?',
        'Explain C++ pointers'
    ];

    console.log('\n===== QUERY EXAMPLES =====\n');

    console.table(
        examples.map(query => {
            const processed = processSearchQuery(query);

            return {
                original: query,
                terms: processed.terms.join(', '),
                fts_query: processed.ftsQuery
            };
        })
    );

    console.log('\nAll query processing tests passed.');

} catch (error) {
    console.error('\nQuery processing test failed:', error);

    process.exitCode = 1;
}