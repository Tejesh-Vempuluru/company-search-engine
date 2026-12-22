
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const db = require('./db');

const {
    qdrant,
    COLLECTION_NAME,
    VECTOR_SIZE
} = require('./qdrant');

const {
    cosineSimilarity
} = require('./utils/cosineSimilarity');

const API_URL = 'http://localhost:5000/api';

const TEST_TEXT =
    'Qdrant stores numerical embeddings and retrieves similar vectors using cosine similarity.';

const TEST_FILENAME =
    `qdrant-upload-test-${randomUUID()}.txt`;


// Get current database counts.
async function getCounts() {
    const documents = db.prepare(`
        SELECT COUNT(*) AS count
        FROM documents
    `).get().count;

    const chunks = db.prepare(`
        SELECT COUNT(*) AS count
        FROM chunks
    `).get().count;

    const points = await qdrant.count(
        COLLECTION_NAME,
        { exact: true }
    );

    return {
        documents,
        chunks,
        points: points.count
    };
}


// Main integration test.
async function testVectorUpload() {
    console.log('\n===== VECTOR UPLOAD TEST =====\n');

    const before = await getCounts();

    assert.equal(
        before.chunks,
        before.points,
        'Databases are not synchronized before testing.'
    );

    console.log('Initial database counts:', before);

    let documentId = null;
    let chunkIds = [];

    try {
        // Test 1: Upload a temporary document.
        const formData = new FormData();

        const file = new Blob(
            [TEST_TEXT],
            { type: 'text/plain' }
        );

        formData.append(
            'file',
            file,
            TEST_FILENAME
        );

        const uploadResponse = await fetch(
            `${API_URL}/upload`,
            {
                method: 'POST',
                body: formData
            }
        );

        const uploadResult =
            await uploadResponse.json();

        assert.equal(
            uploadResponse.status,
            201,
            JSON.stringify(uploadResult)
        );

        documentId = uploadResult.id;

        assert.ok(
            Number.isSafeInteger(documentId)
        );

        console.log('PASS: Upload API');
        console.log('Document ID:', documentId);
        console.log('Filename:', TEST_FILENAME);


        // Test 2: Verify SQLite document.
        const document = db.prepare(`
            SELECT id, filename, pipeline_version
            FROM documents
            WHERE id = ?
        `).get(documentId);

        assert.ok(document);

        assert.equal(
            document.filename,
            TEST_FILENAME
        );

        assert.equal(
            document.pipeline_version,
            2
        );

        console.log('PASS: SQLite document');


        // Test 3: Verify SQLite chunks.
        const chunks = db.prepare(`
            SELECT id, document_id, embedding
            FROM chunks
            WHERE document_id = ?
            ORDER BY id
        `).all(documentId);

        assert.ok(chunks.length > 0);

        assert.equal(
            chunks.length,
            uploadResult.chunkCount
        );

        chunkIds = chunks.map(chunk => chunk.id);

        console.log('PASS: SQLite chunks');
        console.log('Chunk IDs:', chunkIds);


        // Test 4: Retrieve corresponding vectors.
        const points = await qdrant.retrieve(
            COLLECTION_NAME,
            {
                ids: chunkIds,
                with_payload: true,
                with_vector: true
            }
        );

        assert.equal(
            points.length,
            chunks.length,
            'Some uploaded vectors are missing.'
        );

        const pointsById = new Map(
            points.map(point => [
                point.id,
                point
            ])
        );

        console.log('PASS: Qdrant vector retrieval');


        // Test 5: Verify vector contents.
        for (const chunk of chunks) {
            const point = pointsById.get(
                chunk.id
            );

            assert.ok(
                point,
                `Missing Qdrant point ${chunk.id}`
            );

            assert.equal(
                point.payload.document_id,
                chunk.document_id
            );

            assert.ok(
                Array.isArray(point.vector)
            );

            assert.equal(
                point.vector.length,
                VECTOR_SIZE
            );

            assert.ok(
                point.vector.every(Number.isFinite)
            );

            const originalVector = JSON.parse(
                chunk.embedding
            );

            assert.ok(
                Array.isArray(originalVector)
            );

            assert.equal(
                originalVector.length,
                VECTOR_SIZE
            );

            assert.ok(
                originalVector.every(Number.isFinite)
            );

            const similarity = cosineSimilarity(
                originalVector,
                point.vector
            );

            assert.ok(
                similarity > 0.9999,
                `Vector mismatch for chunk ${chunk.id}`
            );

            console.log(
                `PASS: Chunk ${chunk.id} matches Qdrant point`
            );

            console.log(
                `Vector similarity: ${similarity.toFixed(6)}`
            );
        }


        // Test 6: Verify semantic search API.
        const searchResponse = await fetch(
            `${API_URL}/search/semantic`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    query: TEST_TEXT,
                    limit: 10
                })
            }
        );

        const results =
            await searchResponse.json();

        assert.equal(
            searchResponse.status,
            200
        );

        assert.ok(Array.isArray(results));

        assert.ok(
            results.some(
                result =>
                    result.document_id === documentId
            ),
            'Newly uploaded document was not retrieved.'
        );

        console.log(
            'PASS: Newly uploaded document retrieval'
        );


        // Test 7: Verify database counts.
        const afterUpload = await getCounts();

        assert.equal(
            afterUpload.documents,
            before.documents + 1
        );

        assert.equal(
            afterUpload.chunks,
            before.chunks + chunks.length
        );

        assert.equal(
            afterUpload.points,
            before.points + chunks.length
        );

        console.log(
            'PASS: Database counts after upload'
        );

        console.log(
            'Counts after upload:',
            afterUpload
        );

    } finally {
        // Always attempt to remove the test document,
        // even if an assertion fails.
        console.log('\n===== TEST CLEANUP =====');

        const testDocument = db.prepare(`
            SELECT id
            FROM documents
            WHERE filename = ?
        `).get(TEST_FILENAME);

        if (testDocument) {
            documentId = testDocument.id;

            chunkIds = db.prepare(`
                SELECT id
                FROM chunks
                WHERE document_id = ?
            `).all(documentId)
                .map(chunk => chunk.id);

            const deleteResponse = await fetch(
                `${API_URL}/documents/${documentId}`,
                {
                    method: 'DELETE'
                }
            );

            const deleteResult =
                await deleteResponse.json();

            assert.equal(
                deleteResponse.status,
                200,
                JSON.stringify(deleteResult)
            );

            assert.equal(
                deleteResult.vectorDeleted,
                true,
                'Qdrant cleanup failed.'
            );

            console.log('PASS: Delete API');


            // Verify SQLite deletion.
            const remainingDocument = db.prepare(`
                SELECT id
                FROM documents
                WHERE id = ?
            `).get(documentId);

            assert.equal(
                remainingDocument,
                undefined
            );

            const remainingChunks = db.prepare(`
                SELECT COUNT(*) AS count
                FROM chunks
                WHERE document_id = ?
            `).get(documentId).count;

            assert.equal(remainingChunks, 0);

            console.log('PASS: SQLite cleanup');


            // Verify Qdrant deletion.
            if (chunkIds.length > 0) {
                const remainingPoints =
                    await qdrant.retrieve(
                        COLLECTION_NAME,
                        {
                            ids: chunkIds,
                            with_vector: false
                        }
                    );

                assert.equal(
                    remainingPoints.length,
                    0
                );
            }

            console.log('PASS: Qdrant cleanup');
        }

        // Verify original counts are restored.
        const afterCleanup = await getCounts();

        assert.deepEqual(
            afterCleanup,
            before,
            'Database counts were not restored.'
        );

        console.log(
            'PASS: Original database counts restored'
        );

        console.log(
            'Final database counts:',
            afterCleanup
        );
    }

    console.log(
        '\nAll vector upload integration tests passed.'
    );
}

testVectorUpload()
    .catch(error => {
        console.error('Test failed:', error);
        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
