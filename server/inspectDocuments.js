const db = require('./db');

try {
  const documents = db.prepare(`
    SELECT
      d.id,
      d.filename,
      d.pipeline_version,
      COUNT(c.id) AS chunk_count,
      ROUND(AVG(LENGTH(c.chunk_text)), 2) AS avg_chunk_chars,
      MAX(LENGTH(c.chunk_text)) AS max_chunk_chars
    FROM documents d
    LEFT JOIN chunks c
      ON d.id = c.document_id
    GROUP BY d.id
    ORDER BY d.filename, d.pipeline_version
  `).all();

  console.log('\n===== DOCUMENT STATISTICS =====\n');

  console.table(documents);
} finally {
  db.close();
}