const {
    qdrant,
    COLLECTION_NAME,
    VECTOR_SIZE
} = require('./qdrant');

async function initializeQdrant() {
    const response = await qdrant.getCollections();

    const exists = response.collections.some(
        collection => collection.name === COLLECTION_NAME
    );

    if (!exists) {
        await qdrant.createCollection(COLLECTION_NAME, {
            vectors: {
                size: VECTOR_SIZE,
                distance: 'Cosine'
            }
        });

        console.log('Qdrant collection created successfully.');
    } else {
        console.log('Qdrant collection already exists.');
    }

    return await qdrant.getCollection(COLLECTION_NAME);
}

if (require.main === module) {
    initializeQdrant()
        .then(info => {
            console.log('Qdrant connection successful.');
            console.log('Collection:', COLLECTION_NAME);
            console.log('Vector configuration:', info.config.params.vectors);
            console.log('Points count:', info.points_count);
        })
        .catch(error => {
            console.error('Qdrant initialization failed:', error.message);
            process.exitCode = 1;
        });
}

module.exports = { initializeQdrant };