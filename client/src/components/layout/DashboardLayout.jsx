
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

function DashboardLayout({ status }) {
  return (
    <div className="min-h-screen bg-slate-50">

      <Sidebar status={status} />

      <div className="ml-64 min-h-screen">

        <header className="flex h-16 items-center border-b border-slate-200 bg-white px-8">
          <h2 className="text-sm font-semibold text-slate-700">
            Knowledge Workspace
          </h2>
        </header>

        <main className="mx-auto max-w-6xl p-8">
          <Outlet />
        </main>

      </div>
    </div>
  );
}

export default DashboardLayout;
