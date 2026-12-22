
const db = require('./db');

const {
    qdrant,
    COLLECTION_NAME,
    VECTOR_SIZE
} = require('./qdrant');

const {
    initializeQdrant
} = require('./initializeQdrant');

const BATCH_SIZE = 100;

function preparePoints() {
    const chunks = db.prepare(`
        SELECT
            id,
            document_id,
            embedding
        FROM chunks
        ORDER BY id
    `).all();

    console.log(`Total SQLite chunks: ${chunks.length}`);

    const points = [];

    for (const chunk of chunks) {
        let vector;

        try {
            vector = JSON.parse(chunk.embedding);
        } catch {
            throw new Error(
                `Invalid embedding JSON for chunk ${chunk.id}`
            );
        }

        const isValid =
            Array.isArray(vector) &&
            vector.length === VECTOR_SIZE &&
            vector.every(value => Number.isFinite(value)) &&
            vector.some(value => value !== 0);

        if (!isValid) {
            throw new Error(
                `Invalid embedding for chunk ${chunk.id}`
            );
        }

        points.push({
            id: chunk.id,
            vector: vector,
            payload: {
                document_id: chunk.document_id
            }
        });
    }

    return points;
}

async function migrateEmbeddings() {
    console.log('\n===== EMBEDDING MIGRATION =====\n');

    const collection = await initializeQdrant();

    const config = collection.config.params.vectors;

    if (
        config.size !== VECTOR_SIZE ||
        config.distance !== 'Cosine'
    ) {
        throw new Error(
            'Qdrant collection configuration mismatch.'
        );
    }

    const points = preparePoints();

    console.log(`Valid embeddings: ${points.length}`);
    console.log(`Batch size: ${BATCH_SIZE}`);

    for (
        let start = 0;
        start < points.length;
        start += BATCH_SIZE
    ) {
        const batch = points.slice(
            start,
            start + BATCH_SIZE
        );

        await qdrant.upsert(COLLECTION_NAME, {
            wait: true,
            points: batch
        });

        console.log(
            `Migrated ${Math.min(
                start + BATCH_SIZE,
                points.length
            )}/${points.length} embeddings`
        );
    }

    const result = await qdrant.count(
        COLLECTION_NAME,
        { exact: true }
    );

    console.log('\n===== MIGRATION SUMMARY =====');
    console.log('SQLite chunks:', points.length);
    console.log('Qdrant points:', result.count);

    if (result.count !== points.length) {
        throw new Error(
            'SQLite and Qdrant counts do not match.'
        );
    }

    console.log('Migration completed successfully.');
}

migrateEmbeddings()
    .catch(error => {
        console.error('Migration failed:', error.message);
        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
