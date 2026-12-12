
import { useState } from 'react';
import UploadForm from '../components/UploadForm';
import DocumentList from '../components/DocumentList';

function DocumentsPage() {
  const [refreshKey, setRefreshKey] = useState(0);

  const handleUploadComplete = () => {
    setRefreshKey((previous) => previous + 1);
  };

  return (
    <div className="mx-auto max-w-4xl">

      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Documents
        </h1>

        <p className="mt-2 text-slate-500">
          Upload and manage your company knowledge documents.
        </p>
      </div>

      <div className="mb-6 rounded-2xl border
        border-slate-200 bg-white p-6 shadow-sm">

        <UploadForm
          onUploadComplete={handleUploadComplete}
        />

      </div>

      <div className="rounded-2xl border
        border-slate-200 bg-white p-6 shadow-sm">

        <DocumentList refreshKey={refreshKey} />

      </div>

    </div>
  );
}

export default DocumentsPage;
