const assert = require('node:assert/strict');
const db = require('./db');

try {
    console.log('\n===== FTS5 DATABASE TEST =====\n');

    // Test 1: Verify FTS5 table
    const ftsTable = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name = 'chunks_fts'
    `).get();

    assert.ok(ftsTable);

    console.log('PASS: FTS5 table exists.');

    // Test 2: Verify synchronization triggers
    const triggers = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'trigger'
        AND name IN (
            'chunks_fts_insert',
            'chunks_fts_delete',
            'chunks_fts_update'
        )
    `).all();

    assert.equal(triggers.length, 3);

    console.log('PASS: All synchronization triggers exist.');

    // Test 3: Check actual FTS index consistency
    db.exec(`
        INSERT INTO chunks_fts (chunks_fts, rank)
        VALUES ('integrity-check', 1);
    `);

    console.log('PASS: FTS5 index integrity verified.');

    // Test 4: Search existing indexed documents
    const results = db.prepare(`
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
        ORDER BY score ASC
        LIMIT 5
    `).all('dangling OR pointer');

    console.log('\n===== EXISTING DOCUMENT SEARCH =====\n');

    console.table(results);

    assert.ok(
        results.length > 0,
        'Expected existing pointer-related chunks.'
    );

    assert.ok(
        results.every(result =>
            Number.isFinite(result.score)
        )
    );

    console.log('PASS: Existing documents are searchable.');

    // Test 5: Verify BM25 sorting
    for (let i = 1; i < results.length; i++) {
        assert.ok(
            results[i - 1].score <= results[i].score
        );
    }

    console.log('PASS: BM25 ranking order is correct.');

    // Test 6: Verify relational database integrity
    const integrity = db.pragma('integrity_check');

    assert.equal(
        integrity[0].integrity_check,
        'ok'
    );

    const foreignKeyErrors = db.pragma(
        'foreign_key_check'
    );

    assert.equal(foreignKeyErrors.length, 0);

    console.log('PASS: Database integrity verified.');

    // Display statistics
    const stats = db.prepare(`
        SELECT
            (SELECT COUNT(*) FROM documents)
                AS total_documents,
            (SELECT COUNT(*) FROM chunks)
                AS total_chunks
    `).get();

    console.log('\n===== DATABASE STATISTICS =====\n');

    console.table([stats]);

    console.log('\nAll FTS5 database tests passed.');

} catch (error) {
    console.error('\nFTS5 database test failed:', error);
    process.exitCode = 1;

} finally {
    db.close();
}