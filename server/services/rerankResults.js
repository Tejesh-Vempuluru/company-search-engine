
const { scorePair } = require('../reranker');

const DEFAULT_RERANK_LIMIT = 10;
const MAX_RERANK_CANDIDATES = 50;

async function rerankResults(
  query,
  candidates,
  limit = DEFAULT_RERANK_LIMIT
) {
  if (
    typeof query !== 'string' ||
    !query.trim()
  ) {
    throw new Error('Query must be a non-empty string.');
  }

  if (!Array.isArray(candidates)) {
    throw new TypeError('Candidates must be an array.');
  }

  if (candidates.length > MAX_RERANK_CANDIDATES) {
    throw new Error(
      `Cannot rerank more than ${MAX_RERANK_CANDIDATES} candidates.`
    );
  }

  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > MAX_RERANK_CANDIDATES
  ) {
    throw new Error(
      `Result limit must be between 1 and ${MAX_RERANK_CANDIDATES}.`
    );
  }

  if (candidates.length === 0) {
    return [];
  }

  // Validate all candidates before running inference.
  const seen = new Set();

  for (const candidate of candidates) {
    if (
      !candidate ||
      !Number.isSafeInteger(candidate.chunk_id) ||
      candidate.chunk_id <= 0
    ) {
      throw new Error('Invalid candidate chunk ID.');
    }

    if (
      typeof candidate.chunk_text !== 'string' ||
      !candidate.chunk_text.trim()
    ) {
      throw new Error('Invalid candidate chunk text.');
    }

    if (seen.has(candidate.chunk_id)) {
      throw new Error('Duplicate candidate chunk ID.');
    }

    seen.add(candidate.chunk_id);
  }

  const scoredResults = [];

  for (let index = 0; index < candidates.length; index++) {
    const candidate = candidates[index];

    const relevanceScore = await scorePair(
      query,
      candidate.chunk_text
    );

    scoredResults.push({
      ...candidate,
      previous_rank: index + 1,
      rerank_score: relevanceScore
    });
  }

  scoredResults.sort((a, b) =>
    b.rerank_score - a.rerank_score ||
    a.previous_rank - b.previous_rank
  );

  return scoredResults
    .slice(0, limit)
    .map((result, index) => ({
      ...result,
      rank: index + 1,
      rank_change: result.previous_rank - (index + 1),
      score: result.rerank_score,
      search_type: 'reranked'
    }));
}

module.exports = {
  rerankResults,
  DEFAULT_RERANK_LIMIT,
  MAX_RERANK_CANDIDATES
};
