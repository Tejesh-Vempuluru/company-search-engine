
const assert = require('node:assert/strict');

const db = require('./db');

const {
    hybridSearch,
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT
} = require('./services/hybridSearch');

const {
    keywordSearch
} = require('./services/keywordSearch');

const {
    semanticSearch
} = require('./services/semanticSearch');

const {
    reciprocalRankFusion
} = require('./utils/reciprocalRankFusion');

let passed = 0;
let failed = 0;

async function test(name, callback) {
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

async function main() {
    console.log('===== HYBRID SEARCH TESTS =====\n');

    const query = 'What is a dangling pointer?';

    // Reuse the initial response for several tests.
    const response = await hybridSearch(query);

    // Test 1
    await test('Valid hybrid search', () => {
        assert.equal(response.success, true);
        assert.ok(Array.isArray(response.results));
        assert.ok(response.results.length > 0);
    });

    // Test 2
    await test('Default result limit', () => {
        assert.ok(
            response.results.length <= DEFAULT_RESULT_LIMIT
        );
    });

    // Test 3
    await test('No duplicate chunk IDs', () => {
        const ids = response.results.map(
            result => result.chunk_id
        );

        assert.equal(
            new Set(ids).size,
            ids.length
        );
    });

    // Test 4
    await test('Correct ranking order', () => {
        response.results.forEach((result, index) => {
            assert.equal(result.rank, index + 1);

            if (index > 0) {
                assert.ok(
                    response.results[index - 1].rrf_score >=
                    result.rrf_score
                );
            }
        });
    });

    // Test 5
    await test('Correct result fields', () => {
        for (const result of response.results) {
            assert.ok(
                Number.isSafeInteger(result.chunk_id)
            );

            assert.equal(
                typeof result.chunk_text,
                'string'
            );

            assert.equal(
                typeof result.filename,
                'string'
            );

            assert.equal(
                result.search_type,
                'hybrid'
            );

            assert.ok(
                Number.isFinite(result.rrf_score)
            );

            assert.ok(result.rrf_score > 0);

            assert.equal(
                result.score,
                result.rrf_score
            );

            assert.ok(
                ['both', 'keyword', 'semantic']
                    .includes(result.matched_by)
            );
        }
    });

    // Test 6
    await test('Correct retrieval statistics', () => {
        const stats = response.stats;

        assert.ok(
            stats.keyword_candidates <=
            stats.candidate_limit
        );

        assert.ok(
            stats.semantic_candidates <=
            stats.candidate_limit
        );

        assert.equal(
            stats.unique_candidates,
            stats.keyword_candidates +
            stats.semantic_candidates -
            stats.overlapping_candidates
        );

        assert.equal(
            stats.returned_results,
            response.results.length
        );

        assert.equal(stats.rrf_k, 60);
    });

    // Test 7
    await test('Custom result limit', async () => {
        const result = await hybridSearch(query, 3);

        assert.equal(result.success, true);
        assert.equal(result.results.length, 3);
    });

    // Test 8
    await test('Candidate limit adjusts correctly', async () => {
        const result = await hybridSearch(query, 30);

        assert.equal(result.success, true);
        assert.equal(result.stats.candidate_limit, 30);

        assert.ok(result.results.length <= 30);
    });

    // Test 9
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
            const result = await hybridSearch(invalidQuery);

            assert.equal(result.success, false);
            assert.equal(typeof result.error, 'string');
        }
    });

    // Test 10
    await test('Invalid limits are rejected', async () => {
        const invalidLimits = [
            0,
            -1,
            MAX_RESULT_LIMIT + 1,
            2.5,
            '10',
            null
        ];

        for (const invalidLimit of invalidLimits) {
            const result = await hybridSearch(
                query,
                invalidLimit
            );

            assert.equal(result.success, false);
        }
    });

    // Test 11
    await test('SQLite metadata is correct', () => {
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

        for (const result of response.results) {
            const original = statement.get(
                result.chunk_id
            );

            assert.ok(original);

            assert.equal(
                result.chunk_text,
                original.chunk_text
            );

            assert.equal(
                result.document_id,
                original.document_id
            );

            assert.equal(
                result.filename,
                original.filename
            );
        }
    });

    // Test 12
    await test('Correct RRF integration', async () => {
        const keyword = keywordSearch(query, 20);

        const semantic = await semanticSearch(
            query,
            20
        );

        assert.equal(keyword.success, true);
        assert.equal(semantic.success, true);

        const expected = reciprocalRankFusion(
            keyword.results,
            semantic.results
        ).slice(0, 10);

        assert.deepEqual(
            response.results.map(r => r.chunk_id),
            expected.map(r => r.chunk_id)
        );

        response.results.forEach((result, index) => {
            assert.ok(
                Math.abs(
                    result.rrf_score -
                    expected[index].rrf_score
                ) < 1e-10
            );
        });
    });

    // Test 13
    await test('Retrieval source metadata', () => {
        for (const result of response.results) {
            if (result.matched_by === 'both') {
                assert.ok(result.keyword_rank > 0);
                assert.ok(result.semantic_rank > 0);
            } else if (result.matched_by === 'keyword') {
                assert.ok(result.keyword_rank > 0);
                assert.equal(result.semantic_rank, null);
            } else {
                assert.equal(result.keyword_rank, null);
                assert.ok(result.semantic_rank > 0);
            }
        }
    });

    // Test 14
    await test('Unrelated query handling', async () => {
        const result = await hybridSearch(
            'How do penguins survive in Antarctica?'
        );

        assert.equal(result.success, true);
        assert.ok(Array.isArray(result.results));

        console.log(
            'Unrelated query result count:',
            result.results.length
        );
    });

    console.log('\n===== SAMPLE HYBRID RESULTS =====');

    console.table(
        response.results.map(result => ({
            chunk_id: result.chunk_id,
            rank: result.rank,
            keyword_rank: result.keyword_rank,
            semantic_rank: result.semantic_rank,
            rrf_score: result.rrf_score.toFixed(6),
            matched_by: result.matched_by
        }))
    );

    console.log('\n===== RETRIEVAL STATISTICS =====');

    console.table(response.stats);

    console.log('\n===== TEST SUMMARY =====');

    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed > 0) {
        process.exitCode = 1;
    } else {
        console.log('\nAll Hybrid Search tests passed.');
    }
}

main()
    .catch(error => {
        console.error(
            'Hybrid Search testing failed:',
            error
        );

        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
