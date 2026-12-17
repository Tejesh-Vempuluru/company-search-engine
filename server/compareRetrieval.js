const db = require('./db');
const { embed } = require('./embedder');

const {
  cosineSimilarity
} = require('./utils/cosineSimilarity');

const OLD_DOCUMENT_ID = 7;
const NEW_DOCUMENT_ID = 12;

const TOP_K = 3;
const SIMILARITY_THRESHOLD = 0.3;

const queries = [
  'What is an array?',
  'What is a dangling pointer?',
  'Difference between stack and queue',
  'What is polymorphism?',
  'What is a virtual function?'
];

// Retrieve all indexed chunks for a specific document.
function getDocumentChunks(documentId) {
  return db.prepare(`
    SELECT
      id AS chunk_id,
      chunk_text,
      embedding,
      chunk_index
    FROM chunks
    WHERE document_id = ?
      AND embedding IS NOT NULL
  `).all(documentId);
}

// Rank chunks using cosine similarity.
function searchChunks(queryEmbedding, chunks) {
  return chunks
    .map(chunk => ({
      chunkId: chunk.chunk_id,
      chunkIndex: chunk.chunk_index,
      text: chunk.chunk_text,
      score: cosineSimilarity(
        queryEmbedding,
        JSON.parse(chunk.embedding)
      )
    }))
    .filter(result =>
      result.score >= SIMILARITY_THRESHOLD
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, TOP_K);
}

// Display search results.
function displayResults(label, results) {
  console.log(`\n===== ${label} =====`);

  if (results.length === 0) {
    console.log('No matching results.');
    return;
  }

  results.forEach((result, index) => {
    console.log(`\nResult #${index + 1}`);
    console.log(`Chunk ID: ${result.chunkId}`);
    console.log(`Chunk Index: ${result.chunkIndex}`);
    console.log(
      `Similarity: ${result.score.toFixed(4)}`
    );
    console.log(
      `Characters: ${result.text.length}`
    );

    console.log('\nContent:');
    console.log(result.text);
    console.log('\n' + '-'.repeat(70));
  });
}

async function runComparison() {
  const oldDocument = db.prepare(`
    SELECT id, filename, pipeline_version
    FROM documents
    WHERE id = ?
  `).get(OLD_DOCUMENT_ID);

  const newDocument = db.prepare(`
    SELECT id, filename, pipeline_version
    FROM documents
    WHERE id = ?
  `).get(NEW_DOCUMENT_ID);

  if (!oldDocument || !newDocument) {
    throw new Error('Comparison documents not found.');
  }

  if (
    oldDocument.pipeline_version !== 1 ||
    newDocument.pipeline_version !== 2
  ) {
    throw new Error('Incorrect pipeline versions.');
  }

  if (oldDocument.filename !== newDocument.filename) {
    throw new Error('Document filenames do not match.');
  }

  if (oldDocument.filename !== 'C++ Interview Definitions.pdf') {
    throw new Error('Unexpected comparison document.');
  }

  const oldChunks = getDocumentChunks(OLD_DOCUMENT_ID);
  const newChunks = getDocumentChunks(NEW_DOCUMENT_ID);

  if (!oldChunks.length || !newChunks.length) {
    throw new Error('One of the documents has no indexed chunks.');
  }

  console.log('\n===== RETRIEVAL COMPARISON =====');

  console.log('Document:', oldDocument.filename);
  console.log('Old pipeline chunks:', oldChunks.length);
  console.log('New pipeline chunks:', newChunks.length);

  const summary = [];

  for (const query of queries) {
    console.log('\n' + '='.repeat(80));
    console.log(`QUERY: ${query}`);
    console.log('='.repeat(80));

    // Generate query embedding only once.
    const queryEmbedding = await embed(query);

    // Search both versions independently.
    const oldResults = searchChunks(
      queryEmbedding,
      oldChunks
    );

    const newResults = searchChunks(
      queryEmbedding,
      newChunks
    );

    displayResults(
      'OLD PIPELINE - VERSION 1',
      oldResults
    );

    displayResults(
      'NEW PIPELINE - VERSION 2',
      newResults
    );

    const oldTop = oldResults[0];
    const newTop = newResults[0];

    summary.push({
      query,
      old_score: oldTop
        ? oldTop.score.toFixed(4)
        : 'N/A',
      new_score: newTop
        ? newTop.score.toFixed(4)
        : 'N/A',
      old_chars: oldTop
        ? oldTop.text.length
        : 0,
      new_chars: newTop
        ? newTop.text.length
        : 0
    });
  }

  console.log('\n===== FINAL COMPARISON SUMMARY =====\n');

  console.table(summary);
}

runComparison()
  .catch(error => {
    console.error('Comparison failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close();
  });