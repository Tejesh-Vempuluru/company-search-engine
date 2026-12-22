const { QdrantClient } = require('@qdrant/js-client-rest');

const qdrant = new QdrantClient({
    url: 'http://127.0.0.1:6333'
});

const COLLECTION_NAME = 'company_chunks';
const VECTOR_SIZE = 384;

module.exports = {
    qdrant,
    COLLECTION_NAME,
    VECTOR_SIZE
};