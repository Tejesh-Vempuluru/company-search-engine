const assert = require('node:assert/strict');

const {
  countTokens,
  embed,
  MAX_INPUT_TOKENS
} = require('./embedder');

const {
  improvedChunkText
} = require('./utils/improvedChunkText');

const {
  validateChunks
} = require('./utils/validateChunks');

async function runTests() {
  const sample = 'An array stores elements in contiguous memory.';

  const tokens = await countTokens(sample);

  console.log('Sample text:', sample);
  console.log('Actual tokens:', tokens);

  assert.ok(tokens > 0);

  // Generate a deliberately oversized chunk.
  const longText = (
    'int x = 10; x++; x += 5; '
  ).repeat(100);

  const chunks = improvedChunkText(longText, {
    chunkSize: 1000,
    chunkOverlap: 0
  });

  const originalTokenCount = await countTokens(
    chunks[0].text
  );

  console.log('\nOriginal chunks:', chunks.length);
  console.log(
    'First chunk actual tokens:',
    originalTokenCount
  );

  assert.ok(originalTokenCount > MAX_INPUT_TOKENS);

  const validatedChunks = await validateChunks(chunks);

  console.log(
    '\nValidated chunks:',
    validatedChunks.length
  );

  assert.ok(validatedChunks.length > chunks.length);

  for (const chunk of validatedChunks) {
    const actualTokens = await countTokens(chunk.text);

    console.log(
      `Chunk ${chunk.chunkIndex}: ${actualTokens} tokens`
    );

    assert.ok(actualTokens <= MAX_INPUT_TOKENS);

    assert.equal(
      longText.slice(
        chunk.startOffset,
        chunk.endOffset
      ),
      chunk.text
    );
  }

  // Verify that non-whitespace content is preserved.
  assert.equal(
    validatedChunks
      .map(chunk => chunk.text)
      .join('')
      .replace(/\s/g, ''),
    longText.replace(/\s/g, '')
  );

  // Verify embedding generation.
  const vector = await embed(
    validatedChunks[0].text
  );

  assert.equal(vector.length, 384);
  assert.ok(vector.every(Number.isFinite));

  console.log('\nEmbedding dimensions:', vector.length);

  console.log(
    '\nAll token validation tests passed.'
  );
}

runTests().catch(error => {
  console.error(error);
  process.exitCode = 1;
});