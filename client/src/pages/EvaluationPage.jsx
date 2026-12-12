
import {
  BarChart3,
  Target,
  ListChecks,
  TrendingUp,
  Timer,
  FlaskConical,
  Database
} from 'lucide-react';

const metrics = [
  {
    name: 'Precision@K',
    description: 'How many retrieved results are relevant?',
    icon: Target,
    color: 'bg-blue-50 text-blue-600'
  },
  {
    name: 'Recall@K',
    description: 'How many relevant results were retrieved?',
    icon: ListChecks,
    color: 'bg-green-50 text-green-600'
  },
  {
    name: 'MRR',
    description: 'How early does the first relevant result appear?',
    icon: TrendingUp,
    color: 'bg-purple-50 text-purple-600'
  },
  {
    name: 'Search Latency',
    description: 'How long does retrieval take?',
    icon: Timer,
    color: 'bg-orange-50 text-orange-600'
  }
];

const retrievalMethods = [
  { name: 'Keyword Search', available: true },
  { name: 'Semantic Search', available: true },
  { name: 'Hybrid Search', available: false },
  { name: 'Hybrid + Reranking', available: false }
];

function EvaluationPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8">

      {/* Page heading */}
      <div>

        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Evaluation
        </h1>

        <p className="mt-2 text-slate-500">
          Measure and compare the performance of retrieval methods.
        </p>

      </div>

      {/* Evaluation status */}
      <div className="flex flex-wrap items-center gap-4
        rounded-xl border border-blue-100 bg-blue-50 p-5">

        <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
          <FlaskConical size={26} />
        </div>

        <div className="flex-1">

          <h2 className="font-semibold text-blue-900">
            Evaluation pipeline not configured
          </h2>

          <p className="mt-1 text-sm leading-6 text-blue-700">
            Performance metrics will appear here after the
            evaluation dataset and retrieval pipeline are implemented.
          </p>

        </div>

      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-1 gap-4
        sm:grid-cols-2 xl:grid-cols-4">

        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <div
              key={metric.name}
              className="rounded-xl border border-slate-200
                bg-white p-5 shadow-sm"
            >

              <div className={`mb-4 inline-flex rounded-lg
                p-3 ${metric.color}`}>
                <Icon size={22} />
              </div>

              <h2 className="text-sm font-medium text-slate-600">
                {metric.name}
              </h2>

              <p className="mt-2 text-3xl font-bold text-slate-900">
                —
              </p>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                {metric.description}
              </p>

            </div>
          );
        })}

      </div>

      {/* Retrieval comparison */}
      <div className="rounded-2xl border border-slate-200
        bg-white p-6 shadow-sm">

        <div className="mb-5 flex items-center gap-3">

          <BarChart3 size={22} className="text-blue-600" />

          <h2 className="text-lg font-semibold text-slate-900">
            Retrieval Method Comparison
          </h2>

        </div>

        <div className="overflow-x-auto">

          <table className="w-full text-left text-sm">

            <thead className="border-b border-slate-200 bg-slate-50">

              <tr>
                <th className="whitespace-nowrap p-3 font-medium">
                  Method
                </th>
                <th className="p-3 font-medium">Precision</th>
                <th className="p-3 font-medium">Recall</th>
                <th className="p-3 font-medium">MRR</th>
                <th className="p-3 font-medium">Latency</th>
                <th className="p-3 font-medium">Status</th>
              </tr>

            </thead>

            <tbody className="divide-y divide-slate-100">

              {retrievalMethods.map((method) => (
                <tr key={method.name}>

                  <td className="whitespace-nowrap p-3 font-medium text-slate-800">
                    {method.name}
                  </td>

                  <td className="p-3 text-slate-400">—</td>
                  <td className="p-3 text-slate-400">—</td>
                  <td className="p-3 text-slate-400">—</td>
                  <td className="p-3 text-slate-400">—</td>

                  <td className="p-3">

                    <span className={`whitespace-nowrap rounded-full
                      px-2.5 py-1 text-xs font-medium ${
                        method.available
                          ? 'bg-green-50 text-green-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}>

                      {method.available
                        ? 'Not evaluated'
                        : 'Planned'}

                    </span>

                  </td>

                </tr>
              ))}

            </tbody>

          </table>

        </div>

      </div>

      {/* Evaluation dataset */}
      <div className="rounded-2xl border border-slate-200
        bg-white p-6 shadow-sm">

        <h2 className="text-lg font-semibold text-slate-900">
          Evaluation Dataset
        </h2>

        <div className="flex flex-col items-center py-10 text-center">

          <div className="mb-4 rounded-full bg-slate-100 p-4">
            <Database size={32} className="text-slate-400" />
          </div>

          <h3 className="font-semibold text-slate-700">
            No evaluation dataset configured
          </h3>

          <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
            A collection of test queries and their expected relevant
            documents will be added during the evaluation phase.
          </p>

        </div>

      </div>

    </div>
  );
}

export default EvaluationPage;
