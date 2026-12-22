
const db = require('./db');

const {
    qdrant,
    COLLECTION_NAME
} = require('./qdrant');

const {
    isValidVector,
    ensureVectorStore,
    upsertChunkVectors,
    deleteChunkVectors
} = require('./services/vectorStore');

// Read and validate SQLite vectors.
function getSQLitePoints() {
    const chunks = db.prepare(`
        SELECT id, document_id, embedding
        FROM chunks
        ORDER BY id
    `).all();

    return chunks.map(chunk => {
        const vector = JSON.parse(chunk.embedding);

        if (!isValidVector(vector)) {
            throw new Error(
                `Invalid SQLite vector: ${chunk.id}`
            );
        }

        return {
            id: chunk.id,
            vector,
            payload: {
                document_id: chunk.document_id
            }
        };
    });
}

// Read Qdrant point IDs and payloads.
async function getQdrantPoints() {
    const points = [];
    let offset;

    do {
        const response = await qdrant.scroll(
            COLLECTION_NAME,
            {
                limit: 100,
                with_payload: true,
                with_vector: false,
                ...(offset !== undefined
                    ? { offset }
                    : {})
            }
        );

        points.push(...response.points);

        offset = response.next_page_offset;

    } while (
        offset !== null &&
        offset !== undefined
    );

    return points;
}

// Compare both databases.
async function checkSynchronization(sqlitePoints) {
    const qdrantPoints = await getQdrantPoints();

    const sqliteMap = new Map(
        sqlitePoints.map(point => [point.id, point])
    );

    const qdrantMap = new Map(
        qdrantPoints.map(point => [point.id, point])
    );

    const missing = sqlitePoints.filter(
        point => !qdrantMap.has(point.id)
    );

    const orphaned = qdrantPoints.filter(
        point => !sqliteMap.has(point.id)
    );

    const mismatched = sqlitePoints.filter(point => {
        const stored = qdrantMap.get(point.id);

        return stored &&
            stored.payload?.document_id !==
                point.payload.document_id;
    });

    console.log('\n===== SYNCHRONIZATION REPORT =====');
    console.log('SQLite chunks:', sqlitePoints.length);
    console.log('Qdrant points:', qdrantPoints.length);
    console.log('Missing vectors:', missing.length);
    console.log('Orphaned vectors:', orphaned.length);
    console.log('Mismatched payloads:', mismatched.length);

    if (missing.length > 0) {
        console.log(
            'Missing IDs:',
            missing.map(point => point.id)
        );
    }

    if (orphaned.length > 0) {
        console.log(
            'Orphaned IDs:',
            orphaned.map(point => point.id)
        );
    }

    if (mismatched.length > 0) {
        console.log(
            'Mismatched IDs:',
            mismatched.map(point => point.id)
        );
    }

    return {
        missing,
        orphaned,
        mismatched,
        synchronized:
            missing.length === 0 &&
            orphaned.length === 0 &&
            mismatched.length === 0
    };
}

async function main() {
    const mode = process.argv[2] || '--check';

    if (!['--check', '--repair'].includes(mode)) {
        throw new Error(
            'Usage: node syncVectorStore.js --check or --repair'
        );
    }

    await ensureVectorStore();

    const sqlitePoints = getSQLitePoints();

    let report = await checkSynchronization(
        sqlitePoints
    );

    if (mode === '--repair') {
        console.log('\nRepairing vector store...');

        // Refresh all vectors from SQLite.
        await upsertChunkVectors(sqlitePoints);

        // Remove vectors that no longer exist in SQLite.
        await deleteChunkVectors(
            report.orphaned.map(point => point.id)
        );

        console.log('Repair operations completed.');

        // Verify again after repair.
        report = await checkSynchronization(
            sqlitePoints
        );
    }

    if (report.synchronized) {
        console.log(
            '\nAll chunk IDs and document payloads are synchronized.'
        );

    } else {
        console.warn(
            '\nSynchronization required.'
        );

        console.log(
            'Run: node syncVectorStore.js --repair'
        );

        process.exitCode = 1;
    }
}

main()
    .catch(error => {
        console.error(
            'Synchronization failed:',
            error
        );

        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
