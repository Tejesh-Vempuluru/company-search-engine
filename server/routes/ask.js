const express = require('express');

const {
  askQuestion
} = require('../services/ragService');

const router = express.Router();

function classifyServiceError(error) {
  const message = String(
    error?.message || ''
  );

  const causeCode = error?.cause?.code;

  const errorCode = error?.code;

  const connectionCodes = [
    'ECONNREFUSED',
    'ECONNRESET',
    'ENOTFOUND',
    'EHOSTUNREACH',
    'UND_ERR_CONNECT_TIMEOUT'
  ];

  // Ollama request timeout.

  if (
    /Ollama request timed out/i.test(message) ||
    error?.name === 'TimeoutError'
  ) {
    return {
      status: 504,
      code: 'SERVICE_TIMEOUT',
      error:
        'The AI service took too long to respond. Please try again.'
    };
  }

  // Connection failures.

  if (
    /Unable to connect to Ollama/i.test(message) ||
    /fetch failed/i.test(message) ||
    connectionCodes.includes(causeCode) ||
    connectionCodes.includes(errorCode)
  ) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      error:
        'A required AI or document search service is unavailable. Please try again later.'
    };
  }

  // Invalid or unsuccessful Ollama responses.

  if (
    /Ollama HTTP/i.test(message) ||
    /Invalid JSON response received from Ollama/i.test(message) ||
    /Ollama returned an incomplete response/i.test(message) ||
    /Ollama returned an empty or invalid answer/i.test(message)
  ) {
    return {
      status: 502,
      code: 'LLM_RESPONSE_ERROR',
      error:
        'The AI service could not generate a valid response.'
    };
  }

  // Prompt budget failure.

  if (
    /exceeds.*estimated token budget/i.test(message)
  ) {
    return {
      status: 500,
      code: 'PROMPT_BUDGET_EXCEEDED',
      error:
        'The retrieved information exceeded the available AI context budget.'
    };
  }

  // Unexpected internal failure.

  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    error:
      'Unable to generate an answer. Please try again.'
  };
}

router.post('/ask', async (req, res) => {
  try {
    const { question } = req.body || {};

    const result = await askQuestion(question);

    // Handle unsuccessful RAG responses.

    if (!result.success) {
      if (
        result.code === 'INVALID_GENERATED_ANSWER' ||
        result.code === 'ANSWER_TRUNCATED'
      ) {
        console.warn(
          '[RAG] Generated answer rejected:',
          result.code,
          result.reason || ''
        );

        return res.status(502).json({
          success: false,
          code: result.code,
          error: result.error
        });
      }

      return res.status(400).json({
        success: false,
        code: 'INVALID_QUESTION',
        error: result.error
      });
    }

    // Log useful performance information.

    console.log('[RAG] Request completed:', {
      status: result.status,

      model: result.model,

      retrieved:
        result.stats.retrieved_candidates,

      included:
        result.stats.included_sources,

      cited:
        result.stats.cited_sources,

      llm_called:
        result.stats.llm_called,

      latency_ms: Number(
        result.stats.total_latency_ms.toFixed(2)
      )
    });

    return res.status(200).json(result);

  } catch (error) {
    console.error('[RAG] Request failed:', error);

    const failure = classifyServiceError(error);

    return res.status(failure.status).json({
      success: false,
      code: failure.code,
      error: failure.error
    });
  }
});

module.exports = router;