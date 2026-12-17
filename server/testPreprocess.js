const assert = require('node:assert/strict');
const { preprocessText } = require('./utils/preprocessText');

const sampleText = [
  'What is an Array?',
  '',
  'An array stores elements in contiguous memory.',
  '',
  'Example:',
  'int arr[5] = {10, 20, 30, 40, 50};',
  '',
  'for (int i = 0; i < 5; i++) {',
  '    cout << arr[i];',
  '}',
  '',
  '',
  '',
  'Page 18 of 98',
  'https://chatgpt.com/c/example123',
  '',
  'What is a Linked List?',
  '',
  'A linked list consists of connected nodes.'
].join('\r\n');

const cleanedText = preprocessText(sampleText);

console.log('========== ORIGINAL TEXT ==========\n');
console.log(sampleText);

console.log('\n========== CLEANED TEXT ==========\n');
console.log(cleanedText);

// Automated checks
assert.equal(preprocessText(''), '');
assert.equal(preprocessText(null), '');

assert.equal(
  preprocessText('Hello\r\nWorld'),
  'Hello\nWorld'
);

assert.equal(
  preprocessText('Hello\u00A0World'),
  'Hello World'
);

assert.equal(
  preprocessText('Hello\n\n\n\nWorld'),
  'Hello\n\nWorld'
);

assert.ok(!cleanedText.includes('Page 18 of 98'));

assert.ok(
  !cleanedText.includes('https://chatgpt.com/c/example123')
);

assert.ok(cleanedText.includes('    cout << arr[i];'));

assert.ok(cleanedText.includes('What is an Array?'));
assert.ok(cleanedText.includes('What is a Linked List?'));

// Ensure useful numerical information is preserved.
assert.equal(preprocessText('404'), '404');

// Ensure regular URLs are preserved.
assert.equal(
  preprocessText('https://example.com/docs'),
  'https://example.com/docs'
);

console.log('\nAll preprocessing tests passed.');