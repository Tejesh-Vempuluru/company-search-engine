const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { execFileSync } = require('node:child_process');

const API_URL = 'http://localhost:5000/api';

const OLLAMA_URL = 'http://127.0.0.1:11434';

const MODEL_NAME = 'qwen2.5:3b';

const ANSWERABLE_QUESTION =
  'What is a dangling pointer?';

const UNANSWERABLE_QUESTION =
  'How do penguins survive in Antarctica?';

const WARM_RUNS = 5;

const UNANSWERABLE_RUNS = 5;

const TIMEOUT_MS = 240000;

const REPORT_PATH = path.join(
  __dirname,
  'ragBenchmarkReport.txt'
);

const reportLines = [];

function log(message = '') {
  console.log(message);
  reportLines.push(String(message));
}

function round(value) {
  return Number(value.toFixed(2));
}

function getMemoryStats() {
  const total = os.totalmem();
  const free = os.freemem();

  return {
    total_ram_gb: round(total / 1024 ** 3),
    free_ram_gb: round(free / 1024 ** 3),
    used_ram_gb: round((total - free) / 1024 ** 3)
  };
}

async function requestJSON(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status}: ${JSON.stringify(data)}`
    );
  }

  return data;
}

async function getLoadedModels() {
  const data = await requestJSON(
    `${OLLAMA_URL}/api/ps`
  );

  return data.models || [];
}

async function isModelLoaded() {
  const models = await getLoadedModels();

  return models.some(
    model =>
      model.name === MODEL_NAME ||
      model.model === MODEL_NAME
  );
}

async function unloadModel() {
  if (!(await isModelLoaded())) {
    log('LLM is already unloaded.');
    return;
  }

  log(`Unloading ${MODEL_NAME}...`);

  execFileSync(
    'ollama',
    ['stop', MODEL_NAME],
    {
      stdio: 'inherit',
      timeout: 30000
    }
  );

  // Wait until Ollama confirms model removal.

  for (let attempt = 0; attempt < 20; attempt++) {
    if (!(await isModelLoaded())) {
      log('LLM unloaded successfully.');
      return;
    }

    await new Promise(resolve =>
      setTimeout(resolve, 500)
    );
  }

  throw new Error(
    'Unable to confirm that the LLM was unloaded.'
  );
}

async function warmupRetrieval() {
  log('\nWarming up retrieval models...');

  const start = performance.now();

  const results = await requestJSON(
    `${API_URL}/search/reranked`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query: ANSWERABLE_QUESTION,
        limit: 20
      })
    }
  );

  assert.ok(Array.isArray(results));
  assert.ok(results.length > 0);

  log(
    `Retrieval warmup: ${
      round(performance.now() - start)
    } ms`
  );

  log(`Retrieved results: ${results.length}`);
}

async function runBenchmark(
  label,
  question,
  expectedStatus
) {
  log(`\n===== ${label} =====`);

  const memoryBefore = getMemoryStats();

  const modelLoadedBefore = await isModelLoaded();

  const start = performance.now();

  const result = await requestJSON(
    `${API_URL}/ask`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ question })
    }
  );

  const apiLatency = performance.now() - start;

  const memoryAfter = getMemoryStats();

  const modelLoadedAfter = await isModelLoaded();

  assert.equal(result.success, true);

  assert.equal(
    result.status,
    expectedStatus
  );

  const stats = result.stats;

  assert.ok(stats);

  assert.ok(
    Number.isFinite(stats.total_latency_ms)
  );

  const record = {
    label,

    question,

    status: result.status,

    api_latency_ms: round(apiLatency),

    total_latency_ms: round(
      stats.total_latency_ms
    ),

    retrieval_latency_ms: round(
      stats.retrieval_latency_ms
    ),

    generation_latency_ms: round(
      stats.generation_latency_ms
    ),

    prompt_tokens: stats.actual_prompt_tokens,

    generated_tokens: stats.generated_tokens,

    tokens_per_second: round(
      stats.tokens_per_second
    ),

    retrieved_candidates:
      stats.retrieved_candidates,

    included_sources:
      stats.included_sources,

    cited_sources:
      stats.cited_sources,

    llm_called: stats.llm_called,

    model_loaded_before: modelLoadedBefore,

    model_loaded_after: modelLoadedAfter,

    free_ram_before_gb:
      memoryBefore.free_ram_gb,

    free_ram_after_gb:
      memoryAfter.free_ram_gb,

    answer: result.answer,

    citation_ids: result.citation_ids
  };

  if (expectedStatus === 'answered') {
    assert.equal(stats.llm_called, true);

    assert.ok(result.sources.length > 0);

    assert.ok(result.citation_ids.length > 0);
  }

  if (expectedStatus === 'insufficient_information') {
    assert.equal(result.sources.length, 0);

    assert.equal(result.citation_ids.length, 0);
  }

  log(JSON.stringify(record, null, 2));

  return record;
}

function average(values) {
  return values.reduce(
    (sum, value) => sum + value,
    0
  ) / values.length;
}

function median(values) {
  const sorted = [...values].sort(
    (a, b) => a - b
  );

  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (
        sorted[middle - 1] +
        sorted[middle]
      ) / 2
    : sorted[middle];
}

function summarize(label, records) {
  const latencies = records.map(
    record => record.total_latency_ms
  );

  const summary = {
    scenario: label,

    runs: records.length,

    average_latency_ms: round(
      average(latencies)
    ),

    median_latency_ms: round(
      median(latencies)
    ),

    minimum_latency_ms: Math.min(
      ...latencies
    ),

    maximum_latency_ms: Math.max(
      ...latencies
    ),

    average_api_latency_ms: round(
      average(
        records.map(
          record => record.api_latency_ms
        )
      )
    ),

    average_retrieval_ms: round(
      average(
        records.map(
          record => record.retrieval_latency_ms
        )
      )
    ),

    average_generation_ms: round(
      average(
        records.map(
          record => record.generation_latency_ms
        )
      )
    ),

    average_prompt_tokens: round(
      average(
        records.map(
          record => record.prompt_tokens
        )
      )
    ),

    average_generated_tokens: round(
      average(
        records.map(
          record => record.generated_tokens
        )
      )
    ),

    average_tokens_per_second: round(
      average(
        records.map(
          record => record.tokens_per_second
        )
      )
    ),

    llm_calls: records.filter(
      record => record.llm_called
    ).length,

    minimum_observed_free_ram_gb: Math.min(
      ...records.flatMap(record => [
        record.free_ram_before_gb,
        record.free_ram_after_gb
      ])
    )
  };

  log(JSON.stringify(summary, null, 2));

  return summary;
}

async function main() {
  log('===== RAG PERFORMANCE BENCHMARK =====');

  log(`Date: ${new Date().toISOString()}`);

  log(`Model: ${MODEL_NAME}`);

  log(`Node version: ${process.version}`);

  log(`CPU: ${os.cpus()[0]?.model}`);

  log(`Logical CPUs: ${os.cpus().length}`);

  log('\nInitial memory:');

  log(
    JSON.stringify(getMemoryStats(), null, 2)
  );

  // Check Ollama availability.

  const tags = await requestJSON(
    `${OLLAMA_URL}/api/tags`
  );

  assert.ok(
    tags.models.some(
      model =>
        model.name === MODEL_NAME ||
        model.model === MODEL_NAME
    ),
    'Required LLM is not installed.'
  );

  log('\nOllama connection successful.');

  // Warm up embedding and reranking models.

  await warmupRetrieval();

  // Prepare the cold LLM benchmark.

  await unloadModel();

  const coldResult = await runBenchmark(
    'Cold LLM request',
    ANSWERABLE_QUESTION,
    'answered'
  );

  assert.equal(
    coldResult.model_loaded_before,
    false
  );

  assert.equal(
    coldResult.model_loaded_after,
    true
  );

  // Warm LLM benchmark.

  const warmResults = [];

  for (let i = 1; i <= WARM_RUNS; i++) {
    const result = await runBenchmark(
      `Warm LLM request ${i}`,
      ANSWERABLE_QUESTION,
      'answered'
    );

    assert.equal(
      result.model_loaded_before,
      true
    );

    warmResults.push(result);
  }

  // Unanswerable benchmark.

  const unanswerableResults = [];

  for (
    let i = 1;
    i <= UNANSWERABLE_RUNS;
    i++
  ) {
    const result = await runBenchmark(
      `Unanswerable request ${i}`,
      UNANSWERABLE_QUESTION,
      'insufficient_information'
    );

    unanswerableResults.push(result);
  }

  // Final summary.

  log('\n===== BENCHMARK SUMMARY =====');

  const coldSummary = summarize(
    'Cold LLM',
    [coldResult]
  );

  const warmSummary = summarize(
    'Warm LLM',
    warmResults
  );

  summarize(
    'Unanswerable',
    unanswerableResults
  );

  const coldWarmDifference =
    coldSummary.average_latency_ms -
    warmSummary.average_latency_ms;

  log(
    `\nObserved cold-warm latency difference: ${
      round(coldWarmDifference)
    } ms`
  );

  log('\nFinal memory:');

  log(
    JSON.stringify(getMemoryStats(), null, 2)
  );

  log('\nBenchmark completed successfully.');
}

main()
  .catch(error => {
    log(`\nBenchmark failed: ${error.message}`);

    process.exitCode = 1;
  })
  .finally(() => {
    fs.writeFileSync(
      REPORT_PATH,
      reportLines.join('\n'),
      'utf8'
    );

    console.log(
      `\nReport saved to: ${REPORT_PATH}`
    );
  });