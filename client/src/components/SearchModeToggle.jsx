
import { Hash, Brain, Layers } from 'lucide-react';

function SearchModeToggle({ mode, onChange, disabled }) {
  const modes = [
    {
      id: 'keyword',
      label: 'Keyword',
      icon: Hash,
      available: true
    },
    {
      id: 'semantic',
      label: 'Semantic',
      icon: Brain,
      available: true
    },
    {
      id: 'hybrid',
      label: 'Hybrid',
      icon: Layers,
      available: true
    }
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {modes.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={!item.available || disabled}
          onClick={() => onChange(item.id)}
          aria-pressed={mode === item.id}
          title={!item.available ? 'Coming soon' : item.label}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            !item.available
              ? 'bg-slate-100 text-slate-400'
              : mode === item.id
                ? 'bg-blue-100 text-blue-700'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <item.icon size={16} />
          {item.label}
        </button>
      ))}
    </div>
  );
}

export default SearchModeToggle;
