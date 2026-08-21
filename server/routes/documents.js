const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/documents', (req, res) => {
  try {
    const docs = db.prepare('SELECT id, filename, uploaded_at FROM documents ORDER BY id DESC').all();
    return res.json(docs);
  } catch (error) {
    console.error('Fetch error:', error);
    return res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

module.exports = router;