const assert = require('node:assert/strict');

const {
  selectContext,
  estimateContextTokens,
  normalizeChunkText,
  DEFAULT_CONTEXT_BUDGET,
  DEFAULT_MAX_CHUNKS,
  MAX_CONTEXT_CHUNKS,
  SOURCE_OVERHEAD_TOKENS
} = require('./services/contextSelector');

const {
  CONTEXT_WINDOW,
  MAX_OUTPUT_TOKENS
} = require('./services/llmService');

let passed = 0;
let failed = 0;

function test(name, callback) {
  try {
    callback();

    passed++;

    console.log(`PASS: ${name}`);
  } catch (error) {
    failed++;

    console.error(`FAIL: ${name}`);
    console.error(error.message);
  }
}

function makeCandidate(id, text, extra = {}) {
  return {
    chunk_id: id,

    document_id: 1,

    filename: 'cpp-interview.pdf',

    chunk_text: text,

    chunk_index: id - 1,

    start_offset: 0,

    end_offset: text.length,

    rank: id,

    rerank_score: 10 - id,

    rrf_score: 0.03,

    ...extra
  };
}

const candidates = [
  makeCandidate(
    1,
    'Use smart pointers to manage object lifetimes.'
  ),

  makeCandidate(
    2,
    'Avoid accessing memory after it has been freed.'
  ),

  makeCandidate(
    3,
    'Set a deleted raw pointer to nullptr when appropriate.'
  ),

  makeCandidate(
    4,
    'Other pointers referencing freed memory remain dangling.'
  )
];

console.log('===== CONTEXT SELECTION TEST =====');

console.table({
  context_window: CONTEXT_WINDOW,
  max_output_tokens: MAX_OUTPUT_TOKENS,
  context_budget: DEFAULT_CONTEXT_BUDGET,
  default_max_chunks: DEFAULT_MAX_CHUNKS
});

test('Correct default context budget', () => {
  assert.equal(DEFAULT_CONTEXT_BUDGET, 2560);
});

test('Token estimation works', () => {
  assert.equal(estimateContextTokens('abcdef'), 2);
  assert.equal(estimateContextTokens('abcdefg'), 3);
  assert.equal(estimateContextTokens(''), 0);
});

test('Reject invalid token estimation input', () => {
  assert.throws(
    () => estimateContextTokens(null),
    /Text must be a string/
  );
});

test('Text normalization works', () => {
  assert.equal(
    normalizeChunkText('  Hello   WORLD \n'),
    'hello world'
  );
});

test('Select valid candidates', () => {
  const result = selectContext(candidates);

  assert.equal(result.selectedChunks.length, 4);
});

test('Preserve reranked candidate order', () => {
  const reordered = [
    candidates[2],
    candidates[0],
    candidates[1]
  ];

  const result = selectContext(reordered);

  assert.deepEqual(
    result.selectedChunks.map(c => c.chunk_id),
    [3, 1, 2]
  );
});

test('Assign sequential citation IDs', () => {
  const result = selectContext(candidates);

  assert.deepEqual(
    result.selectedChunks.map(c => c.source_id),
    [1, 2, 3, 4]
  );
});

test('Preserve document and chunk metadata', () => {
  const result = selectContext(candidates);

  const selected = result.selectedChunks[0];

  for (const field of [
    'chunk_id',
    'document_id',
    'filename',
    'chunk_index',
    'start_offset',
    'end_offset',
    'rank',
    'rerank_score',
    'rrf_score'
  ]) {
    assert.equal(
      selected[field],
      candidates[0][field]
    );
  }
});

test('Remove duplicate chunk IDs', () => {
  const result = selectContext([
    candidates[0],
    candidates[0],
    candidates[1]
  ]);

  assert.equal(result.selectedChunks.length, 2);
  assert.equal(result.stats.duplicate_chunks, 1);
});

test('Remove duplicate text across documents', () => {
  const duplicate = makeCandidate(
    100,
    candidates[0].chunk_text,
    {
      document_id: 2,
      filename: 'another-document.pdf'
    }
  );

  const result = selectContext([
    candidates[0],
    duplicate
  ]);

  assert.equal(result.selectedChunks.length, 1);
  assert.equal(result.stats.duplicate_chunks, 1);
});

test('Remove normalized duplicate text', () => {
  const duplicate = makeCandidate(
    100,
    '  USE SMART POINTERS TO MANAGE OBJECT LIFETIMES.  '
  );

  const result = selectContext([
    candidates[0],
    duplicate
  ]);

  assert.equal(result.selectedChunks.length, 1);
  assert.equal(result.stats.duplicate_chunks, 1);
});

test('Respect custom maximum chunk count', () => {
  const result = selectContext(
    candidates,
    { maxChunks: 2 }
  );

  assert.equal(result.selectedChunks.length, 2);
  assert.equal(result.stats.limit_skipped_chunks, 2);
});

test('Respect default maximum chunk count', () => {
  const manyCandidates = Array.from(
    { length: 10 },
    (_, index) =>
      makeCandidate(
        index + 1,
        `Unique document passage number ${index + 1}.`
      )
  );

  const result = selectContext(manyCandidates);

  assert.equal(
    result.selectedChunks.length,
    DEFAULT_MAX_CHUNKS
  );
});

test('Respect token budget', () => {
  const result = selectContext(
    candidates,
    { tokenBudget: 100 }
  );

  assert.ok(
    result.stats.estimated_context_tokens <= 100
  );

  assert.ok(
    result.stats.budget_skipped_chunks > 0
  );
});

