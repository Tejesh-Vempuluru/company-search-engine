const assert = require('node:assert/strict');
const db = require('./db');

try {
  const documentColumns = db
    .prepare('PRAGMA table_info(documents)')
    .all();

  const chunkColumns = db
    .prepare('PRAGMA table_info(chunks)')
    .all();

  console.log('\n===== DOCUMENTS TABLE =====\n');
  console.table(documentColumns);

  console.log('\n===== CHUNKS TABLE =====\n');
  console.table(chunkColumns);

  const requiredDocumentColumns = [
    'id',
    'filename',
    'full_text',
    'uploaded_at',
    'processed_text',
    'pipeline_version'
  ];

  const requiredChunkColumns = [
    'id',
    'document_id',
    'chunk_text',
    'embedding',
    'chunk_index',
    'estimated_tokens',
    'start_offset',
    'end_offset'
  ];

  // Test 1: Required document columns.
  requiredDocumentColumns.forEach(columnName => {
    assert.ok(
      documentColumns.some(
        column => column.name === columnName
      ),
      `Missing documents column: ${columnName}`
    );
  });

  // Test 2: Required chunk columns.
  requiredChunkColumns.forEach(columnName => {
    assert.ok(
      chunkColumns.some(
        column => column.name === columnName
      ),
      `Missing chunks column: ${columnName}`
    );
  });

  // Test 3: Foreign key enforcement.
  const foreignKeys = db.pragma(
    'foreign_keys',
    { simple: true }
  );

  assert.equal(foreignKeys, 1);

  // Test 4: Document ID index.
  const indexes = db
    .prepare('PRAGMA index_list(chunks)')
    .all();

  assert.ok(
    indexes.some(
      index => index.name === 'idx_chunks_document_id'
    )
  );

  // Test 5: Database integrity.
  const integrity = db.pragma(
    'integrity_check',
    { simple: true }
  );

  assert.equal(integrity, 'ok');

  // Test 6: Check for orphaned records.
  const violations = db.pragma('foreign_key_check');

  assert.equal(
    violations.length,
    0,
    'Foreign key violations detected'
  );

  // Test 7: Verify metadata insertion without
  // permanently adding test documents.
  const testInsert = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO documents (
        filename,
        full_text,
        processed_text,
        pipeline_version
      )
      VALUES (?, ?, ?, ?)
    `).run(
      'migration-test.txt',
      'Hello world',
      'Hello world',
      2
    );

    const documentId = result.lastInsertRowid;

    db.prepare(`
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
    `).run(
      documentId,
      'Hello world',
      null,
      0,
      3,
      0,
      11
    );

    const chunk = db.prepare(`
      SELECT *
      FROM chunks
      WHERE document_id = ?
    `).get(documentId);

    assert.equal(chunk.chunk_index, 0);
    assert.equal(chunk.estimated_tokens, 3);
    assert.equal(chunk.start_offset, 0);
    assert.equal(chunk.end_offset, 11);

    // Remove temporary test data through rollback.
    throw new Error('TEST_ROLLBACK');
  });

  try {
    testInsert();
  } catch (error) {
    if (error.message !== 'TEST_ROLLBACK') {
      throw error;
    }
  }

  // Display existing database statistics.
  const documentCount = db.prepare(`
    SELECT COUNT(*) AS count FROM documents
  `).get().count;

  const chunkCount = db.prepare(`
    SELECT COUNT(*) AS count FROM chunks
  `).get().count;

  const versions = db.prepare(`
    SELECT
      pipeline_version,
      COUNT(*) AS document_count
    FROM documents
    GROUP BY pipeline_version
  `).all();

  console.log('\n===== DATABASE STATISTICS =====\n');

  console.log('Total documents:', documentCount);
  console.log('Total chunks:', chunkCount);

  console.log('\nPipeline versions:');
  console.table(versions);

  console.log('\nAll database migration tests passed.');
} finally {
  db.close();
}