const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');

const db = require('./db');

const {
  rerankedSearch
} = require('./services/rerankedSearch');

const {
  selectContext,
  DEFAULT_CONTEXT_BUDGET,
  DEFAULT_MAX_CHUNKS
} = require('./services/contextSelector');

const queries = [
  'What is a dangling pointer?',
  'How can I prevent dangling pointers in C++?',
  'What is the difference between stack and heap memory?',
  'What is polymorphism in C++?',
  'How do penguins survive in Antarctica?'
];

let passed = 0;
let failed = 0;

const summary = [];

async function testQuery(query) {
  console.log('\n========================================');
  console.log(`QUERY: ${query}`);
  console.log('========================================');

  const retrievalStart = performance.now();

  const response = await rerankedSearch(query, 20);

  const retrievalLatency =
    performance.now() - retrievalStart;

  assert.equal(
    response.success,
    true,
    response.error || 'Retrieval failed.'
  );

  assert.ok(Array.isArray(response.results));

  const candidates = response.results;

  const selectionStart = performance.now();

  const context = selectContext(candidates);

  const selectionLatency =
    performance.now() - selectionStart;

  const { selectedChunks, stats } = context;

  // Verify maximum chunk limit.
  assert.ok(
    selectedChunks.length <= DEFAULT_MAX_CHUNKS
  );

  // Verify estimated token budget.
  assert.ok(
    stats.estimated_context_tokens <=
      DEFAULT_CONTEXT_BUDGET
  );

  // Verify token accounting.
  assert.equal(
    stats.estimated_context_tokens +
      stats.remaining_tokens,
    DEFAULT_CONTEXT_BUDGET
  );

  // Verify unique chunk IDs.
  assert.equal(
    new Set(
      selectedChunks.map(chunk => chunk.chunk_id)
    ).size,
    selectedChunks.length
  );

  // Verify sequential citation IDs.
  assert.deepEqual(
    selectedChunks.map(chunk => chunk.source_id),
    selectedChunks.map((_, index) => index + 1)
  );

  // Verify selected chunks came from retrieval.
  let previousPosition = -1;

  for (const chunk of selectedChunks) {
    const position = candidates.findIndex(
      candidate =>
        candidate.chunk_id === chunk.chunk_id
    );

    assert.ok(position >= 0);

    // Preserve reranked order.
    assert.ok(position > previousPosition);

    previousPosition = position;

    const original = candidates[position];

    assert.equal(
      chunk.document_id,
      original.document_id
    );

    assert.equal(
      chunk.filename,
      original.filename
    );

    assert.equal(
      chunk.chunk_text,
      original.chunk_text.trim()
    );

    // Verify source exists in SQLite.
    const stored = db.prepare(`
      SELECT
        c.id AS chunk_id,
        c.document_id,
        c.chunk_text,
        d.filename
      FROM chunks c
      JOIN documents d
        ON c.document_id = d.id
      WHERE c.id = ?
    `).get(chunk.chunk_id);

    assert.ok(stored, 'Source chunk not found.');

    assert.equal(
      stored.document_id,
      chunk.document_id
    );

    assert.equal(
      stored.filename,
      chunk.filename
    );

    assert.equal(
      stored.chunk_text.trim(),
      chunk.chunk_text
    );
  }

  // Verify all candidates are accounted for.
  assert.equal(
    stats.selected_chunks +
      stats.duplicate_chunks +
      stats.budget_skipped_chunks +
      stats.limit_skipped_chunks,
    stats.input_candidates
  );

  // Empty retrieval must produce empty context.
  if (candidates.length === 0) {
    assert.equal(selectedChunks.length, 0);
    assert.equal(stats.estimated_context_tokens, 0);
  }

  console.log('\n===== SELECTED SOURCES =====');

  console.table(
    selectedChunks.map(chunk => ({
      source_id: chunk.source_id,
      chunk_id: chunk.chunk_id,
      rank: chunk.rank,
      filename: chunk.filename,
      estimated_tokens:
        chunk.estimated_context_tokens
    }))
  );

  for (const chunk of selectedChunks) {
    console.log(
      `\n[${chunk.source_id}] ${chunk.filename}`
    );

    console.log(`Chunk ID: ${chunk.chunk_id}`);

    console.log(chunk.chunk_text);
  }

  console.log('\n===== CONTEXT STATISTICS =====');

  console.table(stats);

  console.log(
    `Retrieval latency: ${
      retrievalLatency.toFixed(2)
    } ms`
  );

  console.log(
    `Context selection latency: ${
      selectionLatency.toFixed(2)
    } ms`
  );

  summary.push({
    query,
    retrieved: candidates.length,
    selected: selectedChunks.length,
    duplicates: stats.duplicate_chunks,
    budget_skipped: stats.budget_skipped_chunks,
    estimated_tokens: stats.estimated_context_tokens,
    retrieval_ms: retrievalLatency.toFixed(2),
    selection_ms: selectionLatency.toFixed(2)
  });
}

async function main() {
  console.log(
    '===== CONTEXT INTEGRATION TEST ====='
  );

  for (const query of queries) {
    try {
      await testQuery(query);

      passed++;

      console.log('\nPASS: Context integration');
    } catch (error) {
      failed++;

      console.error('\nFAIL:', query);
      console.error(error.message);
    }
  }

  console.log('\n===== OVERALL SUMMARY =====');

  console.table(summary);

  console.log('\n===== FINAL TEST SUMMARY =====');

  console.log(`Total tests: ${passed + failed}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close();
  });