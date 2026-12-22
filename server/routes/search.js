
const express = require('express');

const {
    keywordSearch
} = require('../services/keywordSearch');

const {
    semanticSearch
} = require('../services/semanticSearch');

const router = express.Router();


// ========================================
// KEYWORD SEARCH — FTS5 + BM25
// ========================================

router.post('/search', (req, res) => {
    const { query, limit } = req.body || {};

    try {
        const result = keywordSearch(query, limit);

        if (!result.success) {
            return res.status(400).json({
                error: result.error
            });
        }

        return res.json(result.results);

    } catch (error) {
        console.error('Keyword search error:', error);

        return res.status(500).json({
            error: 'Keyword search failed.'
        });
    }
});


// ========================================
// SEMANTIC SEARCH — QDRANT
// ========================================

router.post('/search/semantic', async (req, res) => {
    const { query, limit } = req.body || {};

    try {
        const result = await semanticSearch(
            query,
            limit
        );

        if (!result.success) {
            return res.status(400).json({
                error: result.error
            });
        }

        return res.json(result.results);

    } catch (error) {
        console.error('Semantic search error:', error);

        return res.status(500).json({
            error: 'Semantic search failed.'
        });
    }
});

module.exports = router;
