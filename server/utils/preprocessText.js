function preprocessText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return '';
  }

  let cleaned = text
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n\n')
    .replace(/\u00A0/g, ' ')
    .replace(/\uFEFF/g, '')
    .replace(/\u0000/g, '');

  const lines = cleaned.split('\n');

  const cleanedLines = lines
    .filter((line) => {
      const trimmed = line.trim();

      // Remove standalone ChatGPT export URLs.
      if (
        /^https?:\/\/chatgpt\.com\/(?:c|share)\/[a-zA-Z0-9_-]+\/?$/i
          .test(trimmed)
      ) {
        return false;
      }

      // Remove explicit page-number footer patterns.
      if (
        /^page\s+\d+\s*(?:of|\/)\s*\d+$/i
          .test(trimmed)
      ) {
        return false;
      }

      return true;
    })
    .map((line) => line.trimEnd());

  cleaned = cleanedLines.join('\n');

  // Reduce excessive blank lines.
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  return cleaned.trim();
}

module.exports = { preprocessText };