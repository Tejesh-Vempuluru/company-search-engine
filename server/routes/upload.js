const express = require('express');
const multer = require('multer');
const {PDFParse} = require('pdf-parse');
const mammoth = require('mammoth');
const db = require('../db');
const { chunkText } = require('../utils/chunkText');
const { embed } = require('../embedder');

const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

async function extractText(file) {
  const ext = file.originalname.split('.').pop().toLowerCase();

 if (ext === 'pdf') {
    const parser = new PDFParse({ data: file.buffer });

    try {
        const result = await parser.getText();
        return result.text;
    } finally {
        await parser.destroy();
    }
}

    if (ext === 'docx') {
        const result = await mammoth.extractRawText({
            buffer: file.buffer
        });
        return result.value;
    }

  if (ext === 'txt') {
    return file.buffer.toString('utf-8');
  }

  throw new Error(`Unsupported file type: .${ext}`);
}

router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded. Field name must be "file".' });
    }

    const text = await extractText(req.file);

    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Could not extract any text from this file.' });
    }

    const insertDoc = db.prepare(
      'INSERT INTO documents (filename, full_text) VALUES (?, ?)'
    );
    const docResult = insertDoc.run(req.file.originalname, text);
    const documentId = docResult.lastInsertRowid;

    const chunks = chunkText(text, 500);

    // Generate an embedding for every chunk BEFORE inserting, since embed()
    // is async and better-sqlite3 transactions must run synchronously.
    const embeddings = [];
    for (const chunk of chunks) {
      const vector = await embed(chunk);
      embeddings.push(vector);
    }

    const insertChunk = db.prepare(
      'INSERT INTO chunks (document_id, chunk_text, embedding) VALUES (?, ?, ?)'
    );
    const insertManyChunks = db.transaction((chunkList) => {
      chunkList.forEach((chunk, i) => {
        insertChunk.run(documentId, chunk, JSON.stringify(embeddings[i]));
      });
    });
    insertManyChunks(chunks);

    res.status(201).json({
      id: documentId,
      filename: req.file.originalname,
      chunkCount: chunks.length,
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to process file.', details: err.message });
  }
});

module.exports = router;