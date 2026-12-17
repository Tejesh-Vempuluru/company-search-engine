const DEFAULT_CHUNK_SIZE = 180;
const DEFAULT_CHUNK_OVERLAP = 30;

// Approximate token count.
// This is not the model's actual tokenizer.
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

function findBoundary(text, start, end) {
  if (end >= text.length) {
    return text.length;
  }

  const segment = text.slice(start, end);

  // Avoid producing unnecessarily small chunks.
  const minBoundary = Math.floor(segment.length * 0.5);

  // Priority 1: Paragraph boundary
  const paragraphIndex = segment.lastIndexOf('\n\n');

  if (paragraphIndex >= minBoundary) {
    return start + paragraphIndex + 2;
  }

  // Priority 2: Line boundary
  const lineIndex = segment.lastIndexOf('\n');

  if (lineIndex >= minBoundary) {
    return start + lineIndex + 1;
  }

  // Priority 3: Sentence boundary
  const sentenceMatches = [
    ...segment.matchAll(/[.!?](?=\s)/g)
  ];

  const lastSentence = sentenceMatches.at(-1);

  if (
    lastSentence &&
    lastSentence.index >= minBoundary
  ) {
    return start + lastSentence.index + 1;
  }

  // Priority 4: Word boundary
  const wordIndex = segment.lastIndexOf(' ');

  if (wordIndex >= minBoundary) {
    return start + wordIndex + 1;
  }

  // Priority 5: Character boundary
  return end;
}

function improvedChunkText(text, options = {}) {
  if (typeof text !== 'string' || !text.trim()) {
    return [];
  }

  const {
    chunkSize = DEFAULT_CHUNK_SIZE,
    chunkOverlap = DEFAULT_CHUNK_OVERLAP
  } = options;

  if (
    !Number.isSafeInteger(chunkSize) ||
    !Number.isSafeInteger(chunkOverlap) ||
    chunkSize <= 0 ||
    chunkOverlap < 0 ||
    chunkOverlap >= chunkSize / 2
  ) {
    throw new Error('Invalid chunking configuration');
  }

  const maxChars = chunkSize * 4;
  const overlapChars = chunkOverlap * 4;

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const proposedEnd = Math.min(
      start + maxChars,
      text.length
    );

    const end = findBoundary(
      text,
      start,
      proposedEnd
    );

    const chunkText = text
      .slice(start, end)
      .trimEnd();

    if (chunkText.trim()) {
      chunks.push({
        chunkIndex: chunks.length,
        text: chunkText,
        estimatedTokens: estimateTokens(chunkText),
        startOffset: start,
        endOffset: start + chunkText.length
      });
    }

    if (end >= text.length) {
      break;
    }

    if (overlapChars === 0) {
      start = end;
      continue;
    }

    let nextStart = Math.max(
      start + 1,
      end - overlapChars
    );

    // Avoid starting in the middle of a word.
    while (
      nextStart < end &&
      !/\s/.test(text[nextStart - 1])
    ) {
      nextStart++;
    }

    // Skip leading whitespace in the overlap.
    while (
      nextStart < end &&
      /\s/.test(text[nextStart])
    ) {
      nextStart++;
    }

    start = nextStart;
  }

  return chunks;
}

module.exports = {
  improvedChunkText,
  estimateTokens
};