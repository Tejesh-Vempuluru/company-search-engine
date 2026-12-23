
const db = require('./db');

const { performance } = require('node:perf_hooks');

const {
    keywordSearch
} = require('./services/keywordSearch');

const {
    semanticSearch
} = require('./services/semanticSearch');

const {
    hybridSearch
} = require('./services/hybridSearch');

const TOP_K = 5;
const BENCHMARK_RUNS = 10;
const WARMUP_RUNS = 2;

const QUERIES = [
    {
        query: 'dangling pointer',
        category: 'Exact keyword'
    },
    {
        query: 'What is a dangling pointer?',
        category: 'Natural language'
    },
    {
        query: 'What is an array?',
        category: 'Definition'
    },
    {
        query: 'What is a virtual function?',
        category: 'Technical terminology'
    },
    {
        query: 'Difference between stack and queue',
        category: 'Comparison'
    },
    {
        query: 'What is polymorphism?',
        category: 'Concept'
    },
    {
        query: 'How to avoid accessing freed memory?',
        category: 'Paraphrased concept'
    },
    {
        query: "How can a child class reuse its parent's properties?",
        category: 'Meaning-based'
    },
    {
        query: 'Explain memory allocation in C++',
        category: 'Technical concept'
    },
    {
        query: 'zzzxxyynonexistent987654',
        category: 'Nonexistent keyword'
    },
    {
        query: 'How do penguins survive in Antarctica?',
        category: 'Unrelated question'
    }
];

const METHODS = [
    {
        name: 'Keyword',
        search: keywordSearch
    },
    {
        name: 'Semantic',
        search: semanticSearch
    },
    {
        name: 'Hybrid',
        search: hybridSearch
    }
];

// Execute one search and measure its latency.
async function executeSearch(method, query) {
    const start = performance.now();

    const response = await method.search(
        query,
        TOP_K
    );

    const elapsed = performance.now() - start;

    if (!response.success) {
        throw new Error(
            `${method.name}: ${response.error}`
        );
    }

    return {
        response,
        elapsed
    };
}

// Calculate the arithmetic mean.
function average(values) {
    if (values.length === 0) return 0;

    return values.reduce(
        (sum, value) => sum + value,
        0
    ) / values.length;
}

// Calculate the median latency.
function median(values) {
    if (values.length === 0) return 0;

    const sorted = [...values].sort(
        (a, b) => a - b
    );

    const middle = Math.floor(
        sorted.length / 2
    );

    if (sorted.length % 2 === 0) {
        return (
            sorted[middle - 1] +
            sorted[middle]
        ) / 2;
    }

    return sorted[middle];
}

// Compare the chunk IDs returned by two methods.
function calculateOverlap(first, second) {
    const firstIds = new Set(
        first.map(result => result.chunk_id)
    );

    const secondIds = new Set(
        second.map(result => result.chunk_id)
    );

    const commonIds = [...firstIds].filter(
        id => secondIds.has(id)
    );

    const unionIds = new Set([
        ...firstIds,
        ...secondIds
    ]);

    return {
        commonCount: commonIds.length,

        commonIds,

        jaccard: unionIds.size === 0
            ? null
            : commonIds.length / unionIds.size
    };
}

function formatOverlap(overlap) {
    if (overlap.jaccard === null) {
        return 'N/A';
    }

    return (
        overlap.jaccard * 100
    ).toFixed(2) + '%';
}

// Benchmark all three search services.
async function benchmarkQuery(query) {
    const measurements = {};

    for (const method of METHODS) {
        measurements[method.name] = {
            times: [],
            response: null
        };
    }

    // Warm up all search services.
    for (let run = 0; run < WARMUP_RUNS; run++) {
        for (const method of METHODS) {
            await executeSearch(method, query);
        }
    }

    // Rotate execution order to reduce order bias.
    for (let run = 0; run < BENCHMARK_RUNS; run++) {
        const offset = run % METHODS.length;

        const orderedMethods = [
            ...METHODS.slice(offset),
            ...METHODS.slice(0, offset)
        ];

        for (const method of orderedMethods) {
            const result = await executeSearch(
                method,
                query
            );

            measurements[method.name].times.push(
                result.elapsed
            );

            measurements[method.name].response =
                result.response;
        }
    }

    const benchmark = {};

    for (const method of METHODS) {
        const measurement =
            measurements[method.name];

        benchmark[method.name] = {
            averageMs: average(
                measurement.times
            ),

            medianMs: median(
                measurement.times
            ),

            results:
                measurement.response.results,

            stats:
                measurement.response.stats || null
        };
    }

    return benchmark;
}

