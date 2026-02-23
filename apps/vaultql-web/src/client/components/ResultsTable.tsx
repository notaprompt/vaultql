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
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!results) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
        Run a query to see results
      </div>
    );
  }

  if (results.rows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
        Query returned 0 rows
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto px-6 py-4">
      <div className="text-xs text-slate-400 mb-2">{results.rowCount} row{results.rowCount !== 1 ? 's' : ''}</div>
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr>
            {results.columns.map((col) => (
              <th
                key={col}
                onClick={() => handleSort(col)}
                className="text-left px-3 py-2 border-b border-slate-700 text-slate-300 font-medium cursor-pointer hover:text-indigo-400 select-none"
              >
                {col}
                {sortCol === col && (
                  <span className="ml-1 text-indigo-400">{sortDir === 'asc' ? '\u25B2' : '\u25BC'}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, i) => (
            <tr key={i} className="hover:bg-slate-800/50">
              {results.columns.map((col) => (
                <td key={col} className="px-3 py-2 border-b border-slate-800 text-slate-200">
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
