
const { performance } = require('node:perf_hooks');

const db = require('./db');

const { getReranker } = require('./reranker');

const {
  hybridSearch
} = require('./services/hybridSearch');

const {
  rerankResults
} = require('./services/rerankResults');

const TOP_K = 5;
const HYBRID_CANDIDATE_LIMIT = 20;

const CANDIDATE_LIMITS = [5, 10, 20];

const BENCHMARK_RUNS = 3;
const WARMUP_RUNS = 1;

const QUERIES = [
  {
    category: 'Exact keyword',
    query: 'dangling pointer'
  },
  {
    category: 'Natural language',
    query: 'What is a dangling pointer?'
  },
  {
    category: 'Definition',
    query: 'What is an array?'
  },
  {
    category: 'Technical terminology',
    query: 'What is a virtual function?'
  },
  {
    category: 'Comparison',
    query: 'Difference between stack and queue'
  },
  {
    category: 'Concept',
    query: 'What is polymorphism?'
  },
  {
    category: 'Paraphrased concept',
    query: 'How to avoid accessing freed memory?'
  },
  {
    category: 'Meaning-based',
    query: "How can a child class reuse its parent's properties?"
  },
  {
    category: 'Technical concept',
    query: 'Explain memory allocation in C++'
  },
  {
    category: 'Nonexistent keyword',
    query: 'zzzxxyynonexistent987654'
  },
  {
    category: 'Unrelated question',
    query: 'How do penguins survive in Antarctica?'
  },
  {
    category: 'Prevention question',
    query: 'How can I prevent dangling pointers in C++?'
  }
];

function average(values) {
  if (values.length === 0) return 0;

  return values.reduce(
    (sum, value) => sum + value,
    0
  ) / values.length;
}

