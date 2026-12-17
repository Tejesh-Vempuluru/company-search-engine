const db = require('./db');
const { preprocessText } = require('./utils/preprocessText');
const { improvedChunkText } = require('./utils/improvedChunkText');
const { validateChunks } = require('./utils/validateChunks');
const { embed } = require('./embedder');

const PIPELINE_VERSION = 2;

async function reindexDocument(document) {
  console.log('\n' + '='.repeat(60));
  console.log(`Re-indexing: ${document.filename}`);
  console.log(`Document ID: ${document.id}`);

  const oldChunkCount = db.prepare(`
    SELECT COUNT(*) AS count
    FROM chunks
    WHERE document_id = ?
  `).get(document.id).count;

  const processedText = preprocessText(document.full_text);

  if (!processedText) {
    throw new Error('No usable text after preprocessing');
  }

  const initialChunks = improvedChunkText(processedText);
  const chunks = await validateChunks(initialChunks);

  if (chunks.length === 0) {
    throw new Error('No valid chunks generated');
  }

  console.log(`Old chunks: ${oldChunkCount}`);
  console.log(`New chunks: ${chunks.length}`);

  const indexedChunks = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const vector = await embed(chunk.text);

    if (vector.length !== 384 || !vector.every(Number.isFinite)) {
      throw new Error('Invalid embedding');
    }

    indexedChunks.push({
      ...chunk,
      embedding: JSON.stringify(vector)
    });

    if ((i + 1) % 25 === 0 || i + 1 === chunks.length) {
      console.log(`Embeddings: ${i + 1}/${chunks.length}`);
    }
  }

  const deleteOldChunks = db.prepare(`
    DELETE FROM chunks
    WHERE document_id = ?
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

  const updateDocument = db.prepare(`
    UPDATE documents
    SET processed_text = ?, pipeline_version = ?
    WHERE id = ?
  `);

  const replaceChunks = db.transaction(() => {
    deleteOldChunks.run(document.id);

    for (const chunk of indexedChunks) {
      insertChunk.run(
        document.id,
        chunk.text,
        chunk.embedding,
        chunk.chunkIndex,
        chunk.estimatedTokens,
        chunk.startOffset,
        chunk.endOffset
      );
    }

    const result = updateDocument.run(
      processedText,
      PIPELINE_VERSION,
      document.id
    );

    if (result.changes !== 1) {
      throw new Error('Document update failed');
    }
  });

  replaceChunks();

  console.log('Re-indexing successful.');

  return {
    id: document.id,
    filename: document.filename,
    old_chunks: oldChunkCount,
    new_chunks: chunks.length,
    status: 'Success'
  };
}

async function main() {
  const argument = process.argv[2];

  let documents;

  if (argument === '--all') {
    documents = db.prepare(`
      SELECT id, filename, full_text
      FROM documents
      ORDER BY id
    `).all();
  } else {
    const documentId = Number(argument);

    if (!Number.isSafeInteger(documentId) || documentId <= 0) {
      console.log('Usage: node reindexDocuments.js <document-id>');
      console.log('   or: node reindexDocuments.js --all');

      process.exitCode = 1;
      return;
    }

    documents = db.prepare(`
      SELECT id, filename, full_text
      FROM documents
      WHERE id = ?
    `).all(documentId);
  }

  if (documents.length === 0) {
    console.log('No documents found.');
    process.exitCode = 1;
    return;
  }

  console.log('\n===== DOCUMENT RE-INDEXING =====');
  console.log(`Documents to process: ${documents.length}`);

  const summary = [];

  for (const document of documents) {
    try {
      const result = await reindexDocument(document);
      summary.push(result);
    } catch (error) {
      console.error(`Failed: ${document.filename}`, error.message);

      summary.push({
        id: document.id,
        filename: document.filename,
        status: 'Failed',
        error: error.message
      });

      process.exitCode = 1;
    }
  }

  console.log('\n===== RE-INDEXING SUMMARY =====');
  console.table(summary);
}

main()
  .catch(error => {
    console.error('Re-indexing failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close();
  });