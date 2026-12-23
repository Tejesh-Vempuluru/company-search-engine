
const {
    keywordSearch
} = require('./keywordSearch');

const {
    semanticSearch
} = require('./semanticSearch');

const {
    reciprocalRankFusion,
    DEFAULT_RRF_K
} = require('../utils/reciprocalRankFusion');

const {
    processSearchQuery
} = require('../utils/processSearchQuery');

const DEFAULT_RESULT_LIMIT = 10;
const MAX_RESULT_LIMIT = 50;
const DEFAULT_CANDIDATE_LIMIT = 20;

async function hybridSearch(
    query,
    limit = DEFAULT_RESULT_LIMIT
) {
    // 1. Validate the search query.
    const processed = processSearchQuery(query);

    if (!processed.valid) {
        return {
            success: false,
            error: processed.error
        };
    }

    // 2. Validate the final result limit.
    if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > MAX_RESULT_LIMIT
    ) {
        return {
            success: false,
            error:
                `Result limit must be between 1 and ${MAX_RESULT_LIMIT}.`
        };
    }

    // 3. Determine how many candidates to retrieve.
    const candidateLimit = Math.min(
        MAX_RESULT_LIMIT,
        Math.max(DEFAULT_CANDIDATE_LIMIT, limit)
    );

    // 4. Retrieve keyword search candidates.
    const keywordResponse = keywordSearch(
        query,
        candidateLimit
    );

    if (!keywordResponse.success) {
        return {
            success: false,
            error: keywordResponse.error
        };
    }

    // 5. Retrieve semantic search candidates.
    const semanticResponse = await semanticSearch(
        query,
        candidateLimit
    );

    if (!semanticResponse.success) {
        return {
            success: false,
            error: semanticResponse.error
        };
    }

    // 6. Combine both ranked result lists.
    const fusedResults = reciprocalRankFusion(
        keywordResponse.results,
        semanticResponse.results,
        DEFAULT_RRF_K
    );

    // 7. Select the final top results.
    const results = fusedResults.slice(0, limit);

    // 8. Return results and retrieval statistics.
    return {
        success: true,

        results,

        stats: {
            keyword_candidates:
                keywordResponse.results.length,

            semantic_candidates:
                semanticResponse.results.length,

            unique_candidates:
                fusedResults.length,

            overlapping_candidates:
                fusedResults.filter(
                    result => result.matched_by === 'both'
                ).length,

            returned_results:
                results.length,

            candidate_limit:
                candidateLimit,

            rrf_k:
                DEFAULT_RRF_K
        }
    };
}

module.exports = {
    hybridSearch,
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT,
    DEFAULT_CANDIDATE_LIMIT
};