// Print full retrieved content for manual inspection.
function printResults(methodName, results) {
    console.log(
        `\n----- ${methodName.toUpperCase()} RESULTS -----`
    );

    if (results.length === 0) {
        console.log('No results found.');
        return;
    }

    for (const result of results) {
        console.log(
            `\nRank: ${result.rank}`
        );

        console.log(
            `Chunk ID: ${result.chunk_id}`
        );

        console.log(
            `Document ID: ${result.document_id}`
        );

        console.log(
            `Filename: ${result.filename}`
        );

        console.log(
            `Score: ${result.score.toFixed(6)}`
        );

        if (methodName === 'Hybrid') {
            console.log(
                `Keyword rank: ${result.keyword_rank ?? 'N/A'}`
            );

            console.log(
                `Semantic rank: ${result.semantic_rank ?? 'N/A'}`
            );

            console.log(
                `Matched by: ${result.matched_by}`
            );
        }

        console.log('\nContent:');
        console.log(result.chunk_text);
        console.log('-'.repeat(60));
    }
}

async function main() {
    console.log(
        '===== HYBRID SEARCH COMPARISON ====='
    );

    console.log(
        `Date: ${new Date().toISOString()}`
    );

    console.log(`Top K: ${TOP_K}`);
    console.log(`Queries: ${QUERIES.length}`);

    console.log(
        `Benchmark runs per method: ${BENCHMARK_RUNS}`
    );

    console.log(
        `Warm-up runs per method: ${WARMUP_RUNS}`
    );

    console.log(
        '\nLatency includes complete search service execution.'
    );

    console.log(
        'HTTP and frontend rendering are excluded.'
    );

    const documentCount = db.prepare(`
        SELECT COUNT(*) AS count
        FROM documents
    `).get().count;

    const chunkCount = db.prepare(`
        SELECT COUNT(*) AS count
        FROM chunks
    `).get().count;

    console.log(`\nDocuments: ${documentCount}`);
    console.log(`Chunks: ${chunkCount}`);

    console.log('\nDocument pipeline versions:');

    console.table(
        db.prepare(`
            SELECT
                pipeline_version,
                COUNT(*) AS document_count
            FROM documents
            GROUP BY pipeline_version
            ORDER BY pipeline_version
        `).all()
    );

    const summary = [];

    for (let index = 0; index < QUERIES.length; index++) {
        const item = QUERIES[index];

        console.log('\n' + '='.repeat(75));

        console.log(
            `QUERY ${index + 1}: ${item.query}`
        );

        console.log(
            `Category: ${item.category}`
        );

        const benchmark = await benchmarkQuery(
            item.query
        );

        const keyword = benchmark.Keyword;
        const semantic = benchmark.Semantic;
        const hybrid = benchmark.Hybrid;

        console.log('\n----- PERFORMANCE -----');

        console.table(
            METHODS.map(method => ({
                method: method.name,

                results:
                    benchmark[method.name]
                        .results.length,

                average_ms:
                    benchmark[method.name]
                        .averageMs.toFixed(4),

                median_ms:
                    benchmark[method.name]
                        .medianMs.toFixed(4)
            }))
        );

        const keywordSemantic = calculateOverlap(
            keyword.results,
            semantic.results
        );

        const keywordHybrid = calculateOverlap(
            keyword.results,
            hybrid.results
        );

        const semanticHybrid = calculateOverlap(
            semantic.results,
            hybrid.results
        );

        console.log('\n----- RESULT OVERLAP -----');

        console.table([
            {
                comparison: 'Keyword vs Semantic',

                common_chunks:
                    keywordSemantic.commonCount,

                jaccard:
                    formatOverlap(keywordSemantic)
            },
            {
                comparison: 'Keyword vs Hybrid',

                common_chunks:
                    keywordHybrid.commonCount,

                jaccard:
                    formatOverlap(keywordHybrid)
            },
            {
                comparison: 'Semantic vs Hybrid',

                common_chunks:
                    semanticHybrid.commonCount,

                jaccard:
                    formatOverlap(semanticHybrid)
            }
        ]);

        console.log('\n----- TOP CHUNK IDS -----');

        console.table(
            Array.from(
                { length: TOP_K },
                (_, position) => ({
                    rank: position + 1,

                    keyword:
                        keyword.results[position]
                            ?.chunk_id ?? 'N/A',

                    semantic:
                        semantic.results[position]
                            ?.chunk_id ?? 'N/A',

                    hybrid:
                        hybrid.results[position]
                            ?.chunk_id ?? 'N/A'
                })
            )
        );

        console.log(
            '\n----- HYBRID CANDIDATE STATISTICS -----'
        );

        console.table(hybrid.stats);

        const sourceCounts = {
            both: 0,
            keyword: 0,
            semantic: 0
        };

        for (const result of hybrid.results) {
            sourceCounts[result.matched_by]++;
        }

        console.log(
            '\n----- HYBRID TOP-5 CONTRIBUTIONS -----'
        );

        console.table(sourceCounts);

        printResults(
            'Keyword',
            keyword.results
        );

        printResults(
            'Semantic',
            semantic.results
        );

        printResults(
            'Hybrid',
            hybrid.results
        );

        summary.push({
            query: item.query,
            category: item.category,

            keyword_count:
                keyword.results.length,

            semantic_count:
                semantic.results.length,

            hybrid_count:
                hybrid.results.length,

            keyword_ms:
                keyword.averageMs,

            semantic_ms:
                semantic.averageMs,

            hybrid_ms:
                hybrid.averageMs,

            keyword_top1:
                keyword.results[0]?.chunk_id ?? null,

            semantic_top1:
                semantic.results[0]?.chunk_id ?? null,

            hybrid_top1:
                hybrid.results[0]?.chunk_id ?? null,

            both: sourceCounts.both,

            keyword_only: sourceCounts.keyword,

            semantic_only: sourceCounts.semantic
        });
    }

    console.log('\n' + '='.repeat(75));

    console.log('\n===== FINAL SUMMARY =====');

    console.table(
        summary.map(item => ({
            query: item.query,

            keyword_ms:
                item.keyword_ms.toFixed(4),

            semantic_ms:
                item.semantic_ms.toFixed(4),

            hybrid_ms:
                item.hybrid_ms.toFixed(4),

            keyword_top1:
                item.keyword_top1,

            semantic_top1:
                item.semantic_top1,

            hybrid_top1:
                item.hybrid_top1
        }))
    );

    const keywordAverage = average(
        summary.map(item => item.keyword_ms)
    );

    const semanticAverage = average(
        summary.map(item => item.semantic_ms)
    );

    const hybridAverage = average(
        summary.map(item => item.hybrid_ms)
    );

    console.log('\n===== AVERAGE LATENCY =====');

    console.table([
        {
            method: 'Keyword',
            average_ms: keywordAverage.toFixed(4)
        },
        {
            method: 'Semantic',
            average_ms: semanticAverage.toFixed(4)
        },
        {
            method: 'Hybrid',
            average_ms: hybridAverage.toFixed(4)
        }
    ]);

    console.log(
        '\n===== TOTAL RETURNED RESULTS ====='
    );

    console.table({
        keyword: summary.reduce(
            (sum, item) =>
                sum + item.keyword_count,
            0
        ),

        semantic: summary.reduce(
            (sum, item) =>
                sum + item.semantic_count,
            0
        ),

        hybrid: summary.reduce(
            (sum, item) =>
                sum + item.hybrid_count,
            0
        )
    });

    console.log(
        '\n===== TOTAL HYBRID CONTRIBUTIONS ====='
    );

    console.table({
        both: summary.reduce(
            (sum, item) => sum + item.both,
            0
        ),

        keyword_only: summary.reduce(
            (sum, item) =>
                sum + item.keyword_only,
            0
        ),

        semantic_only: summary.reduce(
            (sum, item) =>
                sum + item.semantic_only,
            0
        )
    });

    console.log(
        '\nComparison completed successfully.'
    );

    console.log(
        'Result overlap and counts are not relevance or accuracy metrics.'
    );
}

main()
    .catch(error => {
        console.error(
            'Comparison failed:',
            error
        );

        process.exitCode = 1;
    })
    .finally(() => {
        db.close();
    });
