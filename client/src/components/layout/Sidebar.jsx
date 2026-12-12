
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  Search,
  Files,
  BarChart3,
  X
} from 'lucide-react';

const navigation = [
  { name: 'Search', path: '/', icon: Search },
  { name: 'Documents', path: '/documents', icon: Files },
  { name: 'Evaluation', path: '/evaluation', icon: BarChart3 }
];

function Sidebar({ status, isOpen, onClose }) {
  const statusColor =
    status === 'connected'
      ? 'bg-green-500'
      : status === 'checking'
        ? 'bg-yellow-500'
        : 'bg-red-500';

  const statusText =
    status === 'connected'
      ? 'Backend connected'
      : status === 'checking'
        ? 'Connecting...'
        : 'Backend disconnected';

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50
          flex w-64 flex-col bg-slate-900 text-white
          transition-transform duration-300
          lg:translate-x-0 ${
            isOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >

        {/* Logo */}
        <div className="flex items-center gap-3
          border-b border-slate-800 px-6 py-6">

          <div className="rounded-xl bg-blue-600 p-2.5">
            <BookOpen size={24} />
          </div>

          <div className="flex-1">
            <h1 className="text-lg font-bold">
              KnowledgeHub
            </h1>

            <p className="text-xs text-slate-400">
              Knowledge Workspace
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-1 text-slate-400
              hover:bg-slate-800 lg:hidden"
          >
            <X size={20} />
          </button>

        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-2 px-4 py-6">

          <p className="mb-4 px-3 text-xs font-semibold
            uppercase tracking-wider text-slate-500">
            Workspace
          </p>

          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg
                    px-4 py-3 text-sm font-medium
                    transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`
                }
              >
                <Icon size={20} />
                {item.name}
              </NavLink>
            );
          })}

        </nav>

        {/* Backend connection status */}
        <div className="border-t border-slate-800 p-5">

          <div className="flex items-center gap-3">

            <span
              className={`h-2.5 w-2.5 shrink-0
                rounded-full ${statusColor}`}
            />

            <span className="text-xs text-slate-400">
              {statusText}
            </span>

          </div>

        </div>

      </aside>
    </>
  );
}

export default Sidebar;
