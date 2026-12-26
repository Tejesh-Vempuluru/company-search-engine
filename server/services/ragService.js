const { performance } = require('node:perf_hooks');

const {
  rerankedSearch
} = require('./rerankedSearch');

const {
  selectContext
} = require('./contextSelector');

const {
  buildPrompt,
  MAX_QUESTION_LENGTH
} = require('./promptBuilder');

const {
  validateAnswer
} = require('./answerValidator');

const {
  generateAnswer,
  MODEL_NAME
} = require('./llmService');

const RAG_RETRIEVAL_LIMIT = 20;

const NO_ANSWER_MESSAGE =
  'I could not find sufficient information in the uploaded documents to answer this question.';

function validateQuestion(question) {
  if (
    typeof question !== 'string' ||
    !question.trim()
  ) {
    return {
      valid: false,
      error: 'Question must be a non-empty string.'
    };
  }

  const cleanedQuestion = question.trim();

  if (
    cleanedQuestion.length > MAX_QUESTION_LENGTH
  ) {
    return {
      valid: false,
      error:
        `Question must not exceed ${MAX_QUESTION_LENGTH} characters.`
    };
  }

  return {
    valid: true,
    question: cleanedQuestion
  };
}

async function askQuestion(question) {
  const validation = validateQuestion(question);

  if (!validation.valid) {
    return {
      success: false,
      error: validation.error
    };
  }

  const cleanedQuestion = validation.question;

  const totalStart = performance.now();

  const stats = {
    retrieval_latency_ms: 0,
    context_selection_latency_ms: 0,
    prompt_building_latency_ms: 0,
   generation_latency_ms: 0,
   answer_validation_latency_ms: 0,
   total_latency_ms: 0,

    retrieved_candidates: 0,
    selected_chunks: 0,
    included_sources: 0,
    excluded_sources: 0,
    cited_sources: 0,

    estimated_context_tokens: 0,
    estimated_prompt_tokens: 0,

    actual_prompt_tokens: 0,
    generated_tokens: 0,
    tokens_per_second: 0,

    llm_called: false
  };

  // STEP 1: Retrieve and rerank documents.

  const retrievalStart = performance.now();

  const retrieval = await rerankedSearch(
    cleanedQuestion,
    RAG_RETRIEVAL_LIMIT
  );

  stats.retrieval_latency_ms =
    performance.now() - retrievalStart;

  if (!retrieval.success) {
    return {
      success: false,
      error: retrieval.error
    };
  }

  stats.retrieved_candidates =
    retrieval.results.length;

  // STEP 2: Select context.

  const contextStart = performance.now();

  const context = selectContext(
    retrieval.results
  );

  stats.context_selection_latency_ms =
    performance.now() - contextStart;

  stats.selected_chunks =
    context.selectedChunks.length;

  stats.estimated_context_tokens =
    context.stats.estimated_context_tokens;

  // STEP 3: Construct the grounded prompt.

  const promptStart = performance.now();

  const prompt = buildPrompt(
    cleanedQuestion,
    context.selectedChunks
  );

  stats.prompt_building_latency_ms =
    performance.now() - promptStart;

  stats.included_sources =
    prompt.sources.length;

  stats.excluded_sources =
    prompt.excludedSources.length;

  stats.estimated_prompt_tokens =
    prompt.stats.estimated_prompt_tokens;

  // STEP 4: Skip generation without context.

  if (!prompt.hasContext) {
    stats.total_latency_ms =
      performance.now() - totalStart;

    let reason = 'NO_USABLE_CONTEXT';

    if (retrieval.results.length === 0) {
      reason = 'NO_RETRIEVAL_RESULTS';
    } else if (
      context.selectedChunks.length > 0 &&
      prompt.sources.length === 0
    ) {
      reason = 'ALL_SOURCES_EXCLUDED';
    }

    return {
      success: true,

      status: 'insufficient_information',

      reason,

      question: cleanedQuestion,

      answer: NO_ANSWER_MESSAGE,

      sources: [],

      citation_ids: [],

      model: MODEL_NAME,

      stats
    };
  }

  // STEP 5: Generate an answer.

  const generationStart = performance.now();

  stats.llm_called = true;

  const generation = await generateAnswer(
    prompt.systemPrompt,
    prompt.userPrompt
  );

  stats.generation_latency_ms =
    performance.now() - generationStart;

  stats.actual_prompt_tokens =
    generation.stats.prompt_tokens;

  stats.generated_tokens =
    generation.stats.generated_tokens;

  stats.tokens_per_second =
    generation.stats.tokens_per_second;

  stats.total_latency_ms =
    performance.now() - totalStart;

  // STEP 6: Reject incomplete answers.

  if (generation.truncated) {
    return {
      success: false,

      error:
        'The generated answer exceeded the output token limit.',

      code: 'ANSWER_TRUNCATED',

      stats
    };
  }
// STEP 7: Validate generated answer.

const answer = generation.answer.trim();

const validationStart = performance.now();

const answerValidation = validateAnswer(
  answer,
  prompt.sources
);

  stats.answer_validation_latency_ms =
    performance.now() - validationStart;

  stats.cited_sources =
    answerValidation.citedSources.length;

  stats.total_latency_ms =
    performance.now() - totalStart;

  // STEP 8: Reject invalid answers.

  if (!answerValidation.valid) {
    return {
      success: false,

      code: 'INVALID_GENERATED_ANSWER',

      reason: answerValidation.reason,

      error:
        'The generated answer could not be validated against the available document citations.',

      stats
    };
  }

  // STEP 9: Handle insufficient information.

  if (
    answerValidation.status ===
    'insufficient_information'
  ) {
    return {
      success: true,

      status: 'insufficient_information',

      reason: answerValidation.reason,

      question: cleanedQuestion,

      answer: NO_ANSWER_MESSAGE,

      sources: [],

      citation_ids: [],

      model: generation.model,

      stats
    };
  }

  // STEP 10: Return validated answer.

  return {
    success: true,

    status: 'answered',

    question: cleanedQuestion,

    answer,

    sources: answerValidation.citedSources,

    citation_ids: answerValidation.citationIDs,

    model: generation.model,

    stats
  };
}

module.exports = {
  askQuestion,
  RAG_RETRIEVAL_LIMIT,
  NO_ANSWER_MESSAGE
};