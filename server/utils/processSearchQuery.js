const MAX_QUERY_LENGTH = 500;
const MAX_QUERY_TERMS = 30;

const STOP_WORDS = new Set([
    'a',
    'an',
    'the',
    'is',
    'are',
    'was',
    'were',
    'be',
    'been',
    'being',
    'what',
    'which',
    'who',
    'when',
    'where',
    'why',
    'how',
    'do',
    'does',
    'did',
    'of',
    'to',
    'in',
    'on',
    'at',
    'for',
    'from',
    'with',
    'and',
    'or',
    'but',
    'by',
    'as',
    'it',
    'this',
    'that',
    'these',
    'those',
    'me',
    'please',
    'explain',
    'tell',
    'about'
]);

function processSearchQuery(query) {
    // Validate input type
    if (typeof query !== 'string') {
        return {
            valid: false,
            error: 'Query must be a string.'
        };
    }

    const trimmedQuery = query.trim();

    // Reject empty queries
    if (!trimmedQuery) {
        return {
            valid: false,
            error: 'Query is required.'
        };
    }

    // Limit excessively long queries
    if (trimmedQuery.length > MAX_QUERY_LENGTH) {
        return {
            valid: false,
            error: `Query must not exceed ${MAX_QUERY_LENGTH} characters.`
        };
    }

    // Normalize case
    const normalizedQuery = trimmedQuery.toLowerCase();

    // Extract Unicode letters and numbers
    const tokens =
        normalizedQuery.match(/[\p{L}\p{N}]+/gu) || [];

    // Reject punctuation-only queries
    if (tokens.length === 0) {
        return {
            valid: false,
            error: 'Query must contain searchable terms.'
        };
    }

    // Remove duplicate tokens
    const uniqueTokens = [...new Set(tokens)];

    // Remove common stop words
    const meaningfulTokens = uniqueTokens.filter(
        token => !STOP_WORDS.has(token)
    );

    // Fall back to original tokens if all are stop words
    const selectedTokens =
        meaningfulTokens.length > 0
            ? meaningfulTokens
            : uniqueTokens;

    // Limit the number of search terms
    const terms = selectedTokens.slice(
        0,
        MAX_QUERY_TERMS
    );

    // Construct a controlled FTS5 query
    const ftsQuery = terms
        .map(term => `"${term}"`)
        .join(' OR ');

    return {
        valid: true,
        originalQuery: trimmedQuery,
        normalizedQuery,
        terms,
        ftsQuery
    };
}

module.exports = {
    processSearchQuery,
    MAX_QUERY_LENGTH,
    MAX_QUERY_TERMS
};