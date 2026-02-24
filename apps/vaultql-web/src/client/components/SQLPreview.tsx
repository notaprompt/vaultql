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
        className="text-sm text-gray-400 hover:text-blue-400 mb-2 transition-colors"
      >
        {expanded ? 'Hide SQL' : 'Show SQL'}
      </button>
      {expanded && (
        <pre className="rounded-lg bg-gray-900 border border-gray-800 px-5 py-4 text-base font-mono text-green-400 overflow-x-auto whitespace-pre-wrap leading-relaxed">
          {results.sql}
        </pre>
      )}
    </div>
  );
}
