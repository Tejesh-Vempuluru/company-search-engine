
const db = require('./db');

const { performance } = require('node:perf_hooks');

const { embed } = require('./embedder');

const {
    cosineSimilarity
} = require('./utils/cosineSimilarity');

const {
    qdrant,
    COLLECTION_NAME
} = require('./qdrant');

const {
    ensureVectorStore,
    isValidVector
} = require('./services/vectorStore');

const TOP_K = 5;
const SIMILARITY_THRESHOLD = 0.3;
const BENCHMARK_RUNS = 50;
const WARMUP_RUNS = 5;

const QUERIES = [
    'What is an array?',
    'What is a dangling pointer?',
    'Difference between stack and queue',
    'What is polymorphism?',
    'What is a virtual function?',
    'Explain memory allocation in C++',
    'How does inheritance work?',
    'How do penguins survive in Antarctica?'
];

// ========================================
// OLD SEMANTIC SEARCH — SQLITE BRUTE FORCE
// ========================================

function oldSemanticSearch(queryEmbedding) {
    const chunks = db.prepare(`
        SELECT
            c.id AS chunk_id,
            c.chunk_text,
            c.embedding,
            d.id AS document_id,
            d.filename
        FROM chunks c
        JOIN documents d
            ON c.document_id = d.id
        WHERE c.embedding IS NOT NULL
    `).all();

    return chunks
        .map(chunk => ({
            chunk_id: chunk.chunk_id,
            chunk_text: chunk.chunk_text,
            document_id: chunk.document_id,
            filename: chunk.filename,
            score: cosineSimilarity(
                queryEmbedding,
                JSON.parse(chunk.embedding)
            )
        }))
        .filter(
            result =>
                result.score >= SIMILARITY_THRESHOLD
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_K);
}

// ========================================
// NEW SEMANTIC SEARCH — QDRANT
// ========================================

const getChunk = db.prepare(`
    SELECT
        c.id AS chunk_id,
        c.chunk_text,
        c.document_id,
        d.filename
    FROM chunks c
    JOIN documents d
        ON c.document_id = d.id
    WHERE c.id = ?
`);

async function newSemanticSearch(queryEmbedding) {
    const response = await qdrant.query(
        COLLECTION_NAME,
        {
            query: queryEmbedding,
            limit: TOP_K,
            score_threshold: SIMILARITY_THRESHOLD,
            with_payload: true,
            with_vector: false
        }
    );

    const results = [];

    for (const point of response.points) {
        const chunk = getChunk.get(point.id);

        if (
            !chunk ||
            point.payload?.document_id !==
                chunk.document_id
        ) {
            throw new Error(
                `Inconsistent Qdrant point: ${point.id}`
            );
        }

        results.push({
            ...chunk,
            score: point.score
        });
    }

    return results;
}

// ========================================
// BENCHMARK HELPERS
// ========================================

function average(values) {
    return values.reduce(
        (sum, value) => sum + value,
        0
    ) / values.length;
}

async function benchmark(queryEmbedding) {
    // Warm up both implementations.
    for (let i = 0; i < WARMUP_RUNS; i++) {
        oldSemanticSearch(queryEmbedding);
        await newSemanticSearch(queryEmbedding);
    }

    const oldTimes = [];
    const newTimes = [];

    // Alternate execution order.
    for (let i = 0; i < BENCHMARK_RUNS; i++) {
        if (i % 2 === 0) {
            let start = performance.now();

            oldSemanticSearch(queryEmbedding);

            oldTimes.push(
                performance.now() - start
            );

            start = performance.now();

            await newSemanticSearch(queryEmbedding);

            newTimes.push(
                performance.now() - start
            );
        } else {
            let start = performance.now();

            await newSemanticSearch(queryEmbedding);

            newTimes.push(
                performance.now() - start
            );

            start = performance.now();

            oldSemanticSearch(queryEmbedding);

            oldTimes.push(
                performance.now() - start
            );
        }
    }

    return {
        oldAverage: average(oldTimes),
        newAverage: average(newTimes)
    };
}

// ========================================
// RESULT COMPARISON
// ========================================

function compareResults(oldResults, newResults) {
    const newMap = new Map(
        newResults.map(result => [
            result.chunk_id,
            result
        ])
    );

    const common = oldResults.filter(
        result => newMap.has(result.chunk_id)
    );

    const denominator = Math.max(
        oldResults.length,
        newResults.length
    );

    const overlap = denominator > 0
        ? common.length / denominator * 100
        : null;

    const top1Agreement =
        oldResults.length > 0 &&
        newResults.length > 0
            ? oldResults[0].chunk_id ===
                newResults[0].chunk_id
            : null;

    const scoreDifferences = common.map(result =>
        Math.abs(
            result.score -
            newMap.get(result.chunk_id).score
        )
    );

    const maxScoreDifference =
        scoreDifferences.length > 0
            ? Math.max(...scoreDifferences)
            : null;

    return {
        commonCount: common.length,
        overlap,
        top1Agreement,
        maxScoreDifference
    };
}

