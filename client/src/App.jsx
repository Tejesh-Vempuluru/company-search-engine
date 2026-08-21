import { useState, useEffect } from 'react';
import axios from 'axios';
import UploadForm from './components/UploadForm';
import DocumentList from './components/DocumentList';
import SearchBar from './components/SearchBar';

function App() {
  const [status, setStatus] = useState('Checking backend...');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    axios
  .get(`${import.meta.env.VITE_API_URL}/health`)
      .then((response) => setStatus(response.data))
      .catch(() => setStatus('Backend not reachable'));
  }, []);

  const handleUploadComplete = () => {
    setRefreshKey((prev) => prev + 1);
  };

  return (
    <div style={{ fontFamily: 'sans-serif', padding: '2rem' }}>
      <h1>Company Knowledge Search Engine</h1>
      <p>Backend health check: <strong>{status}</strong></p>
      <UploadForm onUploadComplete={handleUploadComplete} />
      <DocumentList refreshKey={refreshKey} />
      <hr />
      <SearchBar />
    </div>
  );
}

export default App;