
const { performance } = require('node:perf_hooks');

const { hybridSearch } = require('./hybridSearch');

const {
  rerankResults,
  MAX_RERANK_CANDIDATES
} = require('./rerankResults');

const {
  processSearchQuery
} = require('../utils/processSearchQuery');

const DEFAULT_RESULT_LIMIT = 10;
const DEFAULT_RERANK_CANDIDATES = 20;
const MAX_RESULT_LIMIT = MAX_RERANK_CANDIDATES;

async function rerankedSearch(
  query,
  limit = DEFAULT_RESULT_LIMIT
) {
  const processed = processSearchQuery(query);

  if (!processed.valid) {
    return {
      success: false,
      error: processed.error
    };
  }

  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > MAX_RESULT_LIMIT
  ) {
    return {
      success: false,
      error:
        `Result limit must be between 1 and ${MAX_RESULT_LIMIT}.`
    };
  }

  const totalStart = performance.now();

  const candidateLimit = Math.min(
    MAX_RERANK_CANDIDATES,
    Math.max(DEFAULT_RERANK_CANDIDATES, limit)
  );

  // Stage 1: Hybrid candidate retrieval
  const hybridStart = performance.now();

  const hybridResponse = await hybridSearch(
    query,
    candidateLimit
  );

  const hybridLatency =
    performance.now() - hybridStart;

  if (!hybridResponse.success) {
    return {
      success: false,
      error: hybridResponse.error
    };
  }

  // Stage 2: Cross-Encoder reranking
  const rerankStart = performance.now();

  const results = await rerankResults(
    query,
    hybridResponse.results,
    limit
  );

  const rerankLatency =
    performance.now() - rerankStart;

  const totalLatency =
    performance.now() - totalStart;

  return {
    success: true,
    results,

    stats: {
      ...hybridResponse.stats,

      rerank_candidate_limit: candidateLimit,

      rerank_candidates:
        hybridResponse.results.length,

      returned_results: results.length,

      promoted_results: results.filter(
        result => result.rank_change > 0
      ).length,

      demoted_results: results.filter(
        result => result.rank_change < 0
      ).length,

      unchanged_results: results.filter(
        result => result.rank_change === 0
      ).length,

      hybrid_latency_ms: hybridLatency,

      rerank_latency_ms: rerankLatency,

      total_latency_ms: totalLatency
    }
  };
}

module.exports = {
  rerankedSearch,
  DEFAULT_RESULT_LIMIT,
  DEFAULT_RERANK_CANDIDATES,
  MAX_RESULT_LIMIT
};
