
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar';

function DashboardLayout({ status }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50">

      <Sidebar
        status={status}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main workspace */}
      <div className="min-w-0 lg:ml-64">

        {/* Header */}
        <header
          className="sticky top-0 z-30 flex h-16
            items-center gap-4 border-b border-slate-200
            bg-white px-4 sm:px-6 lg:px-8"
        >

          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={sidebarOpen}
            className="rounded-lg p-2 text-slate-600
              hover:bg-slate-100 lg:hidden"
          >
            <Menu size={24} />
          </button>

          <h2 className="text-sm font-semibold
            text-slate-700 sm:text-base">
            Knowledge Workspace
          </h2>

        </header>

        {/* Page content */}
        <main className="mx-auto max-w-6xl
          px-4 py-6 sm:p-6 lg:p-8">

          <Outlet />

        </main>

      </div>

    </div>
  );
}

export default DashboardLayout;
