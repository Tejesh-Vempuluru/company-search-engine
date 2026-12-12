
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  Search,
  Files,
  BarChart3
} from 'lucide-react';

function Sidebar({ status }) {
  const navigation = [
    { name: 'Search', path: '/', icon: Search },
    { name: 'Documents', path: '/documents', icon: Files },
    { name: 'Evaluation', path: '/evaluation', icon: BarChart3 }
  ];

  const isConnected = status === 'connected';

  return (
    <aside className="fixed left-0 top-0 flex h-screen w-64 flex-col bg-slate-900 text-white">

      <div className="flex items-center gap-3 px-6 py-7">
        <div className="rounded-xl bg-blue-600 p-2.5">
          <BookOpen size={24} />
        </div>

        <div>
          <h1 className="text-lg font-bold">
            KnowledgeHub
          </h1>
          <p className="text-xs text-slate-400">
            Company workspace
          </p>
        </div>
      </div>

      <nav className="flex-1 px-3">
        <p className="mb-3 px-3 text-xs font-semibold tracking-wider text-slate-500">
          WORKSPACE
        </p>

        <div className="space-y-2">
          {navigation.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <item.icon size={20} />
              {item.name}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="border-t border-slate-800 p-5">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isConnected
                ? 'bg-green-500'
                : status === 'checking'
                  ? 'bg-yellow-500'
                  : 'bg-red-500'
            }`}
          />

          <span className="text-sm text-slate-300">
            {isConnected
              ? 'Backend connected'
              : status === 'checking'
                ? 'Checking backend...'
                : 'Backend disconnected'}
          </span>
        </div>
      </div>

    </aside>
  );
}

export default Sidebar;
