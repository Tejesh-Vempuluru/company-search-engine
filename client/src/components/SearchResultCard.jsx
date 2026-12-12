
import { useState } from 'react';
import {
  FileText,
  ChevronDown,
  ChevronUp,
  Copy,
  Check
} from 'lucide-react';

const PREVIEW_LENGTH = 350;

function highlightMatches(text, query) {
  if (!query.trim()) return text;

  const words = query.trim().split(/\s+/);

  const escapedWords = words.map((word) =>
    word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );

  const pattern = new RegExp(
    `(${escapedWords.join('|')})`,
    'gi'
  );

  return text.split(pattern).map((part, index) => {
    const isMatch = words.some(
      (word) => word.toLowerCase() === part.toLowerCase()
    );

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

function SearchResultCard({ result, index, mode, query }) {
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

  const isLongContent = fullText.length > PREVIEW_LENGTH;

  const previewText = isLongContent
    ? fullText.slice(0, PREVIEW_LENGTH).trimEnd() + '...'
    : fullText;

  const displayedText = expanded
    ? fullText
    : previewText;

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

            <span className="text-xs text-slate-500">
              Result #{index + 1}
            </span>

            <span className="text-xs text-slate-300">
              •
            </span>

            <span className="text-xs text-slate-500">
              {fileType} document
            </span>

          </div>

        </div>

      </div>

      {/* Semantic similarity */}
      {mode === 'semantic' &&
        Number.isFinite(result.score) && (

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

      {/* Retrieved content */}
      <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="whitespace-pre-wrap wrap-break-word
                text-sm leading-7 text-slate-700">

          {mode === 'keyword'
            ? highlightMatches(displayedText, query)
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
            onClick={() => setExpanded((previous) => !previous)}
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
