
const {
    qdrant,
    COLLECTION_NAME,
    VECTOR_SIZE
} = require('../qdrant');

const {
    initializeQdrant
} = require('../initializeQdrant');

const BATCH_SIZE = 100;

// Validate an embedding before storing it.
function isValidVector(vector) {
    return (
        Array.isArray(vector) &&
        vector.length === VECTOR_SIZE &&
        vector.every(Number.isFinite) &&
        vector.some(value => value !== 0)
    );
}

// Verify that the vector collection is available.
async function ensureVectorStore() {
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
}

// Insert or replace vector points.
async function upsertChunkVectors(points) {
    for (const point of points) {
        if (
            !Number.isSafeInteger(point.id) ||
            point.id <= 0 ||
            !isValidVector(point.vector)
        ) {
            throw new Error(
                `Invalid vector point: ${point.id}`
            );
        }
    }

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
    }
}

// Delete vectors using their chunk IDs.
async function deleteChunkVectors(chunkIds) {
    if (chunkIds.length === 0) {
        return;
    }

    for (
        let start = 0;
        start < chunkIds.length;
        start += BATCH_SIZE
    ) {
        const batch = chunkIds.slice(
            start,
            start + BATCH_SIZE
        );

        await qdrant.delete(COLLECTION_NAME, {
            wait: true,
            points: batch
        });
    }
}

module.exports = {
    isValidVector,
    ensureVectorStore,
    upsertChunkVectors,
    deleteChunkVectors
};
