const express = require('express');
const db = require('../db');

const { embed } = require('../embedder');

const {
    cosineSimilarity
} = require('../utils/cosineSimilarity');

const {
    keywordSearch
} = require('../services/keywordSearch');

const router = express.Router();

const SIMILARITY_THRESHOLD = 0.3;
const TOP_N = 10;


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
// SEMANTIC SEARCH — EXISTING IMPLEMENTATION
// ========================================

router.post('/search/semantic', async (req, res) => {
    const { query } = req.body || {};

    if (
        typeof query !== 'string' ||
        !query.trim()
    ) {
        return res.status(400).json({
            error: 'Query is required.'
        });
    }

    try {
        const queryEmbedding = await embed(query);

        const chunks = db.prepare(`
            SELECT
                chunks.id AS chunk_id,
                chunks.chunk_text,
                chunks.embedding,
                documents.id AS document_id,
                documents.filename
            FROM chunks
            JOIN documents
                ON documents.id = chunks.document_id
            WHERE chunks.embedding IS NOT NULL
        `).all();

        const scored = chunks
            .map(chunk => ({
                chunk_id: chunk.chunk_id,
                chunk_text: chunk.chunk_text,
                document_id: chunk.document_id,
                filename: chunk.filename,
                score: cosineSimilarity(
                    queryEmbedding,
                    JSON.parse(chunk.embedding)
                )
            }))
            .filter(
                result =>
                    result.score >= SIMILARITY_THRESHOLD
            )
            .sort(
                (a, b) => b.score - a.score
            )
            .slice(0, TOP_N);

        return res.json(scored);

    } catch (error) {
        console.error('Semantic search error:', error);

        return res.status(500).json({
            error: 'Semantic search failed.'
        });
    }
});

module.exports = router;