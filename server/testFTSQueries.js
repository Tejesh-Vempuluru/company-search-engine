const assert = require('node:assert/strict');
const db = require('./db');

const {
    processSearchQuery
} = require('./utils/processSearchQuery');

const queries = [
    'What is an array?',
    'What is a dangling pointer?',
    'Difference between stack and queue',
    'What is polymorphism?',
    'What is a virtual function?',
    'Explain C++ pointers',
    'pointer" OR (memory*)',
    'zzzxxyynonexistent987654'
];

try {
    console.log('\n===== FTS5 QUERY INTEGRATION TEST =====\n');

    const search = db.prepare(`
        SELECT
            c.id AS chunk_id,
            d.filename,
            SUBSTR(c.chunk_text, 1, 150) AS preview,
            bm25(chunks_fts) AS score
        FROM chunks_fts
        JOIN chunks c
            ON chunks_fts.rowid = c.id
        JOIN documents d
            ON c.document_id = d.id
        WHERE chunks_fts MATCH ?
        ORDER BY score ASC, c.id ASC
        LIMIT 5
    `);

    const summary = [];

    for (const query of queries) {
        const processed = processSearchQuery(query);

        assert.equal(processed.valid, true);

        const results = search.all(processed.ftsQuery);

        assert.ok(
            results.every(result =>
                Number.isFinite(result.score)
            )
        );

        if (query === 'zzzxxyynonexistent987654') {
            assert.equal(results.length, 0);
        }

        console.log('\nQuery:', query);
        console.log('FTS query:', processed.ftsQuery);
        console.log('Results:', results.length);

        if (results.length > 0) {
            console.log(
                'Top result:',
                results[0].preview
            );
        }

        summary.push({
            query,
            results: results.length,
            top_score: results.length > 0
                ? results[0].score.toFixed(4)
                : 'N/A'
        });
    }

    console.log('\n===== QUERY SUMMARY =====\n');

    console.table(summary);

    console.log('\nAll FTS5 query integration tests passed.');

} catch (error) {
    console.error('\nFTS5 query integration test failed:', error);

    process.exitCode = 1;

} finally {
    db.close();
}