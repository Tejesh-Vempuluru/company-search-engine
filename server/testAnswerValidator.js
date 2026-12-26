const assert = require('node:assert/strict');

const {
  extractCitationIDs,
  validateAnswer
} = require('./services/answerValidator');

const {
  INSUFFICIENT_INFORMATION
} = require('./services/promptBuilder');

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

const sources = [
  {
    source_id: 1,
    chunk_id: 101,
    document_id: 1,
    filename: 'EmployeePolicy.pdf',
    chunk_text:
      'Employees receive 20 paid leave days.'
  },

  {
    source_id: 2,
    chunk_id: 102,
    document_id: 2,
    filename: 'OfficePolicy.pdf',
    chunk_text:
      'The office opens at 9 AM.'
  },

  {
    source_id: 3,
    chunk_id: 103,
    document_id: 3,
    filename: 'SickLeave.pdf',
    chunk_text:
      'Employees receive 10 sick leave days.'
  }
];

console.log('===== ANSWER VALIDATOR TEST =====');

test('Extract single citation', () => {
  assert.deepEqual(
    extractCitationIDs('Employees receive 20 days. [1]'),
    [1]
  );
});

test('Extract multiple citations', () => {
  assert.deepEqual(
    extractCitationIDs('Paid leave [1]. Sick leave [3].'),
    [1, 3]
  );
});

test('Remove duplicate citation IDs', () => {
  assert.deepEqual(
    extractCitationIDs('First fact [1]. Second fact [1].'),
    [1]
  );
});

test('Preserve citation occurrence order', () => {
  assert.deepEqual(
    extractCitationIDs('First [3]. Second [1].'),
    [3, 1]
  );
});

test('Handle answer without citations', () => {
  assert.deepEqual(
    extractCitationIDs('No citations here.'),
    []
  );
});

test('Reject invalid extraction input', () => {
  assert.throws(
    () => extractCitationIDs(null),
    /Answer must be a string/
  );
});

test('Accept valid single-source answer', () => {
  const result = validateAnswer(
    'Employees receive 20 paid leave days. [1]',
    sources
  );

  assert.equal(result.valid, true);
  assert.equal(result.status, 'answered');

  assert.deepEqual(
    result.citationIDs,
    [1]
  );
});

test('Accept valid multiple-source answer', () => {
  const result = validateAnswer(
    'Paid leave is 20 days. [1] Sick leave is 10 days. [3]',
    sources
  );

  assert.equal(result.valid, true);

  assert.deepEqual(
    result.citationIDs,
    [1, 3]
  );
});

test('Return cited sources only', () => {
  const result = validateAnswer(
    'Employees receive 20 paid leave days. [1]',
    sources
  );

  assert.deepEqual(
    result.citedSources,
    [sources[0]]
  );
});

test('Preserve original source IDs', () => {
  const result = validateAnswer(
    'Employees receive 10 sick leave days. [3]',
    sources
  );

  assert.equal(
    result.citedSources[0].source_id,
    3
  );
});

test('Preserve source metadata', () => {
  const result = validateAnswer(
    'The office opens at 9 AM. [2]',
    sources
  );

  assert.deepEqual(
    result.citedSources[0],
    sources[1]
  );
});

test('Reject missing citations', () => {
  const result = validateAnswer(
    'Employees receive 20 days.',
    sources
  );

  assert.equal(result.valid, false);

  assert.equal(
    result.reason,
    'MISSING_CITATIONS'
  );
});

test('Reject nonexistent citation', () => {
  const result = validateAnswer(
    'Employees receive 20 days. [7]',
    sources
  );

  assert.equal(result.valid, false);

  assert.equal(
    result.reason,
    'INVALID_CITATIONS'
  );

  assert.deepEqual(
    result.invalidCitationIDs,
    [7]
  );
});

test('Reject mixture of valid and invalid citations', () => {
  const result = validateAnswer(
    'Paid leave [1]. Other information [9].',
    sources
  );

  assert.equal(result.valid, false);

  assert.deepEqual(
    result.invalidCitationIDs,
    [9]
  );

  assert.deepEqual(result.citedSources, []);
});

test('Reject zero citation ID', () => {
  const result = validateAnswer(
    'Some information. [0]',
    sources
  );

  assert.equal(result.valid, false);

  assert.equal(
    result.reason,
    'INVALID_CITATIONS'
  );
});

test('Reject excessively large citation ID', () => {
  const result = validateAnswer(
    'Some information. [999999999999999999999]',
    sources
  );

  assert.equal(result.valid, false);

  assert.equal(
    result.reason,
    'INVALID_CITATIONS'
  );
});

test('Accept exact insufficient information response', () => {
  const result = validateAnswer(
    INSUFFICIENT_INFORMATION,
    sources
  );

  assert.equal(result.valid, true);

  assert.equal(
    result.status,
    'insufficient_information'
  );

  assert.deepEqual(result.citedSources, []);
});

