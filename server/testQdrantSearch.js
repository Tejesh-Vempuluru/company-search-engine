
const assert = require('node:assert/strict');
const db = require('./db');

const { embed } = require('./embedder');

const {
    qdrant,
    COLLECTION_NAME
} = require('./qdrant');

async function testQdrantSearch() {
    const query = 'What is a dangling pointer?';

    console.log('Query:', query);

    const queryEmbedding = await embed(query);

    const response = await qdrant.query(
        COLLECTION_NAME,
        {
            query: queryEmbedding,
            limit: 5,
            with_payload: true,
            with_vector: false
        }
    );

    const results = response.points;

    assert.ok(results.length > 0);
    assert.ok(results.length <= 5);

    console.log('\n===== QDRANT SEARCH RESULTS =====\n');

    const getChunk = db.prepare(`
        SELECT
            c.id,
            c.chunk_text,
            c.document_id,
            d.filename
        FROM chunks c
        JOIN documents d
            ON c.document_id = d.id
        WHERE c.id = ?
    `);

    for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const chunk = getChunk.get(result.id);

        assert.ok(
            chunk,
            `SQLite chunk missing for point ${result.id}`
        );

        assert.ok(Number.isFinite(result.score));

        assert.equal(
            result.payload.document_id,
            chunk.document_id
        );

        if (i > 0) {
            assert.ok(
                results[i - 1].score >= result.score
            );
        }

        console.log(`Rank: ${i + 1}`);
        console.log(`Chunk ID: ${result.id}`);
        console.log(`Filename: ${chunk.filename}`);
        console.log(
            `Similarity: ${result.score.toFixed(4)}`
        );
        console.log(
            `Preview: ${chunk.chunk_text.slice(0, 300)}`
        );
        console.log('-----------------------------');
    }

    console.log('\nAll Qdrant search tests passed.');
}

testQdrantSearch()
    .catch(error => {
        console.error('Search test failed:', error);
        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
