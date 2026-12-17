function preprocessText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return '';
  }

  // Step 1: Normalize special characters.
  let cleaned = text
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n\n')
    .replace(/\u00A0/g, ' ')
    .replace(/\uFEFF/g, '')
    .replace(/\u0000/g, '');

  // Step 2: Remove PDF page markers together
  // with their adjacent page fractions.
  cleaned = cleaned.replace(
    /^[ \t]*--[ \t]*\d+[ \t]+of[ \t]+\d+[ \t]*--[ \t]*\n(?:[ \t]*\n)*[ \t]*\d+[ \t]*\/[ \t]*\d+[ \t]*$/gim,
    ''
  );

  // Step 3: Remove known promotional footer blocks.
  cleaned = cleaned.replace(
    /^[ \t]*Take your curiosity further[ \t]*\n[ \t]*Scan to get the ChatGPT app[ \t]*$/gim,
    ''
  );

  // Step 4: Filter individual unwanted lines.
  const lines = cleaned.split('\n');

  const cleanedLines = lines.filter(line => {
    const trimmed = line.trim();

    // Remove ChatGPT conversation URLs,
    // including URLs followed by page numbers.
    if (
      /^https?:\/\/chatgpt\.com\/(?:c|share)\/[a-zA-Z0-9_-]+\/?(?:[ \t]+\d+\s*\/\s*\d+)?$/i
        .test(trimmed)
    ) {
      return false;
    }

    // Remove page numbers such as "Page 18 of 98".
    if (
      /^page\s+\d+\s*(?:of|\/)\s*\d+$/i
        .test(trimmed)
    ) {
      return false;
    }

    // Remove remaining standalone PDF page markers.
    if (
      /^--\s*\d+\s+of\s+\d+\s*--$/i
        .test(trimmed)
    ) {
      return false;
    }

    return true;
  }).map(line => line.trimEnd());

  // Step 5: Reconstruct the document.
  cleaned = cleanedLines.join('\n');

  // Step 6: Normalize excessive blank lines.
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  return cleaned.trim();
}

module.exports = { preprocessText };