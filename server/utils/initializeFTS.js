function initializeFTS(db) {
    const initialize = db.transaction(() => {

        // Check whether the FTS5 table already exists
        const existingTable = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            AND name = 'chunks_fts'
        `).get();

        // Create an external-content FTS5 table
        db.exec(`
            CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts
            USING fts5(
                chunk_text,
                content = 'chunks',
                content_rowid = 'id',
                tokenize = 'unicode61'
            );
        `);

        // Synchronize newly inserted chunks
        db.exec(`
            CREATE TRIGGER IF NOT EXISTS chunks_fts_insert
            AFTER INSERT ON chunks
            BEGIN
                INSERT INTO chunks_fts (
                    rowid,
                    chunk_text
                )
                VALUES (
                    new.id,
                    new.chunk_text
                );
            END;
        `);

        // Synchronize deleted chunks
        db.exec(`
            CREATE TRIGGER IF NOT EXISTS chunks_fts_delete
            AFTER DELETE ON chunks
            BEGIN
                INSERT INTO chunks_fts (
                    chunks_fts,
                    rowid,
                    chunk_text
                )
                VALUES (
                    'delete',
                    old.id,
                    old.chunk_text
                );
            END;
        `);

        // Synchronize updated chunk text or IDs
        db.exec(`
            CREATE TRIGGER IF NOT EXISTS chunks_fts_update
            AFTER UPDATE OF chunk_text, id ON chunks
            BEGIN
                INSERT INTO chunks_fts (
                    chunks_fts,
                    rowid,
                    chunk_text
                )
                VALUES (
                    'delete',
                    old.id,
                    old.chunk_text
                );

                INSERT INTO chunks_fts (
                    rowid,
                    chunk_text
                )
                VALUES (
                    new.id,
                    new.chunk_text
                );
            END;
        `);

        // Backfill existing chunks on first initialization
        if (!existingTable) {
            db.exec(`
                INSERT INTO chunks_fts (chunks_fts)
                VALUES ('rebuild');
            `);

            console.log(
                'FTS5 index created and existing chunks indexed.'
            );
        } else {
            console.log('FTS5 index already initialized.');
        }
    });

    initialize();
}

module.exports = { initializeFTS };