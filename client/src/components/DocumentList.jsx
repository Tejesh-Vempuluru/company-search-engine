
import { useEffect, useState } from 'react';
import {
  FileText,
  Trash2,
  LoaderCircle,
  FolderOpen,
  AlertCircle,
  AlertTriangle,
  CheckCircle
} from 'lucide-react';

import api from '../api';

function DocumentList({ refreshKey }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [selectedDocument, setSelectedDocument] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
  let active = true;

  api.get('/documents')
    .then((response) => {
      if (active) {
        setDocuments(response.data);
        setError('');
      }
    })
    .catch(() => {
      if (active) {
        setError('Could not load documents.');
      }
    })
    .finally(() => {
      if (active) {
        setLoading(false);
      }
    });

  return () => {
    active = false;
  };
}, [refreshKey]);

  const handleDelete = async () => {
    if (!selectedDocument || deleting) return;

    setDeleting(true);
    setError('');
    setSuccess('');

    try {
      await api.delete(`/documents/${selectedDocument.id}`);

      setDocuments((previous) =>
        previous.filter(
          (doc) => doc.id !== selectedDocument.id
        )
      );

      setSuccess(
        `${selectedDocument.filename} deleted successfully.`
      );

      setSelectedDocument(null);

    } catch (err) {
      setError(
        err.response?.data?.error ||
        'Failed to delete document.'
      );

      setSelectedDocument(null);
    } finally {
      setDeleting(false);
    }
  };

  const getFileType = (filename) => {
    return filename.split('.').pop().toUpperCase();
  };

  const getFileColor = (filename) => {
    const type = getFileType(filename);

    if (type === 'PDF') {
      return 'bg-red-50 text-red-600';
    }

    if (type === 'DOCX') {
      return 'bg-blue-50 text-blue-600';
    }

    return 'bg-slate-100 text-slate-600';
  };

  const formatDate = (date) => {
    const parsedDate = new Date(
      date.replace(' ', 'T') + 'Z'
    );

    return parsedDate.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">

        <h2 className="text-lg font-semibold text-slate-900">
          Uploaded Documents
        </h2>

        <span className="rounded-full bg-slate-100
          px-3 py-1 text-xs font-medium text-slate-600">
          {documents.length} documents
        </span>

      </div>

      {/* Success message */}
      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-lg
            bg-green-50 p-3 text-sm text-green-700"
        >
          <CheckCircle size={18} className="shrink-0" />
          {success}
        </div>
      )}

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-lg
            bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle size={18} className="shrink-0" />
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center py-10">
          <LoaderCircle
            size={28}
            className="animate-spin text-blue-600"
          />

          <p className="mt-3 text-sm text-slate-500">
            Loading documents...
          </p>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && documents.length === 0 && (
        <div className="flex flex-col items-center py-12 text-center">

          <div className="mb-4 rounded-full bg-slate-100 p-4">
            <FolderOpen
              size={32}
              className="text-slate-400"
            />
          </div>

          <h3 className="font-semibold text-slate-700">
            No documents uploaded
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            Upload a document to start building your knowledge base.
          </p>

        </div>
      )}

      {/* Document list */}
      {!loading && documents.length > 0 && (
        <div className="divide-y divide-slate-100">

          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center gap-4 py-4"
            >

              <div
                className={`shrink-0 rounded-xl p-3 ${
                  getFileColor(doc.filename)
                }`}
              >
                <FileText size={24} />
              </div>

              <div className="min-w-0 flex-1">

                <h3 className="break-all text-sm font-semibold text-slate-800">
                  {doc.filename}
                </h3>

                <div className="mt-1 flex flex-wrap items-center gap-2">

                  <span className="text-xs text-slate-500">
                    {getFileType(doc.filename)}
                  </span>

                  <span className="text-xs text-slate-300">
                    •
                  </span>

                  <span className="text-xs text-slate-500">
                    {formatDate(doc.uploaded_at)}
                  </span>

                </div>

              </div>

              <button
                type="button"
                title="Delete document"
                aria-label={`Delete ${doc.filename}`}
                disabled={deleting}
                onClick={() => {
                  setError('');
                  setSuccess('');
                  setSelectedDocument(doc);
                }}
                className="shrink-0 rounded-lg border-0
                  bg-red-50 p-2.5 text-red-600
                  hover:bg-red-100"
              >
                <Trash2 size={18} />
              </button>

            </div>
          ))}

        </div>
      )}

      {/* Delete confirmation modal */}
      {selectedDocument && (
        <div className="fixed inset-0 z-50 flex items-center
          justify-center bg-black/40 p-4">

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="w-full max-w-md rounded-2xl
              bg-white p-6 shadow-xl"
          >

            <div className="mb-4 flex h-12 w-12 items-center
              justify-center rounded-full bg-red-100
              text-red-600">
              <AlertTriangle size={24} />
            </div>

            <h2
              id="delete-title"
              className="text-xl font-semibold text-slate-900"
            >
              Delete document?
            </h2>

            <p className="mt-3 text-sm leading-6 text-slate-600">
              Are you sure you want to delete{' '}
              <strong className="break-all text-slate-800">
                {selectedDocument.filename}
              </strong>
              ?
            </p>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              This will permanently remove the document
              and its indexed content from the knowledge base.
              This action cannot be undone.
            </p>

            <div className="mt-6 flex justify-end gap-3">

              <button
                type="button"
                disabled={deleting}
                onClick={() => setSelectedDocument(null)}
                className="rounded-lg border border-slate-200
                  bg-white px-4 py-2.5 text-sm font-medium
                  text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="flex items-center gap-2 rounded-lg
                  border-0 bg-red-600 px-4 py-2.5 text-sm
                  font-semibold text-white hover:bg-red-700
                  disabled:opacity-60"
              >
                {deleting ? (
                  <>
                    <LoaderCircle
                      size={16}
                      className="animate-spin"
                    />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    Delete
                  </>
                )}
              </button>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default DocumentList;
