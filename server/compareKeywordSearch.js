
const db = require('./db');

const { performance } = require('node:perf_hooks');

const {
    keywordSearch
} = require('./services/keywordSearch');

const TOP_K = 5;
const BENCHMARK_RUNS = 100;

const QUERIES = [
    'array',
    'What is an array?',
    'What is a dangling pointer?',
    'Difference between stack and queue',
    'What is polymorphism?',
    'What is a virtual function?',
    'Explain C++ pointers',
    'memory allocation',
    'zzzxxyynonexistent987654'
];

// Original SQL LIKE search approach
function oldKeywordSearch(query, limit = TOP_K) {
    const words = query.trim().split(/\s+/);

    const whereClauses = words
        .map(() => 'LOWER(chunks.chunk_text) LIKE ?')
        .join(' AND ');

    const params = words.map(
        word => `%${word.toLowerCase()}%`
    );

    const sql = `
        SELECT
            chunks.id AS chunk_id,
            chunks.chunk_text,
            documents.id AS document_id,
            documents.filename
        FROM chunks
        JOIN documents
            ON documents.id = chunks.document_id
        WHERE ${whereClauses}
        LIMIT ?
    `;

    return db.prepare(sql).all(...params, limit);
}

// New BM25 keyword search approach
function newKeywordSearch(query, limit = TOP_K) {
    const response = keywordSearch(query, limit);

    if (!response.success) {
        throw new Error(response.error);
    }

    return response.results;
}

// Measure average execution time
function benchmark(searchFunction, query) {
    // Warm-up executions
    for (let i = 0; i < 5; i++) {
        searchFunction(query, TOP_K);
    }

    const start = performance.now();

    for (let i = 0; i < BENCHMARK_RUNS; i++) {
        searchFunction(query, TOP_K);
    }

    const end = performance.now();

    return (end - start) / BENCHMARK_RUNS;
}

// Display retrieved chunks
function printResults(label, results) {
    console.log(`\n--- ${label} ---`);

    if (results.length === 0) {
        console.log('No results found.');
        return;
    }

    results.forEach((result, index) => {
        console.log(`\nRank: ${index + 1}`);
        console.log(`Chunk ID: ${result.chunk_id}`);
        console.log(`Document: ${result.filename}`);

        if (Number.isFinite(result.score)) {
            console.log(
                `BM25 relevance: ${result.score.toFixed(4)}`
            );
        }

        console.log('Content:');
        console.log(result.chunk_text);

        console.log('-'.repeat(60));
    });
}

try {
    console.log(
        '\n===== KEYWORD SEARCH COMPARISON ====='
    );

    const stats = db.prepare(`
        SELECT
            (SELECT COUNT(*) FROM documents)
                AS documents,
            (SELECT COUNT(*) FROM chunks)
                AS chunks
    `).get();

    console.log('\nDatabase statistics:');
    console.table([stats]);

    console.log(`Top K: ${TOP_K}`);

    console.log(
        `Benchmark runs per method: ${BENCHMARK_RUNS}`
    );

    const summary = [];

    for (const query of QUERIES) {
        console.log('\n' + '='.repeat(70));
        console.log(`QUERY: ${query}`);
        console.log('='.repeat(70));

        const oldResults = oldKeywordSearch(query);
        const newResults = newKeywordSearch(query);

        const oldTime = benchmark(
            oldKeywordSearch,
            query
        );

        const newTime = benchmark(
            newKeywordSearch,
            query
        );

        const processed = keywordSearch(query);

        console.log(
            `\nProcessed terms: ${processed.terms.join(', ')}`
        );

        console.log(
            `FTS query: ${processed.ftsQuery}`
        );

        printResults(
            'OLD SQL LIKE SEARCH',
            oldResults
        );

        printResults(
            'NEW BM25 SEARCH',
            newResults
        );

        console.log('\n--- Performance ---');

        console.log(
            `Old search: ${oldTime.toFixed(4)} ms`
        );

        console.log(
            `New search: ${newTime.toFixed(4)} ms`
        );

        summary.push({
            query,
            old_results: oldResults.length,
            bm25_results: newResults.length,
            old_ms: Number(oldTime.toFixed(4)),
            bm25_ms: Number(newTime.toFixed(4))
        });
    }

    console.log('\n===== COMPARISON SUMMARY =====\n');

    console.table(summary);

    const oldAverage = summary.reduce(
        (sum, item) => sum + item.old_ms,
        0
    ) / summary.length;

    const newAverage = summary.reduce(
        (sum, item) => sum + item.bm25_ms,
        0
    ) / summary.length;

    console.log(
        `\nAverage SQL LIKE time: ${oldAverage.toFixed(4)} ms`
    );

    console.log(
        `Average BM25 time: ${newAverage.toFixed(4)} ms`
    );

    console.log(
        '\nNote: Result count does not measure retrieval accuracy.'
    );

    console.log(
        'Review the retrieved content to evaluate relevance.'
    );

    console.log(
        'Execution times depend on database size and hardware.'
    );

    console.log('\nComparison completed successfully.');

} catch (error) {
    console.error('Comparison failed:', error);

    process.exitCode = 1;

} finally {
    db.close();
}
