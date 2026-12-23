
const DEFAULT_RRF_K = 60;

function reciprocalRankFusion(
    keywordResults,
    semanticResults,
    k = DEFAULT_RRF_K
) {
    // Validate inputs.
    if (
        !Array.isArray(keywordResults) ||
        !Array.isArray(semanticResults)
    ) {
        throw new TypeError(
            'Search results must be arrays.'
        );
    }

    if (!Number.isFinite(k) || k <= 0) {
        throw new Error(
            'RRF constant must be positive.'
        );
    }

    // Store one combined record per chunk.
    const fusedResults = new Map();

    function addResults(results, searchType) {
        const seen = new Set();

        results.forEach((result, index) => {
            const chunkId = result.chunk_id;

            if (
                !Number.isSafeInteger(chunkId) ||
                chunkId <= 0
            ) {
                throw new Error('Invalid chunk ID.');
            }

            // Avoid counting the same chunk twice
            // within a single search method.
            if (seen.has(chunkId)) {
                return;
            }

            seen.add(chunkId);

            const rank = index + 1;

            const contribution = 1 / (k + rank);

            if (!fusedResults.has(chunkId)) {
                fusedResults.set(chunkId, {
                    chunk_id: chunkId,
                    chunk_text: result.chunk_text,
                    document_id: result.document_id,
                    filename: result.filename,
                    chunk_index: result.chunk_index,
                    estimated_tokens:
                        result.estimated_tokens,
                    start_offset: result.start_offset,
                    end_offset: result.end_offset,

                    keyword_rank: null,
                    semantic_rank: null,

                    keyword_score: null,
                    semantic_score: null,

                    matched_query_terms: [],

                    rrf_score: 0
                });
            }

            const fused = fusedResults.get(chunkId);

            fused.rrf_score += contribution;

            if (searchType === 'keyword') {
                fused.keyword_rank = rank;
                fused.keyword_score = result.score;

                fused.matched_query_terms =
                    result.matched_query_terms || [];
            } else {
                fused.semantic_rank = rank;
                fused.semantic_score = result.score;
            }
        });
    }

    // Process both ranked lists.
    addResults(keywordResults, 'keyword');
    addResults(semanticResults, 'semantic');

    // Sort by combined RRF score.
    return Array.from(fusedResults.values())
        .sort((a, b) =>
            b.rrf_score - a.rrf_score ||
            a.chunk_id - b.chunk_id
        )
        .map((result, index) => ({
            ...result,

            score: result.rrf_score,
            rank: index + 1,
            search_type: 'hybrid',

            matched_by:
                result.keyword_rank !== null &&
                result.semantic_rank !== null
                    ? 'both'
                    : result.keyword_rank !== null
                        ? 'keyword'
                        : 'semantic'
        }));
}

module.exports = {
    reciprocalRankFusion,
    DEFAULT_RRF_K
};
