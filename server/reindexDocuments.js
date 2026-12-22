
const db = require('./db');

const {
    preprocessText
} = require('./utils/preprocessText');

const {
    improvedChunkText
} = require('./utils/improvedChunkText');

const {
    validateChunks
} = require('./utils/validateChunks');

const { embed } = require('./embedder');

const {
    isValidVector,
    ensureVectorStore,
    upsertChunkVectors,
    deleteChunkVectors
} = require('./services/vectorStore');

const PIPELINE_VERSION = 2;

async function reindexDocument(document) {
    console.log('\n' + '='.repeat(60));
    console.log(`Re-indexing: ${document.filename}`);
    console.log(`Document ID: ${document.id}`);

    // Collect existing chunk IDs.
    const oldChunkIds = db.prepare(`
        SELECT id
        FROM chunks
        WHERE document_id = ?
    `).all(document.id)
        .map(chunk => chunk.id);

    const oldChunkCount = oldChunkIds.length;

    // Preprocess original document text.
    const processedText = preprocessText(
        document.full_text
    );

    if (!processedText) {
        throw new Error(
            'No usable text after preprocessing'
        );
    }

    const initialChunks = improvedChunkText(
        processedText
    );

    const chunks = await validateChunks(
        initialChunks
    );

    if (chunks.length === 0) {
        throw new Error('No valid chunks generated');
    }

    console.log(`Old chunks: ${oldChunkCount}`);
    console.log(`New chunks: ${chunks.length}`);

    // Generate new embeddings.
    const indexedChunks = [];

    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];

        const vector = await embed(chunk.text);

        if (!isValidVector(vector)) {
            throw new Error('Invalid embedding');
        }

        indexedChunks.push({
            ...chunk,
            vector,
            embedding: JSON.stringify(vector)
        });

        if (
            (i + 1) % 25 === 0 ||
            i + 1 === chunks.length
        ) {
            console.log(
                `Embeddings: ${i + 1}/${chunks.length}`
            );
        }
    }

    const deleteOldChunks = db.prepare(`
        DELETE FROM chunks
        WHERE document_id = ?
    `);

    const insertChunk = db.prepare(`
        INSERT INTO chunks (
            document_id,
            chunk_text,
            embedding,
            chunk_index,
            estimated_tokens,
            start_offset,
            end_offset
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const updateDocument = db.prepare(`
        UPDATE documents
        SET processed_text = ?, pipeline_version = ?
        WHERE id = ?
    `);

    // Replace SQLite chunks atomically.
    const replaceChunks = db.transaction(() => {
        deleteOldChunks.run(document.id);

        const points = [];

        for (const chunk of indexedChunks) {
            const result = insertChunk.run(
                document.id,
                chunk.text,
                chunk.embedding,
                chunk.chunkIndex,
                chunk.estimatedTokens,
                chunk.startOffset,
                chunk.endOffset
            );

            points.push({
                id: Number(result.lastInsertRowid),
                vector: chunk.vector,
                payload: {
                    document_id: document.id
                }
            });
        }

        const result = updateDocument.run(
            processedText,
            PIPELINE_VERSION,
            document.id
        );

        if (result.changes !== 1) {
            throw new Error('Document update failed');
        }

        return points;
    });

    const newPoints = replaceChunks();

    console.log('SQLite re-indexing successful.');

    // Synchronize Qdrant.
    let vectorSynced = false;
    let warning = null;

    try {
        await upsertChunkVectors(newPoints);

        console.log(
            `Inserted ${newPoints.length} new vectors`
        );

        await deleteChunkVectors(oldChunkIds);

        console.log(
            `Removed ${oldChunkIds.length} old vector IDs`
        );

        vectorSynced = true;

    } catch (error) {
        warning = error.message;

        console.error(
            'Qdrant synchronization failed:',
            error.message
        );

        console.warn(
            'SQLite changes preserved. Vector repair required.'
        );

        process.exitCode = 1;
    }

    return {
        id: document.id,
        filename: document.filename,
        old_chunks: oldChunkCount,
        new_chunks: chunks.length,
        vector_synced: vectorSynced,
        status: vectorSynced
            ? 'Success'
            : 'SQLite saved; vector sync incomplete',
        ...(warning ? { warning } : {})
    };
}

async function main() {
    const argument = process.argv[2];

    let documents;

    if (argument === '--all') {
        documents = db.prepare(`
            SELECT id, filename, full_text
            FROM documents
            ORDER BY id
        `).all();

    } else {
        const documentId = Number(argument);

        if (
            !Number.isSafeInteger(documentId) ||
            documentId <= 0
        ) {
            console.log(
                'Usage: node reindexDocuments.js <document-id>'
            );

            console.log(
                '   or: node reindexDocuments.js --all'
            );

            process.exitCode = 1;
            return;
        }

        documents = db.prepare(`
            SELECT id, filename, full_text
            FROM documents
            WHERE id = ?
        `).all(documentId);
    }

    if (documents.length === 0) {
        console.log('No documents found.');
        process.exitCode = 1;
        return;
    }

    // Check Qdrant before modifying documents.
    await ensureVectorStore();

    console.log('\n===== DOCUMENT RE-INDEXING =====');
    console.log(
        `Documents to process: ${documents.length}`
    );

    const summary = [];

    for (const document of documents) {
        try {
            const result = await reindexDocument(
                document
            );

            summary.push(result);

        } catch (error) {
            console.error(
                `Failed: ${document.filename}`,
                error.message
            );

            summary.push({
                id: document.id,
                filename: document.filename,
                status: 'Failed',
                error: error.message
            });

            process.exitCode = 1;
        }
    }

    console.log('\n===== RE-INDEXING SUMMARY =====');
    console.table(summary);
}

main()
    .catch(error => {
        console.error(
            'Re-indexing failed:',
            error
        );

        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