function printResults(label, results) {
    console.log(`\n${label}`);

    if (results.length === 0) {
        console.log('No results above threshold.');
        return;
    }

    console.table(
        results.map((result, index) => ({
            rank: index + 1,
            chunk_id: result.chunk_id,
            filename: result.filename,
            score: result.score.toFixed(6)
        }))
    );

    console.log(
        'Top result preview:',
        results[0].chunk_text
            .slice(0, 250)
            .replace(/\s+/g, ' ')
    );
}

// ========================================
// MAIN COMPARISON
// ========================================

async function main() {
    await ensureVectorStore();

    const sqliteCount = db.prepare(`
        SELECT COUNT(*) AS count
        FROM chunks
        WHERE embedding IS NOT NULL
    `).get().count;

    const qdrantCount = await qdrant.count(
        COLLECTION_NAME,
        { exact: true }
    );

    if (sqliteCount !== qdrantCount.count) {
        throw new Error(
            'Database counts differ. Run synchronization first.'
        );
    }

    console.log('\n===== SEMANTIC SEARCH COMPARISON =====');

    console.log('SQLite embeddings:', sqliteCount);
    console.log('Qdrant points:', qdrantCount.count);
    console.log('Top-K:', TOP_K);
    console.log('Threshold:', SIMILARITY_THRESHOLD);
    console.log('Benchmark runs:', BENCHMARK_RUNS);
    console.log('Warm-up runs:', WARMUP_RUNS);

    const summary = [];

    for (const query of QUERIES) {
        console.log('\n' + '='.repeat(70));
        console.log('Query:', query);

        // Generate the embedding only once.
        const queryEmbedding = await embed(query);

        if (!isValidVector(queryEmbedding)) {
            throw new Error(
                'Invalid query embedding.'
            );
        }

        const oldResults = oldSemanticSearch(
            queryEmbedding
        );

        const newResults = await newSemanticSearch(
            queryEmbedding
        );

        printResults(
            'OLD — SQLite brute force',
            oldResults
        );

        printResults(
            'NEW — Qdrant',
            newResults
        );

        const comparison = compareResults(
            oldResults,
            newResults
        );

        const timing = await benchmark(
            queryEmbedding
        );

        console.log(
            'Common results:',
            comparison.commonCount
        );

        console.log(
            'Result overlap:',
            comparison.overlap === null
                ? 'N/A'
                : `${comparison.overlap.toFixed(2)}%`
        );

        console.log(
            'Top-1 agreement:',
            comparison.top1Agreement
        );

        console.log(
            'Maximum score difference:',
            comparison.maxScoreDifference
        );

        console.log(
            'SQLite average:',
            timing.oldAverage.toFixed(4),
            'ms'
        );

        console.log(
            'Qdrant average:',
            timing.newAverage.toFixed(4),
            'ms'
        );

        summary.push({
            query,
            oldCount: oldResults.length,
            newCount: newResults.length,
            ...comparison,
            ...timing
        });
    }

    console.log('\n===== FINAL COMPARISON =====\n');

    console.table(
        summary.map(row => ({
            query: row.query,
            old_count: row.oldCount,
            new_count: row.newCount,
            common: row.commonCount,
            overlap: row.overlap === null
                ? 'N/A'
                : `${row.overlap.toFixed(1)}%`,
            top1: row.top1Agreement === null
                ? 'N/A'
                : row.top1Agreement,
            max_score_diff:
                row.maxScoreDifference === null
                    ? 'N/A'
                    : row.maxScoreDifference.toExponential(3),
            sqlite_ms: row.oldAverage.toFixed(4),
            qdrant_ms: row.newAverage.toFixed(4)
        }))
    );

    const oldAverage = average(
        summary.map(row => row.oldAverage)
    );

    const newAverage = average(
        summary.map(row => row.newAverage)
    );

    const comparableRows = summary.filter(
        row => row.overlap !== null
    );

    const top1Rows = summary.filter(
        row => row.top1Agreement !== null
    );

    const top1Matches = top1Rows.filter(
        row => row.top1Agreement
    ).length;

    console.log('\n===== OVERALL METRICS =====');

    console.log(
        'Average SQLite retrieval:',
        oldAverage.toFixed(4),
        'ms'
    );

    console.log(
        'Average Qdrant retrieval:',
        newAverage.toFixed(4),
        'ms'
    );

    console.log(
        'Average result overlap:',
        comparableRows.length > 0
            ? `${average(
                comparableRows.map(row => row.overlap)
            ).toFixed(2)}%`
            : 'N/A'
    );

    console.log(
        'Top-1 agreement:',
        `${top1Matches}/${top1Rows.length}`
    );

    console.log(
        'Both returned no results:',
        summary.filter(
            row =>
                row.oldCount === 0 &&
                row.newCount === 0
        ).length
    );

    if (newAverage < oldAverage) {
        console.log(
            'Qdrant speedup:',
            (oldAverage / newAverage).toFixed(2) + 'x'
        );

        console.log(
            'Latency reduction:',
            (
                (oldAverage - newAverage) /
                oldAverage * 100
            ).toFixed(2) + '%'
        );
    } else {
        console.log(
            'Qdrant latency relative to SQLite:',
            (newAverage / oldAverage).toFixed(2) + 'x'
        );
    }

    console.log('\nComparison completed successfully.');
}

main()
    .catch(error => {
        console.error('Comparison failed:', error);
        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
