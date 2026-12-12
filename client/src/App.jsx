
import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';

import DashboardLayout from './components/layout/DashboardLayout';
import SearchPage from './pages/SearchPage';
import DocumentsPage from './pages/DocumentsPage';
import EvaluationPage from './pages/EvaluationPage';

function App() {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    const backendUrl =
      import.meta.env.VITE_API_URL || 'http://localhost:5000';

    axios
      .get(`${backendUrl}/health`)
      .then(() => setStatus('connected'))
      .catch(() => setStatus('disconnected'));
  }, []);

  return (
    <BrowserRouter>
      <Routes>

        <Route element={<DashboardLayout status={status} />}>

          <Route index element={<SearchPage />} />

          <Route
            path="documents"
            element={<DocumentsPage />}
          />

          <Route
            path="evaluation"
            element={<EvaluationPage />}
          />

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />

        </Route>

      </Routes>
    </BrowserRouter>
  );
}

export default App;
