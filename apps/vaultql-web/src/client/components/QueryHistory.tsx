import { useStore } from '../store';

export function QueryHistory() {
  const history = useStore((s) => s.history);
  const loadFromHistory = useStore((s) => s.loadFromHistory);

  if (history.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 text-gray-600 text-sm">
        No queries yet
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      {history.map((entry, i) => (
        <button
          key={i}
          onClick={() => loadFromHistory(entry)}
          className="w-full text-left px-5 py-4 border-b border-gray-800/60 hover:bg-gray-900/60 transition-colors"
        >
          <p className="text-base text-gray-200 truncate">{entry.question}</p>
          <p className="text-sm text-gray-500 mt-1">
            {entry.role.replace('_', ' ')} -- {entry.result.rowCount} row{entry.result.rowCount !== 1 ? 's' : ''}
          </p>
        </button>
      ))}
    </div>
  );
}
