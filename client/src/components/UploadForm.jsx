
import { useState, useRef } from 'react';
import {
  CloudUpload,
  FileText,
  X,
  LoaderCircle,
  CheckCircle,
  AlertCircle,
  Upload
} from 'lucide-react';

import api from '../api';

function UploadForm({ onUploadComplete }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const fileInputRef = useRef(null);

  const selectFile = (selectedFile) => {
    if (!selectedFile || uploading) return;

    setError('');
    setSuccess('');
    setProgress(0);

    const extension = selectedFile.name
      .split('.')
      .pop()
      .toLowerCase();

    if (!['pdf', 'docx', 'txt'].includes(extension)) {
      setError('Only PDF, DOCX and TXT files are supported.');
      return;
    }

    if (selectedFile.size === 0) {
      setError('The selected file is empty.');
      return;
    }

    setFile(selectedFile);
  };

  const handleFileChange = (e) => {
    selectFile(e.target.files[0]);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);

    if (uploading) return;

    if (e.dataTransfer.files.length > 1) {
      setError('Please upload one document at a time.');
      return;
    }

    selectFile(e.dataTransfer.files[0]);
  };

  const handleUpload = async () => {
    if (!file || uploading) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    setProgress(0);
    setSuccess('');
    setError('');

    try {
      const response = await api.post('/upload', formData, {
        onUploadProgress: (event) => {
          if (event.total) {
            const percentage = Math.round(
              (event.loaded * 100) / event.total
            );

            setProgress(percentage);
          }
        }
      });

      setSuccess(
        `${response.data.filename} uploaded successfully. ` +
        `${response.data.chunkCount} chunks indexed.`
      );

      setFile(null);
      setProgress(100);

      if (onUploadComplete) {
        onUploadComplete();
      }

    } catch (err) {
      setError(
        err.response?.data?.error ||
        'Upload failed. Please try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-5">

      <h2 className="text-lg font-semibold text-slate-900">
        Upload Document
      </h2>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt"
        onChange={handleFileChange}
        disabled={uploading}
        className="hidden"
      />

      {/* Drag and drop area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center rounded-xl
          border-2 border-dashed px-6 py-10 text-center
          transition-colors ${
            dragging
              ? 'border-blue-500 bg-blue-50'
              : 'border-slate-300 bg-slate-50'
          }`}
      >

        <div className="mb-4 rounded-2xl bg-blue-100 p-4 text-blue-600">
          <CloudUpload size={36} />
        </div>

        <h3 className="font-semibold text-slate-800">
          Drag and drop your document here
        </h3>

        <p className="mt-2 text-sm text-slate-500">
          or browse files from your computer
        </p>

        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-5 rounded-lg border-0 bg-blue-600
            px-5 py-2.5 text-sm font-semibold text-white
            hover:bg-blue-700 disabled:opacity-50"
        >
          Browse files
        </button>

        <p className="mt-4 text-xs text-slate-400">
          Supported formats: PDF, DOCX, TXT
        </p>

      </div>

      {/* Selected file */}
      {file && (
        <div className="rounded-xl border border-slate-200 p-4">

          <div className="flex items-center gap-3">

            <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
              <FileText size={24} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-medium text-slate-800">
                {file.name}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {formatFileSize(file.size)}
              </p>
            </div>

            <button
              type="button"
              disabled={uploading}
              onClick={() => setFile(null)}
              aria-label="Remove selected file"
              className="rounded-lg border-0 bg-transparent
                p-2 text-slate-400 hover:bg-red-50
                hover:text-red-600"
            >
              <X size={20} />
            </button>

          </div>

          {uploading && (
            <div className="mt-4">

              <div className="mb-2 flex justify-between text-xs text-slate-500">
                <span>
                  {progress === 100
                    ? 'Processing and indexing document...'
                    : 'Uploading document...'}
                </span>

                <span>{progress}%</span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>

            </div>
          )}

          <button
            type="button"
            onClick={handleUpload}
            disabled={uploading}
            className="mt-4 flex w-full items-center
              justify-center gap-2 rounded-lg border-0
              bg-blue-600 px-5 py-3 text-sm font-semibold
              text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {uploading ? (
              <>
                <LoaderCircle
                  size={18}
                  className="animate-spin"
                />
                {progress === 100
                  ? 'Indexing document...'
                  : 'Uploading...'}
              </>
            ) : (
              <>
                <Upload size={18} />
                Upload Document
              </>
            )}
          </button>

        </div>
      )}

      {/* Success message */}
      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg
            border border-green-200 bg-green-50 p-4
            text-sm text-green-700"
        >
          <CheckCircle size={20} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg
            border border-red-200 bg-red-50 p-4
            text-sm text-red-700"
        >
          <AlertCircle size={20} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

    </div>
  );
}

export default UploadForm;
