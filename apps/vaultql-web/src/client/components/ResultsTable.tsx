import { useStore } from '../store';

function isNumeric(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'number') return true;
  if (typeof value === 'string') return value.trim() !== '' && !isNaN(Number(value));
  return false;
}

export function ResultsTable() {
  const results = useStore((s) => s.results);
  const loading = useStore((s) => s.loading);

  if (loading) {
    return (
      <div className="glass rounded-2xl flex flex-col items-center justify-center py-16">
        <div className="flex items-center gap-1.5 mb-3">
          <span className="loading-dot" />
          <span className="loading-dot" />
          <span className="loading-dot" />
        </div>
        <span className="text-vault-muted text-sm">Querying...</span>
      </div>
    );
  }

  if (!results) {
    return (
      <div className="glass rounded-2xl flex items-center justify-center py-16">
        <span className="text-vault-dim text-sm">Run a query to see results</span>
      </div>
    );
  }

  if (results.rows.length === 0) {
    return (
      <div className="glass rounded-2xl flex items-center justify-center py-16">
        <span className="text-vault-dim text-sm">Query returned 0 rows</span>
      </div>
    );
  }

  return (
    <div className="glass rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-vault-elevated/30">
              {results.columns.map((col) => (
                <th
                  key={col}
                  className="text-left text-vault-muted text-xs font-medium uppercase tracking-wider px-4 py-3 border-b border-vault-border"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.rows.map((row, i) => (
              <tr
                key={i}
                className="hover:bg-vault-accent/[0.03] transition-colors duration-150 border-b border-vault-border/50 last:border-b-0"
              >
                {results.columns.map((col) => {
                  const value = row[col];
                  const numeric = isNumeric(value);
                  return (
                    <td
                      key={col}
                      className={`px-4 py-3 text-sm ${
                        numeric
                          ? 'font-mono tabular-nums text-vault-accent/80'
                          : 'text-vault-text'
                      }`}
                    >
                      {String(value ?? '')}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
