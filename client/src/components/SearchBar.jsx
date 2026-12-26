import { useState } from 'react';

import {
  Search,
  Sparkles,
  LoaderCircle,
  AlertCircle
} from 'lucide-react';

import api from '../api';

import SearchModeToggle from './SearchModeToggle';
import SearchResultCard from './SearchResultCard';
import AIAnswerCard from './AIAnswerCard';

const MAX_QUERY_LENGTH = 500;

const ASK_TIMEOUT_MS = 240000;

function SearchBar() {
  const [activeTab, setActiveTab] = useState('search');

  const [query, setQuery] = useState('');

  const [searchedQuery, setSearchedQuery] = useState('');

  const [mode, setMode] = useState('hybrid');

  const [rerankingEnabled, setRerankingEnabled] =
    useState(true);

  const [results, setResults] = useState([]);

  const [aiResult, setAIResult] = useState(null);

  const [searching, setSearching] = useState(false);

  const [error, setError] = useState('');

  const [hasSearched, setHasSearched] = useState(false);

  const isAskMode = activeTab === 'ask';

  const ActiveIcon = isAskMode ? Sparkles : Search;

  // Clear previous response.

  const resetResponse = () => {
    setResults([]);
    setAIResult(null);
    setError('');
    setHasSearched(false);
    setSearchedQuery('');
  };

  // Handle Search Documents and Ask AI.

  const handleSearch = async (e) => {
    e.preventDefault();

    const cleanedQuery = query.trim();

    if (!cleanedQuery || searching) return;

    resetResponse();

    if (cleanedQuery.length > MAX_QUERY_LENGTH) {
      setError(
        `Input must not exceed ${MAX_QUERY_LENGTH} characters.`
      );

      return;
    }

    setSearching(true);

    setHasSearched(true);

    setSearchedQuery(cleanedQuery);

    try {

      // Ask AI request.

      if (isAskMode) {
        const response = await api.post(
          '/ask',
          {
            question: cleanedQuery
          },
          {
            timeout: ASK_TIMEOUT_MS
          }
        );

        const data = response.data;

        if (
          !data ||
          data.success !== true ||
          ![
            'answered',
            'insufficient_information'
          ].includes(data.status) ||
          typeof data.answer !== 'string' ||
          !Array.isArray(data.sources)
        ) {
          throw new Error(
            'Invalid response received from the AI service.'
          );
        }

        setAIResult(data);

      } else {

        // Existing document search request.

        const endpoints = {
          keyword: '/search',

          semantic: '/search/semantic',

          hybrid: rerankingEnabled
            ? '/search/reranked'
            : '/search/hybrid'
        };

        const endpoint = endpoints[mode];

        const response = await api.post(
          endpoint,
          {
            query: cleanedQuery
          }
        );

        if (!Array.isArray(response.data)) {
          throw new Error(
            'Invalid search response received.'
          );
        }

        setResults(response.data);
      }

    } catch (err) {

      if (
        err.code === 'ECONNABORTED' ||
        err.code === 'ETIMEDOUT'
      ) {
        setError(
          'The request took too long. Please try again.'
        );

      } else {
        setError(
          err.response?.data?.error ||
          (
            !err.response && err.code === 'ERR_NETWORK'
              ? 'Unable to connect to the backend. Make sure the server is running.'
              : isAskMode
                ? 'Unable to generate an answer. Please try again.'
                : 'Search failed. Please try again.'
          )
        );
      }

    } finally {
      setSearching(false);
    }
  };

  // Handle main tab change.

  const handleTabChange = (newTab) => {
    if (searching || newTab === activeTab) return;

    setActiveTab(newTab);

    resetResponse();
  };

  // Handle retrieval mode change.

  const handleModeChange = (newMode) => {
    if (searching || newMode === mode) return;

    setMode(newMode);

    resetResponse();
  };

  // Handle reranking toggle.

  const handleRerankingChange = () => {
    if (searching) return;

    setRerankingEnabled(previous => !previous);

    resetResponse();
  };

  return (
    <div className="space-y-6">

      {/* Main search panel */}

      <div className="rounded-2xl border
        border-slate-200 bg-white p-6 shadow-sm">

        {/* Search Documents and Ask AI tabs */}

        <div className="mb-6 flex flex-wrap
          items-center gap-2 border-b
          border-slate-200 pb-4">

          <button
            type="button"
            disabled={searching}
            aria-pressed={activeTab === 'search'}
            onClick={() => handleTabChange('search')}
            className={`flex items-center gap-2
              rounded-lg border-0 px-4 py-2.5
              text-sm font-semibold transition-colors
              disabled:cursor-not-allowed
              disabled:opacity-60 ${
                activeTab === 'search'
                  ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
          >

            <Search size={18} />

            Search Documents

          </button>

          <button
            type="button"
            disabled={searching}
            aria-pressed={activeTab === 'ask'}
            onClick={() => handleTabChange('ask')}
            className={`flex items-center gap-2
              rounded-lg border-0 px-4 py-2.5
              text-sm font-semibold transition-colors
              disabled:cursor-not-allowed
              disabled:opacity-60 ${
                activeTab === 'ask'
                  ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
          >

            <Sparkles size={18} />

            Ask AI

          </button>

        </div>

        {/* Search or question form */}

        <form
          onSubmit={handleSearch}
          className="space-y-5"
        >

          {/* Input */}

          <div className="flex items-center gap-3
            rounded-xl border border-slate-300
            bg-slate-50 px-4 py-2
            focus-within:border-blue-500
            focus-within:ring-2
            focus-within:ring-blue-100">

            <ActiveIcon
              size={22}
              className="shrink-0 text-slate-400"
            />

            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={MAX_QUERY_LENGTH}
              placeholder={
                isAskMode
                  ? 'Ask a question about your documents...'
                  : 'Search your knowledge base...'
              }
              aria-label={
                isAskMode
                  ? 'Ask a question about your documents'
                  : 'Search your knowledge base'
              }
              disabled={searching}
              className="min-w-0 flex-1 border-0
                bg-transparent px-0 py-2 text-sm
                text-slate-800 outline-none
                placeholder:text-slate-400"
            />

          </div>

          {/* Input length */}

          <p className="-mt-3 text-right
            text-xs text-slate-400">

            {query.length}/{MAX_QUERY_LENGTH}

          </p>

          {/* Retrieval settings: Search mode only */}

          {!isAskMode && (
            <div className="space-y-3">

              <p className="text-xs font-semibold
                uppercase tracking-wider text-slate-500">

                Retrieval Method

              </p>

              <SearchModeToggle
                mode={mode}
                onChange={handleModeChange}
                disabled={searching}
              />

              {mode === 'hybrid' && (
                <div className="flex items-center
                  justify-between gap-4 rounded-xl
                  border border-slate-200
                  bg-slate-50 p-4">

                  <div className="min-w-0">

                    <p className="text-sm font-semibold
                      text-slate-700">

                      Cross-Encoder reranking

                    </p>

                    <p className="mt-1 text-xs
                      leading-5 text-slate-500">

                      Reorder retrieved chunks using
                      query-passage relevance scoring.

                    </p>

                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-label="Cross-Encoder reranking"
                    aria-checked={rerankingEnabled}
                    disabled={searching}
                    onClick={handleRerankingChange}
                    className={`relative h-6 w-11
                      shrink-0 rounded-full border-0
                      p-0 transition-colors
                      disabled:cursor-not-allowed
                      disabled:opacity-60 ${
                        rerankingEnabled
                          ? 'bg-blue-600 hover:bg-blue-700'
                          : 'bg-slate-300 hover:bg-slate-400'
                      }`}
                  >

                    <span
                      className={`absolute left-1 top-1
                        h-4 w-4 rounded-full bg-white
                        shadow-sm transition-transform ${
                          rerankingEnabled
                            ? 'translate-x-5'
                            : 'translate-x-0'
                        }`}
                    />

                  </button>

                </div>
              )}

            </div>
          )}

          {/* Ask AI information */}

          {isAskMode && (
            <div className="flex items-start gap-3
              rounded-xl border border-blue-100
              bg-blue-50/60 p-4">

              <Sparkles
                size={20}
                className="shrink-0 text-blue-600"
              />

              <div>

                <p className="text-sm font-semibold
                  text-blue-800">

                  Document-based AI answers

                </p>

                <p className="mt-1 text-xs
                  leading-5 text-slate-600">

                  Ask AI automatically uses hybrid search,
                  reranking and relevant document passages
                  to generate answers with citations.

                </p>

              </div>

            </div>
          )}

          {/* Submit button */}

          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="flex w-full items-center
              justify-center gap-2 rounded-xl border-0
              bg-blue-600 px-5 py-3 text-sm
              font-semibold text-white
              transition-colors hover:bg-blue-700
              disabled:cursor-not-allowed
              disabled:opacity-60"
          >

            {searching ? (
              <>
                <LoaderCircle
                  size={18}
                  className="animate-spin"
                />

                {isAskMode
                  ? 'Generating answer...'
                  : 'Searching...'}
              </>
            ) : (
              <>
                <ActiveIcon size={18} />

                {isAskMode ? 'Ask AI' : 'Search'}
              </>
            )}

          </button>

        </form>

      </div>

      {/* Error state */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3
            rounded-xl border border-red-200
            bg-red-50 p-4 text-sm text-red-700"
        >

          <AlertCircle
            size={20}
            className="shrink-0"
          />

          <span>{error}</span>

        </div>
      )}

      {/* Loading state */}

      {searching && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center
            rounded-2xl border border-slate-200
            bg-white px-6 py-12 text-center shadow-sm"
        >

          <LoaderCircle
            size={32}
            className="animate-spin text-blue-600"
          />

          <h3 className="mt-4 font-semibold
            text-slate-700">

            {isAskMode
              ? 'Generating your answer'
              : 'Searching your knowledge base'}

          </h3>

          <p className="mt-2 max-w-md text-sm
            leading-6 text-slate-500">

            {isAskMode
              ? 'Retrieving relevant passages and generating a cited answer. This may take a few seconds or longer.'
              : mode === 'hybrid' && rerankingEnabled
                ? 'Retrieving and reranking relevant document chunks...'
                : 'Finding relevant content from your documents...'}

          </p>

        </div>
      )}

      {/* Initial empty state */}

      {!hasSearched && !searching && !error && (
        <div className="flex flex-col items-center
          px-6 py-12 text-center">

          <div className="mb-4 rounded-full
            bg-slate-100 p-5">

            <ActiveIcon
              size={32}
              className="text-slate-400"
            />

          </div>

          <h3 className="text-lg font-semibold
            text-slate-700">

            {isAskMode
              ? 'Ask your knowledge base'
              : 'Search your knowledge base'}

          </h3>

          <p className="mt-2 max-w-md text-sm
            leading-6 text-slate-500">

            {isAskMode
              ? 'Ask a question about your uploaded documents and receive an AI-generated answer with source citations.'
              : 'Enter a query to discover relevant information from your uploaded documents.'}

          </p>

        </div>
      )}

      {/* No search results */}

      {!isAskMode &&
        hasSearched &&
        !searching &&
        !error &&
        results.length === 0 && (

          <div className="flex flex-col items-center
            rounded-2xl border border-slate-200
            bg-white px-6 py-12 text-center shadow-sm">

            <div className="mb-4 rounded-full
              bg-slate-100 p-5">

              <Search
                size={32}
                className="text-slate-400"
              />

            </div>

            <h3 className="text-lg font-semibold
              text-slate-700">

              No results found

            </h3>

            <p className="mt-2 max-w-md text-sm
              leading-6 text-slate-500">

              No relevant content was found for
              {' "'}{searchedQuery}{'". '}
              Try a different query or retrieval method.

            </p>

          </div>
      )}

      {/* AI answer */}

      {isAskMode &&
        !searching &&
        !error &&
        aiResult && (

          <AIAnswerCard result={aiResult} />

      )}

      {/* Existing search results */}

      {!isAskMode &&
        !searching &&
        !error &&
        results.length > 0 && (

          <div className="space-y-4">

            <div className="flex flex-wrap items-center
              justify-between gap-3">

              <div>

                <h2 className="text-lg font-semibold
                  text-slate-900">

                  Search Results

                </h2>

                <p className="mt-1 text-sm
                  text-slate-500">

                  {results.length}{' '}
                  {results.length === 1
                    ? 'result'
                    : 'results'}
                  {' found for "'}{searchedQuery}{'"'}

                </p>

              </div>

              <span className="rounded-full bg-blue-50
                px-3 py-1.5 text-xs font-medium
                text-blue-700">

                {{
                  keyword: 'Keyword Search (BM25)',

                  semantic: 'Semantic Search',

                  hybrid: rerankingEnabled
                    ? 'Hybrid Search + Cross-Encoder'
                    : 'Hybrid Search (RRF)'
                }[mode]}

              </span>

            </div>

            {results.map((result, index) => (
              <SearchResultCard
                key={`${result.search_type}-${searchedQuery}-${result.chunk_id}`}
                result={result}
                index={index}
                mode={mode}
              />
            ))}

          </div>
      )}

    </div>
  );
}

export default SearchBar;