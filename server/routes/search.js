
const express = require('express');
const { hybridSearch } = require('../services/hybridSearch');
const { rerankedSearch } = require('../services/rerankedSearch');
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

// Hybrid search using BM25 + Semantic Search + RRF.
router.post('/search/hybrid', async (req, res) => {
    try {
        const { query, limit } = req.body || {};

        const response = await hybridSearch(
            query,
            limit
        );

        if (!response.success) {
            return res.status(400).json({
                error: response.error
            });
        }

        console.log(
            'Hybrid search statistics:',
            response.stats
        );

        return res.json(response.results);

    } catch (error) {
        console.error(
            'Hybrid search error:',
            error.message
        );

        return res.status(500).json({
            error: 'Hybrid search failed.'
        });
    }
});


router.post('/search/reranked', async (req, res) => {
  try {
    const { query, limit } = req.body || {};

    const response = await rerankedSearch(
      query,
      limit
    );

    if (!response.success) {
      return res.status(400).json({
        error: response.error
      });
    }

    console.log(
      'Reranked search statistics:',
      response.stats
    );

    return res.json(response.results);

  } catch (error) {
    console.error(
      'Reranked search error:',
      error.message
    );

    return res.status(500).json({
      error: 'Reranked search failed.'
    });
  }
});

module.exports = router;


