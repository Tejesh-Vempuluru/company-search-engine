const Database = require('better-sqlite3');
const path = require('path');
const { initializeFTS } = require('./utils/initializeFTS');

const db = new Database(
  path.join(__dirname, 'database.db')
);

// Enable foreign key enforcement.
db.pragma('foreign_keys = ON');

// Create documents table for new installations.
db.exec(`
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    full_text TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
    processed_text TEXT,
    pipeline_version INTEGER NOT NULL DEFAULT 1
  );
`);

// Create chunks table for new installations.
db.exec(`
  CREATE TABLE IF NOT EXISTS chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_id INTEGER NOT NULL,
    chunk_text TEXT NOT NULL,
    embedding TEXT,
    chunk_index INTEGER,
    estimated_tokens INTEGER,
    start_offset INTEGER,
    end_offset INTEGER,
    FOREIGN KEY (document_id) REFERENCES documents(id)
  );
`);

// Add a column only if it does not already exist.
function addColumnIfMissing(
  tableName,
  columnName,
  columnDefinition
) {
  const columns = db
    .prepare(`PRAGMA table_info(${tableName})`)
    .all();

  const exists = columns.some(
    column => column.name === columnName
  );

  if (!exists) {
    db.exec(`
      ALTER TABLE ${tableName}
      ADD COLUMN ${columnName} ${columnDefinition}
    `);

    console.log(
      `Migration: Added ${tableName}.${columnName}`
    );
  }
}

// Upgrade existing databases.
const migrateDatabase = db.transaction(() => {
  addColumnIfMissing(
    'documents',
    'processed_text',
    'TEXT'
  );

  addColumnIfMissing(
    'documents',
    'pipeline_version',
    'INTEGER NOT NULL DEFAULT 1'
  );

  addColumnIfMissing(
    'chunks',
    'chunk_index',
    'INTEGER'
  );

  addColumnIfMissing(
    'chunks',
    'estimated_tokens',
    'INTEGER'
  );

  addColumnIfMissing(
    'chunks',
    'start_offset',
    'INTEGER'
  );

  addColumnIfMissing(
    'chunks',
    'end_offset',
    'INTEGER'
  );

  // Improve document-based chunk lookups.
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_chunks_document_id
    ON chunks(document_id);
  `);
});

migrateDatabase();

// Initialize the full-text search index
initializeFTS(db);

module.exports = db;