const {
  INSUFFICIENT_INFORMATION
} = require('./promptBuilder');

function extractCitationIDs(answer) {
  if (typeof answer !== 'string') {
    throw new Error('Answer must be a string.');
  }

  const citationIDs = [
    ...answer.matchAll(/\[(\d+)\]/g)
  ].map(match => Number(match[1]));

  return [...new Set(citationIDs)];
}

function validateAnswer(answer, sources) {
  if (!Array.isArray(sources)) {
    throw new Error('Sources must be an array.');
  }

  const validSourceIDs = new Set();

  for (const source of sources) {
    if (
      !source ||
      !Number.isSafeInteger(source.source_id) ||
      source.source_id <= 0
    ) {
      throw new Error('Invalid source ID.');
    }

    if (validSourceIDs.has(source.source_id)) {
      throw new Error('Duplicate source ID.');
    }

    validSourceIDs.add(source.source_id);
  }

  if (
    typeof answer !== 'string' ||
    !answer.trim()
  ) {
    return {
      valid: false,
      status: 'invalid_answer',
      reason: 'EMPTY_ANSWER',
      citationIDs: [],
      citedSources: []
    };
  }

  const cleanedAnswer = answer.trim();

  // Handle the expected unanswerable response.

  if (cleanedAnswer === INSUFFICIENT_INFORMATION) {
    return {
      valid: true,
      status: 'insufficient_information',
      reason: 'LLM_INSUFFICIENT_INFORMATION',
      citationIDs: [],
      citedSources: []
    };
  }

  // Reject responses mixing the sentinel with other text.

  if (
    cleanedAnswer.toUpperCase().includes(
      INSUFFICIENT_INFORMATION
    )
  ) {
    return {
      valid: false,
      status: 'invalid_answer',
      reason: 'MALFORMED_UNANSWERABLE_RESPONSE',
      citationIDs: [],
      citedSources: []
    };
  }

  // Extract unique citation IDs.

  const citationIDs =
    extractCitationIDs(cleanedAnswer);

  // Reject responses containing only citations and punctuation.
  const answerContent = cleanedAnswer
    .replace(/\[\d+\]/g, '')
    .trim();

  if (
    citationIDs.length > 0 &&
    !/[\p{L}\p{N}]/u.test(answerContent)
  ) {
    return {
      valid: false,
      status: 'invalid_answer',
      reason: 'CITATION_ONLY_ANSWER',
      citationIDs: [],
      citedSources: []
    };
  }

  // Reject answers without available sources.

  if (sources.length === 0) {
    return {
      valid: false,
      status: 'invalid_answer',
      reason: 'NO_AVAILABLE_SOURCES',
      citationIDs,
      citedSources: []
    };
  }

  // Reject answers without citations.

  if (citationIDs.length === 0) {
    return {
      valid: false,
      status: 'invalid_answer',
      reason: 'MISSING_CITATIONS',
      citationIDs: [],
      citedSources: []
    };
  }

  // Reject invented or invalid citation IDs.

  const invalidCitationIDs = citationIDs.filter(
    id =>
      !Number.isSafeInteger(id) ||
      !validSourceIDs.has(id)
  );

  if (invalidCitationIDs.length > 0) {
    return {
      valid: false,
      status: 'invalid_answer',
      reason: 'INVALID_CITATIONS',
      citationIDs,
      invalidCitationIDs,
      citedSources: []
    };
  }

  // Return only sources actually cited.

  const citedIDSet = new Set(citationIDs);

  const citedSources = sources.filter(
    source => citedIDSet.has(source.source_id)
  );

  return {
    valid: true,
    status: 'answered',
    reason: null,
    citationIDs,
    citedSources
  };
}

module.exports = {
  extractCitationIDs,
  validateAnswer
};