test('Accept whitespace around insufficient response', () => {
  const result = validateAnswer(
    `  ${INSUFFICIENT_INFORMATION}\n`,
    sources
  );

  assert.equal(result.valid, true);

  assert.equal(
    result.status,
    'insufficient_information'
  );
});

test('Reject malformed insufficient response', () => {
  const result = validateAnswer(
    `${INSUFFICIENT_INFORMATION}. But employees receive 20 days. [1]`,
    sources
  );

  assert.equal(result.valid, false);

  assert.equal(
    result.reason,
    'MALFORMED_UNANSWERABLE_RESPONSE'
  );
});

test('Reject empty or invalid answer', () => {
  for (const answer of [
    '', '   ', null, undefined, 123, {}
  ]) {
    const result = validateAnswer(
      answer,
      sources
    );

    assert.equal(result.valid, false);

    assert.equal(
      result.reason,
      'EMPTY_ANSWER'
    );
  }
});

test('Reject answer when no sources exist', () => {
  const result = validateAnswer(
    'Employees receive 20 days. [1]',
    []
  );

  assert.equal(result.valid, false);

  assert.equal(
    result.reason,
    'NO_AVAILABLE_SOURCES'
  );
});

test('Allow insufficient information without sources', () => {
  const result = validateAnswer(
    INSUFFICIENT_INFORMATION,
    []
  );

  assert.equal(result.valid, true);

  assert.equal(
    result.status,
    'insufficient_information'
  );
});

test('Reject invalid source array', () => {
  assert.throws(
    () => validateAnswer('Answer [1]', null),
    /Sources must be an array/
  );
});

test('Reject invalid source IDs', () => {
  assert.throws(
    () => validateAnswer('Answer [1]', [
      { source_id: 0 }
    ]),
    /Invalid source ID/
  );
});

test('Reject duplicate source IDs', () => {
  assert.throws(
    () => validateAnswer('Answer [1]', [
      { source_id: 1 },
      { source_id: 1 }
    ]),
    /Duplicate source ID/
  );
});

test('Do not modify original sources', () => {
  const original = JSON.parse(
    JSON.stringify(sources)
  );

  validateAnswer(
    'Employees receive 20 days. [1]',
    sources
  );

  assert.deepEqual(sources, original);
});

test('Support non-sequential available source IDs', () => {
  const result = validateAnswer(
    'Sick leave is 10 days. [3]',
    [sources[0], sources[2]]
  );

  assert.equal(result.valid, true);

  assert.deepEqual(
    result.citedSources,
    [sources[2]]
  );
});

test('Document structural validation limitation', () => {
  const result = validateAnswer(
    'Employees receive 500 paid leave days. [1]',
    sources
  );

  // The citation exists, but the fact is incorrect.
  // Structural validation cannot detect this.

  assert.equal(result.valid, true);
});

test('Reject single citation only', () => {
  const result = validateAnswer('[1]', sources);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'invalid_answer');
  assert.equal(result.reason, 'CITATION_ONLY_ANSWER');
  assert.deepEqual(result.citationIDs, []);
  assert.deepEqual(result.citedSources, []);
});

test('Reject multiple citations only', () => {
  const result = validateAnswer('[1] [2]', sources);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'invalid_answer');
  assert.equal(result.reason, 'CITATION_ONLY_ANSWER');
  assert.deepEqual(result.citationIDs, []);
  assert.deepEqual(result.citedSources, []);
});

test('Reject citations with punctuation', () => {
  const result = validateAnswer('[1]., [2]!', sources);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'invalid_answer');
  assert.equal(result.reason, 'CITATION_ONLY_ANSWER');
  assert.deepEqual(result.citationIDs, []);
  assert.deepEqual(result.citedSources, []);
});

test('Reject citations with whitespace', () => {
  const result = validateAnswer('  [1]\n [3]  ', sources);
  assert.equal(result.valid, false);
  assert.equal(result.status, 'invalid_answer');
  assert.equal(result.reason, 'CITATION_ONLY_ANSWER');
  assert.deepEqual(result.citationIDs, []);
  assert.deepEqual(result.citedSources, []);
});

test('Accept numeric answer with citation', () => {
  const result = validateAnswer('20 [1]', sources);
  assert.equal(result.valid, true);
  assert.equal(result.status, 'answered');
  assert.deepEqual(result.citationIDs, [1]);
});

console.log('\n===== SAMPLE VALIDATED ANSWER =====');

console.log(
  validateAnswer(
    'Employees receive 20 paid leave days. [1] ' +
    'They also receive 10 sick leave days. [3]',
    sources
  )
);

console.log('\n===== FINAL TEST SUMMARY =====');

console.log(`Total tests: ${passed + failed}`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);

if (failed > 0) {
  process.exitCode = 1;
}