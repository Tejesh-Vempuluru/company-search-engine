import { useState } from 'react';

import {
  Sparkles,
  Clock,
  Copy,
  Check,
  Info,
  FileText
} from 'lucide-react';

import CitationSourceCard from './CitationSourceCard';

function renderAnswerWithCitations(answer, sources) {
  const validSourceIDs = new Set(
    sources.map(source => source.source_id)
  );

  const parts = answer.split(/(\[\d+\])/g);

  return parts.map((part, index) => {
    const match = part.match(/^\[(\d+)\]$/);

    if (
      match &&
      validSourceIDs.has(Number(match[1]))
    ) {
      return (
        <a
          key={index}
          href={`#citation-source-${Number(match[1])}`}
          title={`Go to source ${match[1]}`}
          className="mx-0.5 inline-flex rounded
            bg-blue-100 px-1.5 py-0.5
            text-xs font-semibold text-blue-700
            no-underline hover:bg-blue-200"
        >

          {part}

        </a>
      );
    }

    return part;
  });
}

function AIAnswerCard({ result }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const isUnanswerable =
    result.status === 'insufficient_information';

  const sources = result.sources || [];

  const stats = result.stats || {};

  const latencySeconds =
    Number.isFinite(stats.total_latency_ms)
      ? (stats.total_latency_ms / 1000).toFixed(2)
      : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        result.answer
      );

      setCopied(true);
      setCopyError(false);

    } catch {
      setCopyError(true);
      setCopied(false);
    }
  };

  return (
    <div className="space-y-5">

      {/* Answer panel */}

      <article
        className="rounded-2xl border
          border-slate-200 bg-white p-6 shadow-sm"
      >

        {/* Answer header */}

        <div className="flex flex-wrap items-center
          justify-between gap-3">

          <div className="flex items-center gap-3">

            <div className={`rounded-xl p-3 ${
              isUnanswerable
                ? 'bg-amber-100 text-amber-700'
                : 'bg-blue-100 text-blue-600'
            }`}>

              {isUnanswerable ? (
                <Info size={22} />
              ) : (
                <Sparkles size={22} />
              )}

            </div>

            <div>

              <h2 className="text-lg font-semibold
                text-slate-900">

                {isUnanswerable
                  ? 'Insufficient information'
                  : 'AI Answer'}

              </h2>

              <p className="mt-1 text-xs text-slate-500">

                {isUnanswerable
                  ? 'No supported answer available'
                  : 'Generated using retrieved documents'}

              </p>

            </div>

          </div>

          {latencySeconds !== null && (
            <span className="flex items-center gap-1.5
              rounded-full bg-slate-100 px-3 py-1.5
              text-xs font-medium text-slate-600">

              <Clock size={14} />

              {latencySeconds}s

            </span>
          )}

        </div>

        {/* User question */}

        <div className="mt-5 rounded-xl
          bg-slate-50 p-4">

          <p className="text-xs font-semibold
            uppercase tracking-wider text-slate-500">

            Your question

          </p>

          <p className="mt-2 wrap-break-word
            text-sm font-medium text-slate-800">

            {result.question}

          </p>

        </div>

        {/* Generated answer */}

        <div
          className={`mt-5 rounded-xl border p-4 ${
            isUnanswerable
              ? 'border-amber-200 bg-amber-50'
              : 'border-blue-100 bg-blue-50/40'
          }`}
        >

          <p className="whitespace-pre-wrap
            wrap-break-word text-sm leading-8
            text-slate-800">

            {renderAnswerWithCitations(
              result.answer,
              sources
            )}

          </p>

        </div>

        {/* Answer metadata */}

        <div className="mt-4 flex flex-wrap
          items-center justify-between gap-3">

          <div className="flex flex-wrap items-center
            gap-2 text-xs text-slate-500">

            {stats.llm_called ? (
              <span>Model: {result.model}</span>
            ) : (
              <span>LLM not required</span>
            )}

            <span>•</span>

            <span>

              {sources.length}{' '}
              {sources.length === 1
                ? 'cited source'
                : 'cited sources'}

            </span>

          </div>

          {!isUnanswerable && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-2
                rounded-lg border border-slate-200
                bg-white px-3 py-2 text-xs
                font-medium text-slate-600
                hover:bg-slate-50"
            >

              {copied ? (
                <>
                  <Check
                    size={15}
                    className="text-green-600"
                  />
                  Copied!
                </>
              ) : (
                <>
                  <Copy size={15} />
                  Copy answer
                </>
              )}

            </button>
          )}

        </div>

        {copyError && (
          <p role="alert"
            className="mt-2 text-xs text-red-600">

            Could not copy the answer.
            Please try again.

          </p>
        )}

        {/* Performance details */}

        <details className="mt-5 rounded-xl
          border border-slate-200 bg-slate-50 p-4">

          <summary className="cursor-pointer
            text-sm font-medium text-slate-600">

            Pipeline details

          </summary>

          <div className="mt-4 grid grid-cols-2
            gap-3 sm:grid-cols-3">

            {[
              {
                label: 'Retrieved chunks',
                value: stats.retrieved_candidates
              },
              {
                label: 'Included sources',
                value: stats.included_sources
              },
              {
                label: 'Cited sources',
                value: stats.cited_sources
              },
              {
                label: 'Prompt tokens',
                value: stats.actual_prompt_tokens
              },
              {
                label: 'Generated tokens',
                value: stats.generated_tokens
              },
              {
                label: 'Generation speed',
                value: Number.isFinite(
                  stats.tokens_per_second
                )
                  ? `${stats.tokens_per_second.toFixed(2)} t/s`
                  : null
              }
            ].map(item => (
              <div
                key={item.label}
                className="rounded-lg border
                  border-slate-200 bg-white p-3"
              >

                <p className="text-xs text-slate-500">
                  {item.label}
                </p>

                <p className="mt-1 text-sm
                  font-semibold text-slate-800">

                  {item.value ?? '—'}

                </p>

              </div>
            ))}

          </div>

        </details>

      </article>

      {/* Cited sources */}

      {sources.length > 0 && (
        <section className="space-y-3">

          <div className="flex items-center gap-2">

            <FileText
              size={20}
              className="text-blue-600"
            />

            <h3 className="text-base font-semibold
              text-slate-900">

              Cited Sources ({sources.length})

            </h3>

          </div>

          <p className="text-sm text-slate-500">

            Expand a source to inspect the original
            document passage.

          </p>

          {sources.map(source => (
            <CitationSourceCard
              key={source.source_id}
              source={source}
            />
          ))}

        </section>
      )}

      {!isUnanswerable && (
        <p className="text-xs leading-5
          text-slate-500">

          AI-generated answers may contain mistakes.
          Verify important information using the
          cited document passages.

        </p>
      )}

    </div>
  );
}

export default AIAnswerCard;