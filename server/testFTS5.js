const Database = require('better-sqlite3');
const assert = require('node:assert/strict');

const db = new Database(':memory:');

try {
    console.log('\n===== SQLITE FTS5 TEST =====\n');

    const version = db.prepare(`
        SELECT sqlite_version() AS version
    `).get();

    console.log('SQLite version:', version.version);

    // Create a temporary full-text search table
    db.exec(`
        CREATE VIRTUAL TABLE test_search
        USING fts5(content);
    `);

    console.log('FTS5 virtual table created successfully.');

    // Insert sample text
    const insert = db.prepare(`
        INSERT INTO test_search (content)
        VALUES (?)
    `);

    insert.run(
        'A dangling pointer refers to deallocated memory.'
    );

    insert.run(
        'A pointer stores the address of another variable.'
    );

    insert.run(
        'An array stores elements in contiguous memory.'
    );

    // Search using FTS5 and rank using BM25
    const results = db.prepare(`
        SELECT
            rowid AS id,
            content,
            bm25(test_search) AS score
        FROM test_search
        WHERE test_search MATCH ?
        ORDER BY score ASC
    `).all('dangling OR pointer');

    console.log('\n===== SEARCH RESULTS =====\n');

    console.table(results);

    // Verify expected results
    assert.equal(results.length, 2);

    assert.equal(results[0].id, 1);

    assert.ok(
        results.every(result =>
            Number.isFinite(result.score)
        )
    );

    console.log('\nAll FTS5 compatibility tests passed.');

} catch (error) {
    console.error('\nFTS5 test failed:', error.message);
    process.exitCode = 1;

} finally {
    db.close();
}