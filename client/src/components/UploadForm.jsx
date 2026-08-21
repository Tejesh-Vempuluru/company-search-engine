import { useState } from 'react';
import api from '../api';

function UploadForm({ onUploadComplete }) {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('');
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const handleUpload = async () => {
    if (!file) {
      setStatus('Please choose a file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    setStatus('');

    try {
      const response = await api.post('/upload', formData);
      setStatus(`Uploaded: ${response.data.filename} (${response.data.chunkCount} chunks)`);
      setFile(null);
      if (onUploadComplete) onUploadComplete();
    } catch (err) {
      const message = err.response?.data?.error || 'Upload failed.';
      setStatus(message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <h2>Upload Document</h2>
      <div className="upload-row">
        <input type="file" accept=".pdf,.docx,.txt" onChange={handleFileChange} />
        <button onClick={handleUpload} disabled={uploading}>
          {uploading && <span className="spinner" />}
          {uploading ? 'Uploading...' : 'Upload'}
        </button>
      </div>
      {status && <p className="status-text">{status}</p>}
    </div>
  );
}

export default UploadForm;