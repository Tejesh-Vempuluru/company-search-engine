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

      console.log(
        `Processing ${req.file.originalname}`
      );

      console.log(
        `Initial chunks: ${initialChunks.length}`
      );

      console.log(
        `Validated chunks: ${chunks.length}`
      );

      // Step 5: Generate embeddings before
      // starting the database transaction.
      const indexedChunks = [];

      for (const chunk of chunks) {
        const vector = await embed(chunk.text);

        if (
          vector.length !== 384 ||
          !vector.every(Number.isFinite)
        ) {
          throw new Error(
            'Invalid embedding generated'
          );
        }

        indexedChunks.push({
          ...chunk,
          embedding: JSON.stringify(vector)
        });
      }

      // Step 6: Prepare database statements.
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

      // Step 7: Save document and chunks
      // together in a single transaction.
      const saveDocument = db.transaction(() => {
        const result = insertDocument.run(
          req.file.originalname,
          rawText,
          processedText,
          2
        );

        const documentId = result.lastInsertRowid;

        for (const chunk of indexedChunks) {
          insertChunk.run(
            documentId,
            chunk.text,
            chunk.embedding,
            chunk.chunkIndex,
            chunk.estimatedTokens,
            chunk.startOffset,
            chunk.endOffset
          );
        }

        return documentId;
      });

      const documentId = saveDocument();

      console.log(
        `Successfully indexed ${chunks.length} chunks`
      );

      // Step 8: Return response to frontend.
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