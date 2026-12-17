const assert = require('node:assert/strict');

const {
  preprocessText
} = require('./utils/preprocessText');

// Test 1: Actual PDF footer pattern.
const sample = `
What is a dangling pointer?

A dangling pointer refers to memory
whose lifetime has ended.

Take your curiosity further
Scan to get the ChatGPT app
https://chatgpt.com/c/6af3e550-f960-83ec-91fe-8ab8d3b91bd7 \t6/98

-- 6 of 98 --

7 / 98
What is a void pointer?

A void pointer is a generic pointer.
`;

const cleaned = preprocessText(sample);

assert.ok(
  !cleaned.includes('Take your curiosity further')
);

assert.ok(
  !cleaned.includes('Scan to get the ChatGPT app')
);

assert.ok(
  !cleaned.includes('chatgpt.com')
);

assert.ok(!cleaned.includes('-- 6 of 98 --'));
assert.ok(!cleaned.includes('7 / 98'));

assert.ok(
  cleaned.includes('What is a dangling pointer?')
);

assert.ok(
  cleaned.includes('What is a void pointer?')
);

console.log('PASS: PDF footer removal');

// Test 2: Preserve mathematical expressions.
const math = `
Probability calculation:
7 / 98

int result = 10 / 2;
`;

assert.equal(
  preprocessText(math),
  math.trim()
);

console.log('PASS: Mathematical content preserved');

// Test 3: Preserve legitimate URLs.
const urls = `
Official documentation:
https://cplusplus.com/reference/
https://developer.mozilla.org/
`;

assert.equal(
  preprocessText(urls),
  urls.trim()
);

console.log('PASS: Legitimate URLs preserved');

// Test 4: Preserve code indentation.
const code = `int main() {
    int x = 10;
    cout << x;
    return 0;
}`;

assert.equal(
  preprocessText(code),
  code
);

console.log('PASS: Code indentation preserved');

// Test 5: Preserve ordinary document content.
const ordinaryText = `
This document explains ChatGPT.

Take your curiosity further
by learning new programming concepts.
`;

assert.equal(
  preprocessText(ordinaryText),
  ordinaryText.trim()
);

console.log('PASS: Ordinary content preserved');

// Test 6: Empty input.
assert.equal(preprocessText(''), '');
assert.equal(preprocessText(null), '');

console.log('PASS: Empty input handling');

// Test 7: Repeated preprocessing.
assert.equal(
  preprocessText(cleaned),
  cleaned
);

console.log('PASS: Repeated preprocessing');

console.log('\n===== CLEANED PDF SAMPLE =====\n');

console.log(cleaned);

console.log(
  '\nAll PDF preprocessing tests passed.'
);