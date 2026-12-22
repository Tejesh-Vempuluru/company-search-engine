
const db = require('../db');

const { embed } = require('../embedder');

const {
    qdrant,
    COLLECTION_NAME,
    VECTOR_SIZE
} = require('../qdrant');

const DEFAULT_RESULT_LIMIT = 10;
const MAX_RESULT_LIMIT = 50;
const SIMILARITY_THRESHOLD = 0.3;
const MAX_QUERY_LENGTH = 500;

const getChunk = db.prepare(`
    SELECT
        c.id AS chunk_id,
        c.chunk_text,
        c.document_id,
        d.filename,
        c.chunk_index,
        c.estimated_tokens,
        c.start_offset,
        c.end_offset
    FROM chunks c
    JOIN documents d
        ON c.document_id = d.id
    WHERE c.id = ?
`);

async function semanticSearch(
    query,
    limit = DEFAULT_RESULT_LIMIT
) {
    // Step 1: Validate query.
    if (
        typeof query !== 'string' ||
        !query.trim()
    ) {
        return {
            success: false,
            error: 'Query is required.'
        };
    }

    const trimmedQuery = query.trim();

    if (trimmedQuery.length > MAX_QUERY_LENGTH) {
        return {
            success: false,
            error: `Query must not exceed ${MAX_QUERY_LENGTH} characters.`
        };
    }

    // Step 2: Validate result limit.
    if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > MAX_RESULT_LIMIT
    ) {
        return {
            success: false,
            error: `Result limit must be between 1 and ${MAX_RESULT_LIMIT}.`
        };
    }

    // Step 3: Generate query embedding.
    const queryEmbedding = await embed(
        trimmedQuery
    );

    if (
        !Array.isArray(queryEmbedding) ||
        queryEmbedding.length !== VECTOR_SIZE ||
        !queryEmbedding.every(Number.isFinite) ||
        !queryEmbedding.some(value => value !== 0)
    ) {
        throw new Error(
            'Invalid query embedding generated.'
        );
    }

    // Step 4: Search similar vectors in Qdrant.
    const response = await qdrant.query(
        COLLECTION_NAME,
        {
            query: queryEmbedding,
            limit: limit,
            score_threshold: SIMILARITY_THRESHOLD,
            with_payload: true,
            with_vector: false
        }
    );

    // Step 5: Retrieve original chunk information.
    const results = [];

    for (const point of response.points) {
        const chunk = getChunk.get(point.id);

        // Ignore outdated or inconsistent points.
        if (
            !chunk ||
            point.payload?.document_id !==
                chunk.document_id
        ) {
            console.warn(
                `Ignoring inconsistent Qdrant point ${point.id}`
            );

            continue;
        }

        results.push({
            ...chunk,
            score: point.score,
            rank: results.length + 1,
            search_type: 'semantic'
        });
    }

    // Step 6: Return ranked results.
    return {
        success: true,
        results
    };
}

module.exports = {
    semanticSearch,
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT,
    SIMILARITY_THRESHOLD
};
