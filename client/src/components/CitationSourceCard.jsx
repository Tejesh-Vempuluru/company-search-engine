import { useState } from 'react';

import {
  FileText,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

function CitationSourceCard({ source }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <article
      id={`citation-source-${source.source_id}`}
      className="scroll-mt-6 rounded-xl border
        border-slate-200 bg-white"
    >

      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(previous => !previous)}
        className="flex w-full items-center gap-3
          rounded-xl border-0 bg-transparent p-4
          text-left hover:bg-slate-50"
      >

        {/* Citation number */}

        <div className="flex h-10 w-10 shrink-0
          items-center justify-center rounded-lg
          bg-blue-100 text-sm font-bold text-blue-700">

          [{source.source_id}]

        </div>

        {/* Document information */}

        <div className="min-w-0 flex-1">

          <div className="flex items-center gap-2">

            <FileText
              size={16}
              className="shrink-0 text-slate-400"
            />

            <h4 className="wrap-break-word text-sm
              font-semibold text-slate-800">

              {source.filename}

            </h4>

          </div>

          <div className="mt-1 flex flex-wrap
            items-center gap-2 text-xs text-slate-500">

            <span>Document {source.document_id}</span>

            {Number.isInteger(source.chunk_index) && (
              <span>
                • Chunk {source.chunk_index + 1}
              </span>
            )}

          </div>

        </div>

        {expanded ? (
          <ChevronUp
            size={18}
            className="shrink-0 text-slate-500"
          />
        ) : (
          <ChevronDown
            size={18}
            className="shrink-0 text-slate-500"
          />
        )}

      </button>

      {/* Original document passage */}

      {expanded && (
        <div className="border-t border-slate-100
          px-4 pb-4 pt-3">

          <p className="mb-2 text-xs font-semibold
            uppercase tracking-wider text-slate-500">

            Source passage

          </p>

          <p className="whitespace-pre-wrap
            wrap-break-word text-sm leading-7
            text-slate-700">

            {source.chunk_text}

          </p>

        </div>
      )}

    </article>
  );
}

export default CitationSourceCard;