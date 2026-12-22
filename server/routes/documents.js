
const express = require('express');
const db = require('../db');

const {
    deleteChunkVectors
} = require('../services/vectorStore');

const router = express.Router();

// Get all documents.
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

// Delete a document and its associated chunks.
router.delete('/documents/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid document ID'
            });
        }

        const deleteDocument = db.transaction(
            (documentId) => {
                const document = db.prepare(`
                    SELECT id, filename
                    FROM documents
                    WHERE id = ?
                `).get(documentId);

                if (!document) {
                    return null;
                }

                // Collect chunk IDs before deletion.
                const chunkIds = db.prepare(`
                    SELECT id
                    FROM chunks
                    WHERE document_id = ?
                `).all(documentId)
                    .map(chunk => chunk.id);

                // Delete chunks from SQLite.
                const deletedChunks = db.prepare(`
                    DELETE FROM chunks
                    WHERE document_id = ?
                `).run(documentId);

                // Delete the document.
                db.prepare(`
                    DELETE FROM documents
                    WHERE id = ?
                `).run(documentId);

                return {
                    filename: document.filename,
                    deletedChunks: deletedChunks.changes,
                    chunkIds
                };
            }
        );

        const result = deleteDocument(id);

        if (!result) {
            return res.status(404).json({
                error: 'Document not found'
            });
        }

        // Delete corresponding Qdrant vectors.
        let vectorDeleted = false;
        let warning = null;

        try {
            await deleteChunkVectors(
                result.chunkIds
            );

            vectorDeleted = true;

            console.log(
                `Deleted ${result.chunkIds.length} vector IDs from Qdrant`
            );

        } catch (vectorError) {
            console.error(
                'Qdrant deletion failed:',
                vectorError.message
            );

            warning =
                'Document deleted from SQLite, but vector cleanup is incomplete.';
        }

        return res.json({
            message: 'Document deleted successfully',
            filename: result.filename,
            deletedChunks: result.deletedChunks,
            vectorDeleted,
            ...(warning ? { warning } : {})
        });

    } catch (error) {
        console.error('Delete error:', error);

        return res.status(500).json({
            error: 'Failed to delete document'
        });
    }
});

module.exports = router;
