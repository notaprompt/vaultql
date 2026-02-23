import { useStore } from '../store';

export function QueryHistory() {
  const history = useStore((s) => s.history);
  const loadFromHistory = useStore((s) => s.loadFromHistory);

  if (history.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 text-slate-500 text-xs">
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
          className="w-full text-left px-4 py-3 border-b border-slate-800 hover:bg-slate-800/50 transition-colors"
        >
          <p className="text-sm text-slate-200 truncate">{entry.question}</p>
          <p className="text-xs text-slate-500 mt-1">
            {entry.role.replace('_', ' ')} -- {entry.result.rowCount} row{entry.result.rowCount !== 1 ? 's' : ''}
          </p>
        </button>
      ))}
    </div>
  );
}
