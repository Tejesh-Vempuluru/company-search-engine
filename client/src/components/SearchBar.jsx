import { useState } from 'react';
import api from '../api';
import SearchModeToggle from './SearchModeToggle';

function highlightMatches(text, query) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return text;

  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(pattern);

  return parts.map((part, i) =>
    pattern.test(part) ? <mark key={i}>{part}</mark> : part
  );
}

function SearchBar() {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('keyword');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    setSearching(true);
    setError('');

    const endpoint = mode === 'semantic' ? '/search/semantic' : '/search';

    try {
      const response = await api.post(endpoint, { query });
      setResults(response.data);
      setHasSearched(true);
    } catch  {
      setError('Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleModeChange = (newMode) => {
    setMode(newMode);
    setResults([]);
    setHasSearched(false);
    setError('');
  };

  return (
    <div>
      <h2>Search</h2>
      <SearchModeToggle mode={mode} onChange={handleModeChange} />
      <form className="search-form" onSubmit={handleSearch}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search documents..."
        />
        <button type="submit" disabled={searching}>
          {searching && <span className="spinner" />}
          {searching ? 'Searching...' : 'Search'}
        </button>
      </form>

      {error && <p className="status-text">{error}</p>}

      {hasSearched && !searching && results.length === 0 && !error && (
        <p className="empty-state">
          No results found{mode === 'semantic' ? ' above the similarity threshold' : ''}.
        </p>
      )}

      <ul className="result-list">
        {results.map((result) => (
          <li key={result.chunk_id} className="result-card">
            <p>
              {mode === 'keyword'
                ? highlightMatches(result.chunk_text, query)
                : result.chunk_text}
            </p>
            <span className="result-source">
              Source: {result.filename}
              {mode === 'semantic' && ` — similarity: ${result.score.toFixed(3)}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default SearchBar;