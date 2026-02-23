import { useState } from 'react';
import { useStore } from '../store';

export function SQLPreview() {
  const results = useStore((s) => s.results);
  const [expanded, setExpanded] = useState(true);

  if (!results) return null;

  return (
    <div className="mx-6 mt-4">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="text-xs text-slate-400 hover:text-indigo-400 mb-1"
      >
        {expanded ? 'Hide SQL' : 'Show SQL'}
      </button>
      {expanded && (
        <pre className="rounded bg-slate-800 border border-slate-700 px-4 py-3 text-sm font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
          {results.sql}
        </pre>
      )}
    </div>
  );
}
