import { QueryBar } from './components/QueryBar';
import { QueryHistory } from './components/QueryHistory';
import { SQLPreview } from './components/SQLPreview';
import { ResultsTable } from './components/ResultsTable';
import { useStore } from './store';

export function App() {
  const error = useStore((s) => s.error);

  return (
    <div className="flex h-screen bg-gray-950">
      <aside className="w-80 flex-shrink-0 border-r border-gray-800 bg-gray-950 flex flex-col">
        <div className="px-5 py-4 border-b border-gray-800">
          <h1 className="text-2xl font-bold text-white tracking-tight">VaultQL</h1>
          <p className="text-sm text-gray-500 mt-1">Natural language queries for credit unions</p>
        </div>
        <QueryHistory />
      </aside>

      <main className="flex-1 flex flex-col min-w-0 bg-gray-950">
        <QueryBar />

        {error && (
          <div className="mx-6 mt-4 px-4 py-3 rounded-lg bg-red-950/60 border border-red-800 text-red-300 text-base">
            {error}
          </div>
        )}

        <SQLPreview />
        <ResultsTable />
      </main>
    </div>
  );
}
