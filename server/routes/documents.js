
const express = require('express');
const db = require('../db');

const router = express.Router();

// Get all documents
router.get('/documents', (req, res) => {
  try {
    const docs = db.prepare(`
      SELECT id, filename, uploaded_at
      FROM documents
      ORDER BY id DESC
    `).all();

    return res.json(docs);
  } catch (error) {
    console.error('Fetch error:', error);

    return res.status(500).json({
      error: 'Failed to fetch documents'
    });
  }
});

// Delete a document and its associated chunks
router.delete('/documents/:id', (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        error: 'Invalid document ID'
      });
    }

    const deleteDocument = db.transaction((documentId) => {
      const document = db.prepare(`
        SELECT id, filename
        FROM documents
        WHERE id = ?
      `).get(documentId);

      if (!document) {
        return null;
      }

      // Delete chunks and their embeddings
      const deletedChunks = db.prepare(`
        DELETE FROM chunks
        WHERE document_id = ?
      `).run(documentId);

      // Delete the document
      db.prepare(`
        DELETE FROM documents
        WHERE id = ?
      `).run(documentId);

      return {
        filename: document.filename,
        deletedChunks: deletedChunks.changes
      };
    });

    const result = deleteDocument(id);

    if (!result) {
      return res.status(404).json({
        error: 'Document not found'
      });
    }

    return res.json({
      message: 'Document deleted successfully',
      filename: result.filename,
      deletedChunks: result.deletedChunks
    });

  } catch (error) {
    console.error('Delete error:', error);

    return res.status(500).json({
      error: 'Failed to delete document'
    });
  }
});

module.exports = router;
