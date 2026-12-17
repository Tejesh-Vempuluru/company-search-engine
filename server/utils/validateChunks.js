const {
  countTokens,
  MAX_INPUT_TOKENS
} = require('../embedder');

const {
  estimateTokens
} = require('./improvedChunkText');

async function validateChunks(chunks) {
  const validatedChunks = [];

  async function validateChunk(chunk) {
    const actualTokens = await countTokens(chunk.text);

    // The chunk fits within the token budget.
    if (actualTokens <= MAX_INPUT_TOKENS) {
      validatedChunks.push(chunk);
      return;
    }

    // Split oversized chunks near the middle.
    const text = chunk.text;

    if (text.length <= 1) {
      throw new Error(
        'Unable to split oversized chunk'
      );
    }

    const middle = Math.floor(text.length / 2);

    let splitIndex = text.lastIndexOf(' ', middle);

    // Fall back to a character boundary.
    if (splitIndex < middle / 2) {
      splitIndex = middle;
    }

    // Avoid splitting a Unicode surrogate pair.
    const code = text.charCodeAt(splitIndex);

    if (code >= 0xDC00 && code <= 0xDFFF) {
      splitIndex++;
    }

    if (splitIndex <= 0 || splitIndex >= text.length) {
      throw new Error('Invalid chunk split boundary');
    }

    const firstText = text.slice(0, splitIndex);
    const secondText = text.slice(splitIndex);

    const firstChunk = {
      text: firstText,
      estimatedTokens: estimateTokens(firstText),
      startOffset: chunk.startOffset,
      endOffset: chunk.startOffset + splitIndex
    };

    const secondChunk = {
      text: secondText,
      estimatedTokens: estimateTokens(secondText),
      startOffset: chunk.startOffset + splitIndex,
      endOffset: chunk.endOffset
    };

    // Recursively validate both smaller chunks.
    await validateChunk(firstChunk);
    await validateChunk(secondChunk);
  }

  for (const chunk of chunks) {
    await validateChunk(chunk);
  }

  // Reassign indexes after splitting.
  return validatedChunks.map((chunk, index) => ({
    ...chunk,
    chunkIndex: index
  }));
}

module.exports = { validateChunks };