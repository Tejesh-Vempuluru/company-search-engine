import { useEffect, useState } from 'react';
import api from '../api';

function DocumentList({ refreshKey }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
   
    api
      .get('/documents')
      .then((response) => setDocuments(response.data))
      .catch(() => setError('Could not load documents.'))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  return (
    <div>
      <h2>Uploaded Documents</h2>

      {loading && <p className="status-text"><span className="spinner" />Loading documents...</p>}

      {!loading && error && <p className="status-text">{error}</p>}

      {!loading && !error && documents.length === 0 && (
        <p className="empty-state">No documents yet — upload one to get started.</p>
      )}

      {!loading && !error && documents.length > 0 && (
        <ul className="doc-list">
          {documents.map((doc) => (
            <li key={doc.id}>
              {doc.filename} — {doc.uploaded_at}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default DocumentList;