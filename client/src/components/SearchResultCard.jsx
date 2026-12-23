
import { useState } from 'react';
import {
  FileText,
  ChevronDown,
  ChevronUp,
  Copy,
  Check
} from 'lucide-react';

const PREVIEW_LENGTH = 350;

function highlightMatches(text, terms) {
  if (!terms || terms.length === 0) return text;

  const termSet = new Set(
    terms.map(term => term.toLowerCase())
  );

  const parts = text.split(/([\p{L}\p{N}]+)/gu);

  return parts.map((part, index) => {
    const isMatch = termSet.has(part.toLowerCase());

    return isMatch ? (
      <mark
        key={index}
        className="rounded bg-yellow-100 px-0.5 text-slate-900"
      >
        {part}
      </mark>
    ) : (
      part
    );
  });
}

function SearchResultCard({ result, index, mode }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const fileType = result.filename
    .split('.')
    .pop()
    .toUpperCase();

  const fileColor =
    fileType === 'PDF'
      ? 'bg-red-50 text-red-600'
      : fileType === 'DOCX'
        ? 'bg-blue-50 text-blue-600'
        : 'bg-slate-100 text-slate-600';

  const fullText = result.chunk_text;

  const isLongContent =
    fullText.length > PREVIEW_LENGTH;

  const previewText = isLongContent
    ? fullText.slice(0, PREVIEW_LENGTH).trimEnd() + '...'
    : fullText;

  const displayedText = expanded
    ? fullText
    : previewText;

  const rank = result.rank ?? index + 1;

const isKeyword = mode === 'keyword';
const isSemantic = mode === 'semantic';
const isHybrid = mode === 'hybrid';

const isReranked = result.search_type === 'reranked';

  const hasScore = Number.isFinite(result.score);

  const sourceLabels = {
    both: 'Keyword + Semantic',
    keyword: 'Keyword only',
    semantic: 'Semantic only'
  };

  const sourceColors = {
    both: 'bg-green-100 text-green-700',
    keyword: 'bg-blue-100 text-blue-700',
    semantic: 'bg-purple-100 text-purple-700'
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullText);

      setCopied(true);
      setCopyError(false);

      setTimeout(() => setCopied(false), 2000);

    } catch {
      setCopyError(true);
    }
  };

  return (
    <article
      className="rounded-xl border border-slate-200
        bg-white p-5 shadow-sm transition-shadow
        hover:shadow-md"
    >

      {/* Document information */}
      <div className="flex items-start gap-3">

        <div className={`shrink-0 rounded-xl p-3 ${fileColor}`}>
          <FileText size={24} />
        </div>

        <div className="min-w-0 flex-1">

          <h3 className="break-all text-sm font-semibold text-slate-900">
            {result.filename}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-2">

            <span className="text-xs font-medium text-slate-500">
              Rank #{rank}
            </span>

            <span className="text-xs text-slate-300">
              •
            </span>

            <span className="text-xs text-slate-500">
              {fileType} document
            </span>

            {Number.isInteger(result.chunk_index) && (
              <>
                <span className="text-xs text-slate-300">
                  •
                </span>

                <span className="text-xs text-slate-500">
                  Chunk {result.chunk_index + 1}
                </span>
              </>
            )}

          </div>

        </div>

      </div>

      {/* Keyword relevance score */}
      {isKeyword && hasScore && (

        <div className="mt-4 flex items-center
          justify-between rounded-lg bg-slate-50
          px-3 py-2">

          <span
            title="Sign-reversed BM25 score. Higher is better within this search."
            className="text-xs font-medium text-slate-500"
          >
            BM25 relevance
          </span>

          <span className="text-sm font-semibold text-blue-600">
            {result.score.toFixed(4)}
          </span>

        </div>

      )}

      {/* Semantic similarity */}
      {isSemantic && hasScore && (

        <div className="mt-4 flex items-center
          justify-between rounded-lg bg-slate-50
          px-3 py-2">

          <span className="text-xs font-medium text-slate-500">
            Semantic similarity
          </span>

          <span className="text-sm font-semibold text-blue-600">
            {result.score.toFixed(3)}
          </span>

        </div>

      )}
         
{/* Cross-Encoder reranking information */}
{isReranked && (
  <div className="mt-4 space-y-3 rounded-lg
    border border-blue-100 bg-blue-50/60 p-3">

    <div className="flex flex-wrap items-center
      justify-between gap-2">

      <span
        title="Raw Cross-Encoder relevance score.
          Higher is better within this search.
          This is not a confidence percentage."
        className="text-xs font-semibold text-blue-700"
      >
        Cross-Encoder relevance
      </span>

      {Number.isFinite(result.rerank_score) && (
        <span className="text-sm font-bold text-blue-700">
          {result.rerank_score.toFixed(4)}
        </span>
      )}

    </div>

    <div className="flex flex-wrap items-center
      justify-between gap-3">

      <div className="flex items-center gap-2
        text-xs font-medium text-slate-600">

        {Number.isInteger(result.previous_rank) && (
          <span>
            Hybrid rank #{result.previous_rank}
          </span>
        )}

        <span className="text-slate-400">
          →
        </span>

        <span className="font-semibold text-slate-800">
          Final rank #{rank}
        </span>

      </div>

      {Number.isInteger(result.rank_change) && (
        <span
          className={`rounded-full px-2.5 py-1
            text-xs font-medium
            ${
              result.rank_change > 0
                ? 'bg-green-100 text-green-700'
                : result.rank_change < 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-100 text-slate-600'
            }`}
        >

          {result.rank_change > 0
            ? `↑ ${result.rank_change} ${
                result.rank_change === 1
                  ? 'position'
                  : 'positions'
              }`
            : result.rank_change < 0
              ? `↓ ${Math.abs(result.rank_change)} ${
                  result.rank_change === -1
                    ? 'position'
                    : 'positions'
                }`
              : 'Rank unchanged'}

        </span>
      )}

    </div>

  </div>
)}

      {/* Hybrid retrieval information */}
      {isHybrid && (

        <div className="mt-4 space-y-3
          rounded-lg bg-slate-50 p-3">

          <div className="flex flex-wrap items-center
            justify-between gap-2">

            <div className="flex items-center gap-2">

              <span
                title="Reciprocal Rank Fusion score. This is a ranking score, not a confidence percentage."
                className="text-xs font-medium text-slate-500"
              >
                RRF score
              </span>

              {Number.isFinite(result.rrf_score) && (
                <span className="text-sm font-semibold text-blue-600">
                  {result.rrf_score.toFixed(6)}
                </span>
              )}

            </div>

            {sourceLabels[result.matched_by] && (
              <span className={`rounded-full px-2.5 py-1
                text-xs font-medium
                ${sourceColors[result.matched_by]}`}>
                {sourceLabels[result.matched_by]}
              </span>
            )}

          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">

            {/* Keyword ranking information */}
            <div className="rounded-lg border
              border-slate-200 bg-white p-3">

              <p className="text-xs font-medium text-slate-500">
                Keyword Search
              </p>

              {Number.isInteger(result.keyword_rank) ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    Rank #{result.keyword_rank}
                  </p>

                  {Number.isFinite(result.keyword_score) && (
                    <p className="mt-1 text-xs text-slate-500">
                      BM25: {result.keyword_score.toFixed(4)}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-xs text-slate-400">
                  Not retrieved
                </p>
              )}

            </div>

            {/* Semantic ranking information */}
            <div className="rounded-lg border
              border-slate-200 bg-white p-3">

              <p className="text-xs font-medium text-slate-500">
                Semantic Search
              </p>

              {Number.isInteger(result.semantic_rank) ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    Rank #{result.semantic_rank}
                  </p>

                  {Number.isFinite(result.semantic_score) && (
                    <p className="mt-1 text-xs text-slate-500">
                      Similarity: {result.semantic_score.toFixed(3)}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-xs text-slate-400">
                  Not retrieved
                </p>
              )}

            </div>

          </div>

        </div>

      )}

      {/* Retrieved content */}
      <div className="mt-4 border-t border-slate-100 pt-4">

        <p className="whitespace-pre-wrap wrap-break-word
          text-sm leading-7 text-slate-700">

          {(isKeyword || isHybrid)
            ? highlightMatches(
                displayedText,
                result.matched_query_terms
              )
            : displayedText}

        </p>

      </div>

      {/* Card actions */}
      <div className="mt-4 flex flex-wrap items-center
        justify-between gap-3">

        {isLongContent ? (

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() =>
              setExpanded(previous => !previous)
            }
            className="flex items-center gap-1 rounded-md
              border-0 bg-transparent px-0 py-1
              text-sm font-medium text-blue-600
              hover:bg-transparent hover:text-blue-800"
          >

            {expanded ? (
              <>
                Show less
                <ChevronUp size={16} />
              </>
            ) : (
              <>
                Show full content
                <ChevronDown size={16} />
              </>
            )}

          </button>

        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-2 rounded-lg
            border border-slate-200 bg-white px-3 py-2
            text-xs font-medium text-slate-600
            hover:bg-slate-50"
        >

          {copied ? (
            <>
              <Check size={15} className="text-green-600" />
              Copied!
            </>
          ) : (
            <>
              <Copy size={15} />
              Copy text
            </>
          )}

        </button>

      </div>

      {copyError && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          Could not copy text. Please try again.
        </p>
      )}

    </article>
  );
}

export default SearchResultCard;
