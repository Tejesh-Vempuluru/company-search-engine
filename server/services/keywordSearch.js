const db = require('../db');

const {
    processSearchQuery
} = require('../utils/processSearchQuery');

const DEFAULT_RESULT_LIMIT = 10;
const MAX_RESULT_LIMIT = 50;

const searchStatement = db.prepare(`
    SELECT
        c.id AS chunk_id,
        c.chunk_text,
        d.id AS document_id,
        d.filename,
        c.chunk_index,
        c.estimated_tokens,
        c.start_offset,
        c.end_offset,
        bm25(chunks_fts) AS bm25_score
    FROM chunks_fts
    JOIN chunks c
        ON chunks_fts.rowid = c.id
    JOIN documents d
        ON c.document_id = d.id
    WHERE chunks_fts MATCH ?
    ORDER BY bm25_score ASC, c.id ASC
    LIMIT ?
`);

function keywordSearch(
    query,
    limit = DEFAULT_RESULT_LIMIT
) {
    // Process and validate the user query
    const processed = processSearchQuery(query);

    if (!processed.valid) {
        return {
            success: false,
            error: processed.error
        };
    }

    // Validate result limit
    if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > MAX_RESULT_LIMIT
    ) {
        return {
            success: false,
            error: `Result limit must be between 1 and ${MAX_RESULT_LIMIT}.`
        };
    }

    // Execute ranked FTS5 search
    const rows = searchStatement.all(
        processed.ftsQuery,
        limit
    );

    // Convert negative BM25 scores into
    // higher-is-better relevance scores
   const results = rows.map((row, index) => ({
    ...row,
    score: -row.bm25_score,
    rank: index + 1,
    search_type: 'keyword',
    matched_query_terms: processed.terms
}));

    return {
        success: true,
        terms: processed.terms,
        ftsQuery: processed.ftsQuery,
        results
    };
}

module.exports = {
    keywordSearch,
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT
};