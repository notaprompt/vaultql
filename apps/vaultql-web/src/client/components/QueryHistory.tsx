import { useStore } from '../store';
import type { Role } from '../store';

const ROLE_DISPLAY: Record<Role, string> = {
  aml_analyst: 'AML Analyst',
  cfo: 'CFO',
  member_solutions: 'Member Solutions',
};

export function QueryHistory() {
  const history = useStore((s) => s.history);
  const currentQuestion = useStore((s) => s.question);
  const loadFromHistory = useStore((s) => s.loadFromHistory);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <p className="text-vault-dim text-xs uppercase tracking-widest font-medium px-4 pt-4 pb-2">
        Recent Queries
      </p>

      {history.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <p className="text-vault-dim text-sm">No queries yet</p>
          <p className="text-vault-dim/60 text-xs mt-1">
            Ask a question to get started
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {history.map((entry, i) => {
            const isActive = currentQuestion === entry.question;

            return (
              <button
                key={i}
                onClick={() => loadFromHistory(entry)}
                className={[
                  'w-full text-left px-4 py-3 border-b border-vault-border/50',
                  'transition-all duration-200',
                  'hover:bg-vault-accent/5',
                  isActive
                    ? 'border-l-2 border-l-vault-accent bg-vault-accent/5'
                    : 'border-l-2 border-l-transparent',
                ].join(' ')}
              >
                <p
                  className={[
                    'text-sm leading-snug line-clamp-2',
                    isActive ? 'text-vault-text' : 'text-vault-muted',
                  ].join(' ')}
                >
                  {entry.question}
                </p>
                <p className="mt-1.5 flex items-center gap-0 text-xs">
                  <span className="text-vault-muted">
                    {ROLE_DISPLAY[entry.role]}
                  </span>
                  <span className="text-vault-dim mx-1.5">&middot;</span>
                  <span className="text-vault-dim">
                    {entry.result.rowCount} row
                    {entry.result.rowCount !== 1 ? 's' : ''}
                  </span>
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
