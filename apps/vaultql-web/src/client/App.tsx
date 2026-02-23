import { QueryBar } from './components/QueryBar';
import { QueryHistory } from './components/QueryHistory';
import { SQLPreview } from './components/SQLPreview';
import { ResultsTable } from './components/ResultsTable';
import { useStore } from './store';

export function App() {
  const error = useStore((s) => s.error);

  return (
    <div className="flex h-screen">
      <aside className="w-72 flex-shrink-0 border-r border-slate-700 bg-slate-950 flex flex-col">
        <div className="px-4 py-3 border-b border-slate-700">
          <h1 className="text-lg font-semibold text-indigo-400">VaultQL</h1>
          <p className="text-xs text-slate-400 mt-0.5">Natural language queries for credit unions</p>
        </div>
        <QueryHistory />
      </aside>

      <main className="flex-1 flex flex-col min-w-0">
        <QueryBar />

        {error && (
          <div className="mx-6 mt-4 px-4 py-3 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">
            {error}
          </div>
        )}

        <SQLPreview />
        <ResultsTable />
      </main>
    </div>
  );
}
