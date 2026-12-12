
import { BarChart3 } from 'lucide-react';

function EvaluationPage() {
  return (
    <div>

      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">
          Evaluation
        </h1>

        <p className="mt-2 text-slate-500">
          Measure and compare retrieval performance.
        </p>
      </div>

      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-20 text-center shadow-sm">

        <div className="mb-5 rounded-full bg-blue-50 p-5 text-blue-600">
          <BarChart3 size={36} />
        </div>

        <h2 className="text-xl font-semibold text-slate-900">
          Evaluation coming soon
        </h2>

        <p className="mt-3 max-w-md text-sm text-slate-500">
          Compare retrieval accuracy, relevance and response
          time across different search methods.
        </p>

      </div>

    </div>
  );
}

export default EvaluationPage;
