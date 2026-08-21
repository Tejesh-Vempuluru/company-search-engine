const express = require('express');
const db = require('../db');
const { embed } = require('../embedder');
const { cosineSimilarity } = require('../utils/cosineSimilarity');

const router = express.Router();

const SIMILARITY_THRESHOLD = 0.3;
const TOP_N = 10;

router.post('/search', (req, res) => {
  const { query } = req.body;

  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'Query is required.' });
  }

  const words = query.trim().split(/\s+/);
  const whereClauses = words.map(() => 'LOWER(chunks.chunk_text) LIKE ?').join(' AND ');
  const params = words.map((word) => `%${word.toLowerCase()}%`);

  const sql = `
    SELECT
      chunks.id AS chunk_id,
      chunks.chunk_text,
      documents.id AS document_id,
      documents.filename
    FROM chunks
    JOIN documents ON documents.id = chunks.document_id
    WHERE ${whereClauses}
    LIMIT 50
  `;

  try {
    const results = db.prepare(sql).all(...params);
    res.json(results);
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Search failed.', details: err.message });
  }
});

router.post('/search/semantic', async (req, res) => {
  const { query } = req.body;

  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'Query is required.' });
  }

  try {
    const queryEmbedding = await embed(query);

    const chunks = db
      .prepare(`
        SELECT
          chunks.id AS chunk_id,
          chunks.chunk_text,
          chunks.embedding,
          documents.id AS document_id,
          documents.filename
        FROM chunks
        JOIN documents ON documents.id = chunks.document_id
        WHERE chunks.embedding IS NOT NULL
      `)
      .all();

    const scored = chunks
      .map((chunk) => ({
        chunk_id: chunk.chunk_id,
        chunk_text: chunk.chunk_text,
        document_id: chunk.document_id,
        filename: chunk.filename,
        score: cosineSimilarity(queryEmbedding, JSON.parse(chunk.embedding)),
      }))
      .filter((result) => result.score >= SIMILARITY_THRESHOLD)
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_N);

    res.json(scored);
  } catch (err) {
    console.error('Semantic search error:', err);
    res.status(500).json({ error: 'Semantic search failed.', details: err.message });
  }
});

module.exports = router;