const { performance } = require('node:perf_hooks');

const OLLAMA_URL = 'http://127.0.0.1:11434';
const MODEL_NAME = 'qwen2.5:3b';

const CONTEXT_WINDOW = 4096;
const MAX_OUTPUT_TOKENS = 256;
const TEMPERATURE = 0;
const REQUEST_TIMEOUT_MS = 180000;
const HEALTH_TIMEOUT_MS = 10000;
const KEEP_ALIVE = '5m';

function validatePrompt(prompt, name) {
  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw new Error(`${name} must be a non-empty string.`);
  }
}

function toSeconds(nanoseconds) {
  return Number.isFinite(nanoseconds)
    ? nanoseconds / 1e9
    : 0;
}

async function ollamaRequest(path, options = {}, timeout) {
  let response;

  try {
    response = await fetch(`${OLLAMA_URL}${path}`, {
      ...options,
      signal: AbortSignal.timeout(timeout)
    });
  } catch (error) {
    if (
      error.name === 'TimeoutError' ||
      error.name === 'AbortError'
    ) {
      throw new Error('Ollama request timed out.');
    }

    throw new Error(
      'Unable to connect to Ollama. Make sure Ollama is running.',
      { cause: error }
    );
  }

  if (!response.ok) {
    const details = await response.text();

    throw new Error(
      `Ollama HTTP ${response.status}: ${details}`
    );
  }

  try {
    return await response.json();
  } catch (error) {
    if (
      error.name === 'TimeoutError' ||
      error.name === 'AbortError'
    ) {
      throw new Error('Ollama request timed out.');
    }

    throw new Error(
      'Invalid JSON response received from Ollama.',
      { cause: error }
    );
  }
}

async function checkLLMHealth() {
  try {
    const data = await ollamaRequest(
      '/api/tags',
      {},
      HEALTH_TIMEOUT_MS
    );

    if (!Array.isArray(data.models)) {
      throw new Error('Invalid Ollama model list.');
    }

    const modelAvailable = data.models.some(
      (model) =>
        model.name === MODEL_NAME ||
        model.model === MODEL_NAME
    );

    return {
      available: modelAvailable,
      serverReachable: true,
      modelAvailable,
      model: MODEL_NAME,
      error: modelAvailable
        ? null
        : `Required model ${MODEL_NAME} is not installed.`
    };
  } catch (error) {
    return {
      available: false,
      serverReachable: false,
      modelAvailable: false,
      model: MODEL_NAME,
      error: error.message
    };
  }
}

async function generateAnswer(systemPrompt, userPrompt) {
  validatePrompt(systemPrompt, 'System prompt');
  validatePrompt(userPrompt, 'User prompt');

  const start = performance.now();

  const data = await ollamaRequest(
    '/api/chat',
    {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        model: MODEL_NAME,

        messages: [
          {
            role: 'system',
            content: systemPrompt.trim()
          },
          {
            role: 'user',
            content: userPrompt.trim()
          }
        ],

        stream: false,
        keep_alive: KEEP_ALIVE,

        options: {
          temperature: TEMPERATURE,
          num_ctx: CONTEXT_WINDOW,
          num_predict: MAX_OUTPUT_TOKENS
        }
      })
    },
    REQUEST_TIMEOUT_MS
  );

  const latency = performance.now() - start;

  if (data.done !== true) {
    throw new Error('Ollama returned an incomplete response.');
  }

  if (
    typeof data.message?.content !== 'string' ||
    !data.message.content.trim()
  ) {
    throw new Error('Ollama returned an empty or invalid answer.');
  }

  const generationSeconds = toSeconds(
    data.eval_duration
  );

  const generatedTokens = Number.isFinite(data.eval_count)
    ? data.eval_count
    : 0;

  const tokensPerSecond =
    generationSeconds > 0
      ? generatedTokens / generationSeconds
      : 0;

  return {
    answer: data.message.content.trim(),

    model: MODEL_NAME,

    doneReason: data.done_reason || 'unknown',

    truncated: data.done_reason === 'length',

    stats: {
      latency_ms: latency,

      model_load_ms:
        toSeconds(data.load_duration) * 1000,

      prompt_processing_ms:
        toSeconds(data.prompt_eval_duration) * 1000,

      generation_ms:
        generationSeconds * 1000,

      prompt_tokens:
        data.prompt_eval_count || 0,

      generated_tokens:
        generatedTokens,

      tokens_per_second:
        tokensPerSecond
    }
  };
}

module.exports = {
  checkLLMHealth,
  generateAnswer,
  MODEL_NAME,
  OLLAMA_URL,
  CONTEXT_WINDOW,
  MAX_OUTPUT_TOKENS,
  TEMPERATURE,
  REQUEST_TIMEOUT_MS
};