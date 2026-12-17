const assert = require('node:assert/strict');

const {
  improvedChunkText,
  estimateTokens
} = require('./utils/improvedChunkText');

const {
  preprocessText
} = require('./utils/preprocessText');

const sampleText = `
What is an Array?

An array is a collection of elements stored in
contiguous memory locations. Elements can be
accessed using their index.

Example:
int arr[5] = {10, 20, 30, 40, 50};

for (int i = 0; i < 5; i++) {
    cout << arr[i];
}

Advantages of Arrays:

Arrays provide constant-time access to elements.
They are simple to use and memory efficient.

What is a Linked List?

A linked list is a linear data structure consisting
of nodes. Each node contains data and a pointer
to the next node.

Advantages of Linked Lists:

Linked lists support dynamic memory allocation.
Insertion and deletion can be efficient when
the required node is already known.

Page 18 of 98
https://chatgpt.com/c/example123

What is a Stack?

A stack is a linear data structure that follows
the Last In First Out principle.
`;

const cleanedText = preprocessText(sampleText);

const chunks = improvedChunkText(cleanedText, {
  chunkSize: 60,
  chunkOverlap: 10
});

console.log('========== CLEANED TEXT ==========\n');
console.log(cleanedText);

console.log('\n========== GENERATED CHUNKS ==========\n');

chunks.forEach((chunk) => {
  console.log(`Chunk ${chunk.chunkIndex + 1}`);
  console.log(
    `Estimated tokens: ${chunk.estimatedTokens}`
  );
  console.log(
    `Offsets: ${chunk.startOffset}-${chunk.endOffset}`
  );
  console.log(chunk.text);
  console.log('-----------------------------------');
});

// Test 1: Empty input
assert.deepEqual(improvedChunkText(''), []);
assert.deepEqual(improvedChunkText(null), []);

// Test 2: Small document
assert.equal(
  improvedChunkText('Hello world').length,
  1
);

// Test 3: Multiple chunks
assert.ok(chunks.length > 1);

// Test 4: Estimated token budget
chunks.forEach((chunk) => {
  assert.ok(chunk.estimatedTokens <= 60);
});

// Test 5: Sequential chunk indexes
chunks.forEach((chunk, index) => {
  assert.equal(chunk.chunkIndex, index);
});

// Test 6: Valid source offsets
chunks.forEach((chunk) => {
  assert.equal(
    cleanedText.slice(
      chunk.startOffset,
      chunk.endOffset
    ),
    chunk.text
  );
});

// Test 7: Noise removal
assert.ok(
  chunks.every(
    chunk => !chunk.text.includes('Page 18 of 98')
  )
);

// Test 8: Overlap exists
assert.ok(
  chunks.some((chunk, index) => {
    if (index === 0) return false;

    return (
      chunk.startOffset <
      chunks[index - 1].endOffset
    );
  })
);

// Test 9: Long text without spaces
const longText = 'a'.repeat(5000);
const longChunks = improvedChunkText(longText);

assert.ok(longChunks.length > 1);

assert.ok(
  longChunks.every(
    chunk => chunk.estimatedTokens <= 180
  )
);

// Test 10: Invalid configuration
assert.throws(() => {
  improvedChunkText('Sample text', {
    chunkSize: 100,
    chunkOverlap: 100
  });
});

// Test 11: Token estimation
assert.equal(estimateTokens('12345678'), 2);

// Test 12: Code indentation preservation
const code = 'Example:\n    cout << arr[i];';

assert.equal(
  improvedChunkText(code)[0].text,
  code
);

// Test 13: No missing non-whitespace content
const covered = new Set();

chunks.forEach((chunk) => {
  for (
    let i = chunk.startOffset;
    i < chunk.endOffset;
    i++
  ) {
    covered.add(i);
  }
});

for (let i = 0; i < cleanedText.length; i++) {
  if (!/\s/.test(cleanedText[i])) {
    assert.ok(covered.has(i));
  }
}

console.log('\nTotal chunks:', chunks.length);
console.log('All chunking tests passed.');