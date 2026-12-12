
import { useState } from 'react';
import {
  Search,
  Sparkles,
  LoaderCircle,
  FileText,
  AlertCircle
} from 'lucide-react';

import api from '../api';
import SearchModeToggle from './SearchModeToggle';

function highlightMatches(text, query) {
  const words = query.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return text;

  const escaped = words.map((word) =>
    word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );

  const pattern = new RegExp(
    `(${escaped.join('|')})`,
    'gi'
  );

  const parts = text.split(pattern);

  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark
        key={index}
        className="rounded bg-yellow-200 text-slate-900"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function SearchBar() {
  const [query, setQuery] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');
  const [mode, setMode] = useState('keyword');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const descriptions = {
    keyword: 'Find exact words in your documents.',
    semantic: 'Find relevant information based on meaning.',
    hybrid: 'Combine keyword and semantic search.'
  };

  const handleSearch = async (e) => {
    e.preventDefault();

    if (!query.trim() || searching) return;

    setSearching(true);
    setError('');
    setResults([]);
    setHasSearched(false);
    setSearchedQuery(query.trim());

    const endpoint =
      mode === 'semantic'
        ? '/search/semantic'
        : '/search';

    try {
      const response = await api.post(endpoint, {
        query: query.trim()
      });

      setResults(response.data);
      setHasSearched(true);
    } catch {
      setError('Search failed. Please try again.');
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
    <div className="space-y-6">

      {/* Main search panel */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        {/* Search Documents and Ask AI tabs */}
        <div className="mb-5 grid grid-cols-2 gap-2">

          <button
            type="button"
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700"
          >
            <Search size={18} />
            Search Documents
          </button>

          <button
            type="button"
            disabled
            title="Available after RAG implementation"
            className="flex cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-400"
          >
            <Sparkles size={18} />
            Ask AI
          </button>

        </div>

        {/* Search form */}
        <form
          onSubmit={handleSearch}
          className="rounded-xl border border-slate-200 p-4 focus-within:border-blue-400"
        >

          <div className="flex items-center gap-3">

            <Search
              size={22}
              className="shrink-0 text-slate-400"
            />

            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What would you like to find?"
              className="w-full bg-transparent py-3 text-base text-slate-900 outline-none placeholder:text-slate-400"
            />

          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">

            <SearchModeToggle
              mode={mode}
              onChange={handleModeChange}
              disabled={searching}
            />

            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {searching ? (
                <>
                  <LoaderCircle
                    size={17}
                    className="animate-spin"
                  />
                  Searching...
                </>
              ) : (
                <>
                  <Search size={17} />
                  Search
                </>
              )}
            </button>

          </div>
        </form>

        <p className="mt-3 text-sm text-slate-500">
          {descriptions[mode]}
        </p>

      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={20} />
          {error}
        </div>
      )}

      {/* Initial empty state */}
      {!hasSearched && !searching && !error && (
        <div className="flex flex-col items-center py-16 text-center">

          <div className="mb-4 rounded-full bg-slate-100 p-5">
            <Search
              size={32}
              className="text-slate-400"
            />
          </div>

          <h2 className="text-lg font-semibold text-slate-700">
            Discover your knowledge base
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Enter a query to start searching your documents.
          </p>

        </div>
      )}

      {/* Loading state */}
      {searching && (
        <div className="flex flex-col items-center py-16">

          <LoaderCircle
            size={32}
            className="animate-spin text-blue-600"
          />

          <p className="mt-4 text-sm text-slate-500">
            Searching your knowledge base...
          </p>

        </div>
      )}

      {/* No results */}
      {hasSearched && results.length === 0 && !error && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">

          <h2 className="font-semibold text-slate-700">
            No results found
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Try a different query or search method.
          </p>

        </div>
      )}

      {/* Search results */}
      {hasSearched && results.length > 0 && (
        <div className="space-y-4">

          <div className="flex flex-wrap items-center justify-between gap-2">

            <h2 className="text-lg font-semibold text-slate-900">
              Search Results
            </h2>

            <span className="text-sm text-slate-500">
              {results.length} results found
            </span>

          </div>

          {results.map((result, index) => (
            <article
              key={result.chunk_id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >

              <div className="mb-4 flex flex-wrap items-center gap-3">

                <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                  <FileText size={20} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="break-all text-sm font-semibold text-slate-800">
                    {result.filename}
                  </h3>

                  <p className="text-xs text-slate-500">
                    Result {index + 1}
                  </p>
                </div>

                {mode === 'semantic' &&
                  typeof result.score === 'number' && (
                    <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                      Similarity: {result.score.toFixed(3)}
                    </span>
                  )}

              </div>

              <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">
                {mode === 'keyword'
                  ? highlightMatches(
                      result.chunk_text,
                      searchedQuery
                    )
                  : result.chunk_text}
              </p>

            </article>
          ))}

        </div>
      )}

    </div>
  );
}

export default SearchBar;
