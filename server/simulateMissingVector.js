
const db = require('./db');

const {
    ensureVectorStore,
    deleteChunkVectors,
    isValidVector
} = require('./services/vectorStore');

const {
    qdrant,
    COLLECTION_NAME
} = require('./qdrant');

async function main() {
    await ensureVectorStore();

    const chunk = db.prepare(`
        SELECT id, embedding
        FROM chunks
        WHERE embedding IS NOT NULL
        ORDER BY id DESC
        LIMIT 1
    `).get();

    if (!chunk) {
        throw new Error('No chunk found.');
    }

    const vector = JSON.parse(chunk.embedding);

    if (!isValidVector(vector)) {
        throw new Error('Invalid SQLite embedding.');
    }

    const points = await qdrant.retrieve(
        COLLECTION_NAME,
        {
            ids: [chunk.id],
            with_vector: false
        }
    );

    if (points.length !== 1) {
        throw new Error('Qdrant point not found.');
    }

    console.log('Selected chunk ID:', chunk.id);

    await deleteChunkVectors([chunk.id]);

    console.log('Qdrant vector removed temporarily.');
    console.log('Original SQLite chunk is preserved.');
    console.log('Failure simulation successful.');
}

main()
    .catch(error => {
        console.error('Simulation failed:', error);
        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
