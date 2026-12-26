const {
  CONTEXT_WINDOW,
  MAX_OUTPUT_TOKENS
} = require('./llmService');

const SYSTEM_PROMPT_BUDGET = 768;
const QUESTION_BUDGET = 256;
const SAFETY_MARGIN = 256;

const DEFAULT_CONTEXT_BUDGET =
  CONTEXT_WINDOW -
  MAX_OUTPUT_TOKENS -
  SYSTEM_PROMPT_BUDGET -
  QUESTION_BUDGET -
  SAFETY_MARGIN;

const DEFAULT_MAX_CHUNKS = 6;
const MAX_CONTEXT_CHUNKS = 20;
const SOURCE_OVERHEAD_TOKENS = 32;

function estimateContextTokens(text) {
  if (typeof text !== 'string') {
    throw new Error('Text must be a string.');
  }

  return Math.ceil(text.length / 3);
}

function normalizeChunkText(text) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function validateCandidate(candidate) {
  if (!candidate || typeof candidate !== 'object') {
    throw new Error('Invalid context candidate.');
  }

  if (
    !Number.isSafeInteger(candidate.chunk_id) ||
    candidate.chunk_id <= 0
  ) {
    throw new Error('Invalid candidate chunk ID.');
  }

  if (
    !Number.isSafeInteger(candidate.document_id) ||
    candidate.document_id <= 0
  ) {
    throw new Error('Invalid candidate document ID.');
  }

  if (
    typeof candidate.chunk_text !== 'string' ||
    !candidate.chunk_text.trim()
  ) {
    throw new Error('Invalid candidate chunk text.');
  }

  if (
    typeof candidate.filename !== 'string' ||
    !candidate.filename.trim()
  ) {
    throw new Error('Invalid candidate filename.');
  }
}

function selectContext(
  candidates,
  options = {}
) {
  if (!Array.isArray(candidates)) {
    throw new Error('Candidates must be an array.');
  }

  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options)
  ) {
    throw new Error('Invalid context options.');
  }

  const {
    tokenBudget = DEFAULT_CONTEXT_BUDGET,
    maxChunks = DEFAULT_MAX_CHUNKS
  } = options;

  if (
    !Number.isSafeInteger(tokenBudget) ||
    tokenBudget < 1 ||
    tokenBudget > DEFAULT_CONTEXT_BUDGET
  ) {
    throw new Error(
      `Token budget must be between 1 and ${DEFAULT_CONTEXT_BUDGET}.`
    );
  }

  if (
    !Number.isSafeInteger(maxChunks) ||
    maxChunks < 1 ||
    maxChunks > MAX_CONTEXT_CHUNKS
  ) {
    throw new Error(
      `Maximum chunks must be between 1 and ${MAX_CONTEXT_CHUNKS}.`
    );
  }

  // Validate input before selecting any context.
  for (const candidate of candidates) {
    validateCandidate(candidate);
  }

  const selectedChunks = [];

  const seenChunkIds = new Set();
  const seenTexts = new Set();

  let usedTokens = 0;
  let duplicateChunks = 0;
  let budgetSkippedChunks = 0;
  let limitSkippedChunks = 0;

  for (const candidate of candidates) {
    if (selectedChunks.length >= maxChunks) {
      limitSkippedChunks++;
      continue;
    }

    const normalizedText = normalizeChunkText(
      candidate.chunk_text
    );

    if (
      seenChunkIds.has(candidate.chunk_id) ||
      seenTexts.has(normalizedText)
    ) {
      duplicateChunks++;
      continue;
    }

    const text = candidate.chunk_text.trim();

    const estimatedTokens =
      estimateContextTokens(text) +
      estimateContextTokens(candidate.filename) +
      SOURCE_OVERHEAD_TOKENS;

    if (usedTokens + estimatedTokens > tokenBudget) {
      budgetSkippedChunks++;
      continue;
    }

    const sourceId = selectedChunks.length + 1;

    selectedChunks.push({
      source_id: sourceId,

      chunk_id: candidate.chunk_id,

      document_id: candidate.document_id,

      filename: candidate.filename,

      chunk_text: text,

      chunk_index: candidate.chunk_index ?? null,

      start_offset: candidate.start_offset ?? null,

      end_offset: candidate.end_offset ?? null,

      rank: candidate.rank ?? null,

      rerank_score: candidate.rerank_score ?? null,

      rrf_score: candidate.rrf_score ?? null,

      estimated_context_tokens: estimatedTokens
    });

    seenChunkIds.add(candidate.chunk_id);
    seenTexts.add(normalizedText);

    usedTokens += estimatedTokens;
  }

  return {
    selectedChunks,

    stats: {
      input_candidates: candidates.length,

      selected_chunks: selectedChunks.length,

      duplicate_chunks: duplicateChunks,

      budget_skipped_chunks: budgetSkippedChunks,

      limit_skipped_chunks: limitSkippedChunks,

      token_budget: tokenBudget,

      estimated_context_tokens: usedTokens,

      remaining_tokens: tokenBudget - usedTokens,

      max_chunks: maxChunks
    }
  };
}

module.exports = {
  selectContext,
  estimateContextTokens,
  normalizeChunkText,
  DEFAULT_CONTEXT_BUDGET,
  DEFAULT_MAX_CHUNKS,
  MAX_CONTEXT_CHUNKS,
  SYSTEM_PROMPT_BUDGET,
  QUESTION_BUDGET,
  SAFETY_MARGIN,
  SOURCE_OVERHEAD_TOKENS
};