function median(values) {
  if (values.length === 0) return 0;

  const sorted = [...values].sort(
    (a, b) => a - b
  );

  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function calculateOverlap(first, second) {
  const firstIds = new Set(
    first.map(result => result.chunk_id)
  );

  const secondIds = new Set(
    second.map(result => result.chunk_id)
  );

  const intersection = [...firstIds].filter(
    id => secondIds.has(id)
  ).length;

  const union = new Set([
    ...firstIds,
    ...secondIds
  ]).size;

  return {
    common_results: intersection,

    jaccard_similarity:
      union === 0 ? null : intersection / union
  };
}

function formatNumber(value, digits = 2) {
  return Number.isFinite(value)
    ? value.toFixed(digits)
    : 'N/A';
}

function printResults(label, results) {
  console.log(`\n===== ${label} =====`);

  if (results.length === 0) {
    console.log('No results.');
    return;
  }

  for (const result of results) {
    console.log('\n--------------------------------');

    console.log('Rank:', result.rank);
    console.log('Chunk ID:', result.chunk_id);
    console.log('Document:', result.filename);

    console.log(
      'Chunk index:',
      result.chunk_index ?? 'Legacy chunk'
    );

    console.log(
      'RRF score:',
      formatNumber(result.rrf_score, 6)
    );

    console.log(
      'Keyword rank:',
      result.keyword_rank ?? 'Not retrieved'
    );

    console.log(
      'Semantic rank:',
      result.semantic_rank ?? 'Not retrieved'
    );

    if (result.search_type === 'reranked') {
      console.log(
        'Previous rank:',
        result.previous_rank
      );

      console.log(
        'Rank change:',
        result.rank_change
      );

      console.log(
        'Cross-Encoder score:',
        formatNumber(result.rerank_score, 6)
      );
    }

    console.log('\nCONTENT:\n');
    console.log(result.chunk_text);
  }
}

async function retrieveCandidates(query) {
  const start = performance.now();

  const response = await hybridSearch(
    query,
    HYBRID_CANDIDATE_LIMIT
  );

  const elapsed = performance.now() - start;

  if (!response.success) {
    throw new Error(response.error);
  }

  return {
    candidates: response.results,
    latency: elapsed,
    stats: response.stats
  };
}

async function benchmarkQuery(item) {
  const { query, category } = item;

  console.log('\n========================================');
  console.log('Category:', category);
  console.log('Query:', query);
  console.log('========================================');

  const hybridTimes = [];

  const configurations = CANDIDATE_LIMITS.map(
    limit => ({
      limit,
      rerankTimes: [],
      totalTimes: [],
      results: [],
      candidateCount: 0
    })
  );

  let baselineResults = [];
  let candidateCount = 0;
  let retrievalStats;

  // Warm-up runs are excluded from measurements.
  for (let run = 0; run < WARMUP_RUNS; run++) {
    const retrieval = await retrieveCandidates(query);

    for (const limit of CANDIDATE_LIMITS) {
      await rerankResults(
        query,
        retrieval.candidates.slice(0, limit),
        TOP_K
      );
    }
  }

  // Measured runs
  for (let run = 0; run < BENCHMARK_RUNS; run++) {
    const retrieval = await retrieveCandidates(query);

    const candidates = retrieval.candidates;

    hybridTimes.push(retrieval.latency);

    baselineResults = candidates.slice(0, TOP_K);

    candidateCount = candidates.length;
    retrievalStats = retrieval.stats;

    // Rotate execution order to reduce ordering bias.
    const offset = run % configurations.length;

    const orderedConfigurations = [
      ...configurations.slice(offset),
      ...configurations.slice(0, offset)
    ];

    for (const configuration of orderedConfigurations) {
      const selectedCandidates = candidates.slice(
        0,
        configuration.limit
      );

      const start = performance.now();

      const results = await rerankResults(
        query,
        selectedCandidates,
        TOP_K
      );

      const elapsed = performance.now() - start;

      configuration.rerankTimes.push(elapsed);

      configuration.totalTimes.push(
        retrieval.latency + elapsed
      );

      configuration.results = results;

      configuration.candidateCount =
        selectedCandidates.length;
    }
  }

  const baselineAverage = average(hybridTimes);

  const comparison = [
    {
      method: 'Hybrid only',
      candidates_scored: 0,
      average_ms: formatNumber(baselineAverage),
      median_ms: formatNumber(median(hybridTimes)),
      rerank_ms: '0.00',
      top_1: baselineResults[0]?.chunk_id ?? 'None',
      results: baselineResults.length,
      common_top_5: baselineResults.length,
      jaccard: baselineResults.length ? '1.000' : 'N/A'
    }
  ];

  const summary = {
    category,
    query,
    candidateCount,
    hybridAverage: baselineAverage,
    configurations: []
  };

  for (const configuration of configurations) {
    const results = configuration.results;

    const overlap = calculateOverlap(
      baselineResults,
      results
    );

    const totalAverage = average(
      configuration.totalTimes
    );

    const rerankAverage = average(
      configuration.rerankTimes
    );

    const baselineTopId =
      baselineResults[0]?.chunk_id ?? null;

    const rerankedTopId =
      results[0]?.chunk_id ?? null;

    comparison.push({
      method: `Rerank ${configuration.limit}`,
      candidates_scored: configuration.candidateCount,
      average_ms: formatNumber(totalAverage),

      median_ms: formatNumber(
        median(configuration.totalTimes)
      ),

      rerank_ms: formatNumber(rerankAverage),
      top_1: rerankedTopId ?? 'None',
      results: results.length,
      common_top_5: overlap.common_results,

      jaccard: formatNumber(
        overlap.jaccard_similarity,
        3
      )
    });

    summary.configurations.push({
      limit: configuration.limit,
      candidateCount: configuration.candidateCount,
      totalAverage,
      rerankAverage,
      overlap: overlap.common_results,

      jaccard: overlap.jaccard_similarity,

      topChanged:
        baselineTopId !== rerankedTopId,

      hasResults: results.length > 0,

      promoted: results.filter(
        result => result.rank_change > 0
      ).length,

      demoted: results.filter(
        result => result.rank_change < 0
      ).length,

      unchanged: results.filter(
        result => result.rank_change === 0
      ).length
    });
  }

  console.log('\n===== RETRIEVAL STATISTICS =====');
  console.log(retrievalStats);

  console.log('\n===== PERFORMANCE COMPARISON =====');
  console.table(comparison);

  console.log('\n===== RANKING MOVEMENTS =====');

  for (const configuration of configurations) {
    console.log(
      `\nRerank ${configuration.limit} candidates`
    );

    console.table(
      configuration.results.map(result => ({
        chunk_id: result.chunk_id,
        previous_rank: result.previous_rank,
        final_rank: result.rank,
        rank_change: result.rank_change,

        rerank_score: formatNumber(
          result.rerank_score,
          6
        )
      }))
    );
  }

  printResults(
    'HYBRID SEARCH — TOP 5',
    baselineResults
  );

  for (const configuration of configurations) {
    printResults(
      `RERANK ${configuration.limit} — TOP 5`,
      configuration.results
    );
  }

  return summary;
}

async function main() {
  console.log(
    '===== HYBRID VS CROSS-ENCODER BENCHMARK ====='
  );

  console.log(
    '\nBenchmark queries:',
    QUERIES.length
  );

  console.log(
    'Hybrid candidate limit:',
    HYBRID_CANDIDATE_LIMIT
  );

  console.log(
    'Reranking candidate limits:',
    CANDIDATE_LIMITS
  );

  console.log('Final result limit:', TOP_K);
  console.log('Measured runs:', BENCHMARK_RUNS);
  console.log('Warm-up runs:', WARMUP_RUNS);

  const documents = db.prepare(`
    SELECT COUNT(*) AS count
    FROM documents
  `).get();

  const chunks = db.prepare(`
    SELECT COUNT(*) AS count
    FROM chunks
  `).get();

  console.log('\nDocuments:', documents.count);
  console.log('Chunks:', chunks.count);

  console.log('\n===== DOCUMENT PIPELINE VERSIONS =====');

  console.table(
    db.prepare(`
      SELECT
        id,
        filename,
        pipeline_version
      FROM documents
      ORDER BY id
    `).all()
  );

  console.log('\nLoading Cross-Encoder...');

  const modelStart = performance.now();

  await getReranker();

  console.log(
    'Model load time:',
    formatNumber(performance.now() - modelStart),
    'ms'
  );

  const summaries = [];

  for (const item of QUERIES) {
    const summary = await benchmarkQuery(item);
    summaries.push(summary);
  }

  console.log('\n========================================');
  console.log('===== FINAL BENCHMARK SUMMARY =====');
  console.log('========================================');

  console.table(
    summaries.map(summary => ({
      query: summary.query,

      candidates: summary.candidateCount,

      hybrid_ms: formatNumber(
        summary.hybridAverage
      ),

      rerank_5_ms: formatNumber(
        summary.configurations[0].totalAverage
      ),

      rerank_10_ms: formatNumber(
        summary.configurations[1].totalAverage
      ),

      rerank_20_ms: formatNumber(
        summary.configurations[2].totalAverage
      )
    }))
  );

  const overallHybrid = average(
    summaries.map(
      summary => summary.hybridAverage
    )
  );

  const overall = [
    {
      method: 'Hybrid only',
      average_total_ms: formatNumber(overallHybrid),
      average_rerank_ms: '0.00',
      average_candidates_scored: '0.00',
      top_1_changed_queries: 0,
      average_top_5_overlap: 'Baseline',
      promoted_results: 'N/A',
      demoted_results: 'N/A'
    }
  ];

  for (const limit of CANDIDATE_LIMITS) {
    const records = summaries.map(
      summary => summary.configurations.find(
        configuration =>
          configuration.limit === limit
      )
    );

    const nonEmpty = records.filter(
      record => record.hasResults
    );

    overall.push({
      method: `Rerank ${limit}`,

      average_total_ms: formatNumber(
        average(
          records.map(record => record.totalAverage)
        )
      ),

      average_rerank_ms: formatNumber(
        average(
          records.map(record => record.rerankAverage)
        )
      ),

      average_candidates_scored: formatNumber(
        average(
          records.map(record => record.candidateCount)
        )
      ),

      top_1_changed_queries: records.filter(
        record => record.topChanged
      ).length,

      average_top_5_overlap: nonEmpty.length
        ? formatNumber(
            average(
              nonEmpty.map(record => record.overlap)
            )
          )
        : 'N/A',

      promoted_results: records.reduce(
        (sum, record) => sum + record.promoted,
        0
      ),

      demoted_results: records.reduce(
        (sum, record) => sum + record.demoted,
        0
      )
    });
  }

  console.log('\n===== OVERALL COMPARISON =====');
  console.table(overall);

  console.log(
    '\nFinal process memory (RSS):',
    formatNumber(
      process.memoryUsage().rss / 1024 / 1024
    ),
    'MB'
  );

  console.log(
    '\nBenchmark completed successfully.'
  );
}

main()
  .catch(error => {
    console.error('Benchmark failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close();
  });