test('Skip oversized chunk and select smaller chunk', () => {
  const large = makeCandidate(
    100,
    'Large document passage. '.repeat(500)
  );

  const result = selectContext(
    [large, candidates[0]],
    { tokenBudget: 150 }
  );

  assert.equal(result.selectedChunks.length, 1);

  assert.equal(
    result.selectedChunks[0].chunk_id,
    candidates[0].chunk_id
  );

  assert.equal(result.stats.budget_skipped_chunks, 1);
});

test('Allow exact token budget match', () => {
  const candidate = candidates[0];

  const requiredTokens =
    estimateContextTokens(candidate.chunk_text) +
    estimateContextTokens(candidate.filename) +
    SOURCE_OVERHEAD_TOKENS;

  const result = selectContext(
    [candidate],
    { tokenBudget: requiredTokens }
  );

  assert.equal(result.selectedChunks.length, 1);
  assert.equal(result.stats.remaining_tokens, 0);
});

test('Return empty context when budget is too small', () => {
  const result = selectContext(
    candidates,
    { tokenBudget: 1 }
  );

  assert.equal(result.selectedChunks.length, 0);

  assert.equal(
    result.stats.budget_skipped_chunks,
    candidates.length
  );
});

test('Handle empty candidate list', () => {
  const result = selectContext([]);

  assert.deepEqual(result.selectedChunks, []);

  assert.equal(result.stats.selected_chunks, 0);
  assert.equal(result.stats.estimated_context_tokens, 0);
});

test('Do not modify original candidates', () => {
  const original = JSON.parse(
    JSON.stringify(candidates)
  );

  selectContext(candidates);

  assert.deepEqual(candidates, original);
});

test('Correct token statistics', () => {
  const result = selectContext(candidates);

  const total = result.selectedChunks.reduce(
    (sum, chunk) =>
      sum + chunk.estimated_context_tokens,
    0
  );

  assert.equal(
    result.stats.estimated_context_tokens,
    total
  );

  assert.equal(
    result.stats.remaining_tokens,
    DEFAULT_CONTEXT_BUDGET - total
  );
});

test('Account for all input candidates', () => {
  const result = selectContext(
    [
      candidates[0],
      candidates[0],
      makeCandidate(100, 'Large '.repeat(2000)),
      candidates[1],
      candidates[2]
    ],
    { maxChunks: 2 }
  );

  const stats = result.stats;

  assert.equal(
    stats.selected_chunks +
    stats.duplicate_chunks +
    stats.budget_skipped_chunks +
    stats.limit_skipped_chunks,
    stats.input_candidates
  );
});

test('Reject invalid candidate lists', () => {
  for (const input of [null, {}, 'text', 123]) {
    assert.throws(
      () => selectContext(input),
      /Candidates must be an array/
    );
  }
});

test('Reject invalid chunk IDs', () => {
  for (const id of [0, -1, 1.5, '1', null]) {
    assert.throws(
      () => selectContext([
        {
          ...candidates[0],
          chunk_id: id
        }
      ]),
      /Invalid candidate chunk ID/
    );
  }
});

test('Reject invalid document IDs', () => {
  assert.throws(
    () => selectContext([
      {
        ...candidates[0],
        document_id: null
      }
    ]),
    /Invalid candidate document ID/
  );
});

test('Reject invalid chunk text', () => {
  for (const text of ['', '   ', null, 123]) {
    assert.throws(
      () => selectContext([
        {
          ...candidates[0],
          chunk_text: text
        }
      ]),
      /Invalid candidate chunk text/
    );
  }
});

test('Reject invalid filenames', () => {
  assert.throws(
    () => selectContext([
      {
        ...candidates[0],
        filename: ''
      }
    ]),
    /Invalid candidate filename/
  );
});

test('Reject invalid token budgets', () => {
  for (const budget of [
    0,
    -1,
    1.5,
    '100',
    null,
    DEFAULT_CONTEXT_BUDGET + 1
  ]) {
    assert.throws(
      () => selectContext(
        candidates,
        { tokenBudget: budget }
      ),
      /Token budget must be between/
    );
  }
});

test('Reject invalid maximum chunk limits', () => {
  for (const limit of [
    0,
    -1,
    1.5,
    '6',
    null,
    MAX_CONTEXT_CHUNKS + 1
  ]) {
    assert.throws(
      () => selectContext(
        candidates,
        { maxChunks: limit }
      ),
      /Maximum chunks must be between/
    );
  }
});

test('Support old chunks without optional metadata', () => {
  const result = selectContext([
    {
      chunk_id: 500,
      document_id: 7,
      filename: 'old-document.pdf',
      chunk_text: 'A pointer stores a memory address.'
    }
  ]);

  assert.equal(result.selectedChunks.length, 1);

  assert.equal(
    result.selectedChunks[0].chunk_index,
    null
  );

  assert.equal(
    result.selectedChunks[0].start_offset,
    null
  );
});

const sampleResult = selectContext(candidates);

console.log('\n===== SELECTED CONTEXT =====');

console.table(
  sampleResult.selectedChunks.map(chunk => ({
    source_id: chunk.source_id,
    chunk_id: chunk.chunk_id,
    filename: chunk.filename,
    estimated_tokens: chunk.estimated_context_tokens
  }))
);

for (const chunk of sampleResult.selectedChunks) {
  console.log(
    `\n[${chunk.source_id}] ${chunk.filename}`
  );

  console.log(chunk.chunk_text);
}

console.log('\n===== CONTEXT STATISTICS =====');

console.table(sampleResult.stats);

console.log('\n===== FINAL TEST SUMMARY =====');

console.log(`Total tests: ${passed + failed}`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);

if (failed > 0) {
  process.exitCode = 1;
}