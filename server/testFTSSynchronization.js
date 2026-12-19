
const assert = require('node:assert/strict');
const db = require('./db');

const {
    keywordSearch
} = require('./services/keywordSearch');

const OLD_TERM = 'syncoriginal987654';
const NEW_TERM = 'syncupdated987654';
const REINDEX_TERM = 'syncreindexed987654';

const ROLLBACK_SIGNAL = new Error('TEST_ROLLBACK');

function findResults(term) {
    const response = keywordSearch(term, 50);

    assert.equal(response.success, true);

    return response.results;
}

function verifyFTSIntegrity() {
    db.exec(`
        INSERT INTO chunks_fts (chunks_fts, rank)
        VALUES ('integrity-check', 1);
    `);
}

function getDatabaseStats() {
    return db.prepare(`
        SELECT
            (SELECT COUNT(*) FROM documents)
                AS documents,
            (SELECT COUNT(*) FROM chunks)
                AS chunks
    `).get();
}

try {
    console.log(
        '\n===== FTS5 SYNCHRONIZATION TEST =====\n'
    );

    const beforeStats = getDatabaseStats();

    // Ensure test terms do not already exist
    assert.equal(findResults(OLD_TERM).length, 0);
    assert.equal(findResults(NEW_TERM).length, 0);
    assert.equal(findResults(REINDEX_TERM).length, 0);

    const runTests = db.transaction(() => {

        // Create a temporary test document
        const document = db.prepare(`
            INSERT INTO documents (
                filename,
                full_text,
                processed_text,
                pipeline_version
            )
            VALUES (?, ?, ?, 2)
        `).run(
            'fts-sync-test.txt',
            OLD_TERM,
            OLD_TERM
        );

        const documentId = document.lastInsertRowid;

        const insertChunk = db.prepare(`
            INSERT INTO chunks (
                document_id,
                chunk_text,
                chunk_index,
                estimated_tokens,
                start_offset,
                end_offset
            )
            VALUES (?, ?, 0, ?, 0, ?)
        `);

        // Test 1: Insert synchronization
        const inserted = insertChunk.run(
            documentId,
            OLD_TERM,
            Math.ceil(OLD_TERM.length / 4),
            OLD_TERM.length
        );

        const chunkId = inserted.lastInsertRowid;

        let results = findResults(OLD_TERM);

        assert.equal(results.length, 1);
        assert.equal(results[0].chunk_id, chunkId);
        assert.equal(results[0].document_id, documentId);

        console.log(
            'PASS: Newly inserted chunk is searchable.'
        );

        verifyFTSIntegrity();

        // Test 2: Update synchronization
        db.prepare(`
            UPDATE chunks
            SET chunk_text = ?,
                estimated_tokens = ?,
                end_offset = ?
            WHERE id = ?
        `).run(
            NEW_TERM,
            Math.ceil(NEW_TERM.length / 4),
            NEW_TERM.length,
            chunkId
        );

        assert.equal(findResults(OLD_TERM).length, 0);

        results = findResults(NEW_TERM);

        assert.equal(results.length, 1);
        assert.equal(results[0].chunk_id, chunkId);

        console.log(
            'PASS: Updated content is searchable.'
        );

        console.log(
            'PASS: Old content removed from search index.'
        );

        verifyFTSIntegrity();

        // Test 3: Simulate document reindexing
        db.prepare(`
            DELETE FROM chunks
            WHERE document_id = ?
        `).run(documentId);

        const reindexed = insertChunk.run(
            documentId,
            REINDEX_TERM,
            Math.ceil(REINDEX_TERM.length / 4),
            REINDEX_TERM.length
        );

        assert.equal(findResults(NEW_TERM).length, 0);

        results = findResults(REINDEX_TERM);

        assert.equal(results.length, 1);

        assert.equal(
            results[0].chunk_id,
            reindexed.lastInsertRowid
        );

        assert.equal(
            results[0].document_id,
            documentId
        );

        console.log(
            'PASS: Reindexed chunks are searchable.'
        );

        console.log(
            'PASS: Previous chunks removed from index.'
        );

        verifyFTSIntegrity();

        // Test 4: Delete synchronization
        db.prepare(`
            DELETE FROM chunks
            WHERE document_id = ?
        `).run(documentId);

        db.prepare(`
            DELETE FROM documents
            WHERE id = ?
        `).run(documentId);

        assert.equal(
            findResults(REINDEX_TERM).length,
            0
        );

        console.log(
            'PASS: Deleted document is no longer searchable.'
        );

        verifyFTSIntegrity();

        // Test 5: Verify transaction rollback
        const rollbackDocument = db.prepare(`
            INSERT INTO documents (
                filename,
                full_text,
                processed_text,
                pipeline_version
            )
            VALUES (?, ?, ?, 2)
        `).run(
            'fts-rollback-test.txt',
            OLD_TERM,
            OLD_TERM
        );

        insertChunk.run(
            rollbackDocument.lastInsertRowid,
            OLD_TERM,
            Math.ceil(OLD_TERM.length / 4),
            OLD_TERM.length
        );

        assert.equal(findResults(OLD_TERM).length, 1);

        // Intentionally roll back all test changes
        throw ROLLBACK_SIGNAL;
    });

    try {
        runTests();

        assert.fail('Expected transaction rollback.');

    } catch (error) {
        if (error !== ROLLBACK_SIGNAL) {
            throw error;
        }
    }

    assert.equal(findResults(OLD_TERM).length, 0);
    assert.equal(findResults(NEW_TERM).length, 0);
    assert.equal(findResults(REINDEX_TERM).length, 0);

    console.log(
        'PASS: Transaction rollback also rolls back FTS changes.'
    );

    // Test 6: Final database integrity
    verifyFTSIntegrity();

    console.log(
        'PASS: Final FTS5 integrity verified.'
    );

    const integrity = db.pragma('integrity_check');

    assert.equal(
        integrity[0].integrity_check,
        'ok'
    );

    assert.equal(
        db.pragma('foreign_key_check').length,
        0
    );

    console.log(
        'PASS: Relational database integrity verified.'
    );

    const afterStats = getDatabaseStats();

    assert.deepEqual(afterStats, beforeStats);

    console.log(
        'PASS: Original document and chunk counts preserved.'
    );

    console.log('\n===== DATABASE STATISTICS =====\n');

    console.table([
        {
            stage: 'Before testing',
            ...beforeStats
        },
        {
            stage: 'After testing',
            ...afterStats
        }
    ]);

    console.log(
        '\nAll FTS5 synchronization tests passed.'
    );

} catch (error) {
    console.error(
        '\nFTS5 synchronization test failed:',
        error
    );

    process.exitCode = 1;

} finally {
    db.close();
}
