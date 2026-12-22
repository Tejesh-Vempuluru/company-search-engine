
const express = require('express');
const multer = require('multer');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');
const db = require('../db');

const {
    preprocessText
} = require('../utils/preprocessText');

const {
    improvedChunkText
} = require('../utils/improvedChunkText');

const {
    validateChunks
} = require('../utils/validateChunks');

const { embed } = require('../embedder');

const {
    isValidVector,
    ensureVectorStore,
    upsertChunkVectors,
    deleteChunkVectors
} = require('../services/vectorStore');

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage()
});

// Extract text from supported file formats.
async function extractText(file) {
    const ext = file.originalname
        .split('.')
        .pop()
        .toLowerCase();

    // PDF extraction
    if (ext === 'pdf') {
        const parser = new PDFParse({
            data: file.buffer
        });

        try {
            const result = await parser.getText();
            return result.text;
        } finally {
            await parser.destroy();
        }
    }

    // DOCX extraction
    if (ext === 'docx') {
        const result = await mammoth.extractRawText({
            buffer: file.buffer
        });

        return result.value;
    }

    // TXT extraction
    if (ext === 'txt') {
        return file.buffer.toString('utf-8');
    }

    throw new Error(`Unsupported file type: .${ext}`);
}

// Upload and index a document.
router.post(
    '/upload',
    upload.single('file'),
    async (req, res) => {
        try {
            // Validate uploaded file.
            if (!req.file) {
                return res.status(400).json({
                    error: 'No file uploaded.'
                });
            }

            const extension = req.file.originalname
                .split('.')
                .pop()
                .toLowerCase();

            if (!['pdf', 'docx', 'txt'].includes(extension)) {
                return res.status(400).json({
                    error: 'Unsupported file type.'
                });
            }

            // Step 1: Extract original text.
            const rawText = await extractText(req.file);

            if (!rawText || !rawText.trim()) {
                return res.status(400).json({
                    error: 'Could not extract any text from this file.'
                });
            }

            // Step 2: Preprocess extracted text.
            const processedText = preprocessText(rawText);

            if (!processedText) {
                return res.status(400).json({
                    error: 'No usable text found after preprocessing.'
                });
            }

            // Step 3: Generate improved chunks.
            const initialChunks = improvedChunkText(
                processedText
            );

            // Step 4: Validate actual token counts.
            const chunks = await validateChunks(
                initialChunks
            );

            if (chunks.length === 0) {
                return res.status(400).json({
                    error: 'No valid chunks generated.'
                });
            }

            // Verify Qdrant availability before
            // generating and saving embeddings.
            try {
                await ensureVectorStore();
            } catch (error) {
                console.error(
                    'Qdrant availability error:',
                    error.message
                );

                return res.status(503).json({
                    error: 'Vector database is unavailable. Start Qdrant and try again.'
                });
            }

            console.log(
                `Processing ${req.file.originalname}`
            );

            console.log(
                `Initial chunks: ${initialChunks.length}`
            );

            console.log(
                `Validated chunks: ${chunks.length}`
            );

            // Step 5: Generate embeddings.
            const indexedChunks = [];

            for (const chunk of chunks) {
                const vector = await embed(chunk.text);

                if (!isValidVector(vector)) {
                    throw new Error(
                        'Invalid embedding generated.'
                    );
                }

                indexedChunks.push({
                    ...chunk,
                    vector,
                    embedding: JSON.stringify(vector)
                });
            }

            // Step 6: Prepare SQLite statements.
            const insertDocument = db.prepare(`
                INSERT INTO documents (
                    filename,
                    full_text,
                    processed_text,
                    pipeline_version
                )
                VALUES (?, ?, ?, ?)
            `);

            const insertChunk = db.prepare(`
                INSERT INTO chunks (
                    document_id,
                    chunk_text,
                    embedding,
                    chunk_index,
                    estimated_tokens,
                    start_offset,
                    end_offset
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `);

            // Step 7: Save document and chunks in SQLite.
            const saveDocument = db.transaction(() => {
                const result = insertDocument.run(
                    req.file.originalname,
                    rawText,
                    processedText,
                    2
                );

                const documentId = result.lastInsertRowid;

                const points = [];

                for (const chunk of indexedChunks) {
                    const chunkResult = insertChunk.run(
                        documentId,
                        chunk.text,
                        chunk.embedding,
                        chunk.chunkIndex,
                        chunk.estimatedTokens,
                        chunk.startOffset,
                        chunk.endOffset
                    );

                    points.push({
                        id: chunkResult.lastInsertRowid,
                        vector: chunk.vector,
                        payload: {
                            document_id: documentId
                        }
                    });
                }

                return {
                    documentId,
                    points
                };
            });

            const {
                documentId,
                points
            } = saveDocument();

            console.log(
                `Saved ${points.length} chunks in SQLite.`
            );

            // Step 8: Store corresponding vectors in Qdrant.
            try {
                await upsertChunkVectors(points);

                console.log(
                    `Saved ${points.length} vectors in Qdrant.`
                );

            } catch (error) {
                console.error(
                    'Qdrant indexing failed:',
                    error.message
                );

                // Remove any vectors that may have been
                // inserted before the failure.
                try {
                    await deleteChunkVectors(
                        points.map(point => point.id)
                    );
                } catch (cleanupError) {
                    console.error(
                        'Qdrant cleanup failed:',
                        cleanupError.message
                    );
                }

                // Remove the failed document from SQLite.
                // FTS5 triggers also remove its index entries.
                const rollbackDocument = db.transaction(() => {
                    db.prepare(`
                        DELETE FROM chunks
                        WHERE document_id = ?
                    `).run(documentId);

                    db.prepare(`
                        DELETE FROM documents
                        WHERE id = ?
                    `).run(documentId);
                });

                rollbackDocument();

                return res.status(503).json({
                    error: 'Vector indexing failed. Please try uploading again.'
                });
            }

            console.log(
                `Successfully indexed ${chunks.length} chunks`
            );

            // Step 9: Return successful response.
            return res.status(201).json({
                id: documentId,
                filename: req.file.originalname,
                chunkCount: chunks.length,
                pipelineVersion: 2
            });

        } catch (error) {
            console.error('Upload error:', error);

            return res.status(500).json({
                error: 'Failed to process file.'
            });
        }
    }
);

module.exports = router;
