import { useState, useMemo } from 'react';
import { useStore } from '../store';

type SortDir = 'asc' | 'desc';

export function ResultsTable() {
  const results = useStore((s) => s.results);
  const loading = useStore((s) => s.loading);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const sorted = useMemo(() => {
    if (!results || !sortCol) return results?.rows ?? [];
    return [...results.rows].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [results, sortCol, sortDir]);

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4">
        <div className="animate-spin h-10 w-10 border-2 border-blue-500 border-t-transparent rounded-full" />
        <span className="text-blue-400 text-base animate-pulse">Generating SQL...</span>
      </div>
    );
  }

  if (!results) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-600 text-base">
        Run a query to see results
      </div>
    );
  }

  if (results.rows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-600 text-base">
        Query returned 0 rows
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto px-6 py-4">
      <div className="text-sm text-gray-400 mb-3">
        {results.rowCount} row{results.rowCount !== 1 ? 's' : ''} returned
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {results.columns.map((col) => (
              <th
                key={col}
                onClick={() => handleSort(col)}
                className="text-left px-4 py-3 border-b border-gray-700 text-lg font-semibold text-gray-300 cursor-pointer hover:text-blue-400 select-none"
              >
                {col}
                {sortCol === col && (
                  <span className="ml-1.5 text-blue-400">{sortDir === 'asc' ? '\u25B2' : '\u25BC'}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, i) => (
            <tr key={i} className="hover:bg-gray-900/60 transition-colors">
              {results.columns.map((col) => (
                <td key={col} className="px-4 py-3 border-b border-gray-800/60 text-base text-gray-200">
                  {String(row[col] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
