import { useState } from 'react';
import { useStore } from '../store';

export function SQLPreview() {
  const results = useStore((s) => s.results);
  const [expanded, setExpanded] = useState(true);

  if (!results) return null;

  return (
    <div className="glass rounded-2xl px-5 py-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-vault-dim text-xs uppercase tracking-widest font-medium select-none">
          Generated SQL
        </span>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="text-vault-muted text-xs hover:text-vault-accent transition-colors duration-200 select-none"
        >
          {expanded ? 'Hide' : 'Show'}
        </button>
      </div>

      {expanded && (
        <pre className="font-mono text-sm leading-relaxed whitespace-pre-wrap overflow-x-auto text-vault-accent/70 pl-4 border-l-2 border-vault-accent/20">
          {results.sql}
        </pre>
      )}

      {(results as any)?.fallback && (
        <div className={`text-vault-muted text-xs italic ${expanded ? 'mt-2' : 'mt-1'}`}>
          Matched from query templates
        </div>
      )}

      {results.rowCount != null && (
        <div className={`text-vault-dim text-xs ${expanded || (results as any)?.fallback ? 'mt-3' : ''}`}>
          {results.rowCount} row{results.rowCount !== 1 ? 's' : ''} returned
        </div>
      )}
    </div>
  );
}
