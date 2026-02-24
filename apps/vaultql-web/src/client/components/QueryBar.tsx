import { useStore } from '../store';
import type { Role } from '../store';

const ROLES: { value: Role; label: string }[] = [
  { value: 'aml_analyst', label: 'AML Analyst' },
  { value: 'cfo', label: 'CFO' },
  { value: 'member_solutions', label: 'Member Solutions' },
];

export function QueryBar() {
  const question = useStore((s) => s.question);
  const role = useStore((s) => s.role);
  const loading = useStore((s) => s.loading);
  const setQuestion = useStore((s) => s.setQuestion);
  const setRole = useStore((s) => s.setRole);
  const submitQuery = useStore((s) => s.submitQuery);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuery();
  };

  const canSubmit = !loading && question.trim().length > 0;

  return (
    <form onSubmit={handleSubmit}>
      {/* Input container -- glass card with input + inline submit button */}
      <div
        className={[
          'glass rounded-2xl flex items-center transition-all duration-200',
          loading
            ? 'query-loading-border'
            : 'focus-within:border-vault-accent focus-within:shadow-[0_0_0_3px_var(--vq-accent-glow)]',
        ].join(' ')}
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question about your data..."
          disabled={loading}
          className="flex-1 bg-transparent text-lg text-vault-text placeholder-vault-dim px-5 py-4 rounded-2xl focus:outline-none disabled:opacity-60"
        />

        <div className="pr-2.5 flex-shrink-0">
          <button
            type="submit"
            disabled={!canSubmit}
            className="bg-vault-accent hover:bg-vault-accent-hover text-white rounded-xl px-5 py-2.5 text-sm font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Generating...' : 'Query'}
          </button>
        </div>
      </div>

      {/* Role pills */}
      <div className="mt-4">
        <span className="block text-vault-dim text-xs uppercase tracking-widest mb-2">
          ROLE
        </span>
        <div className="flex items-center gap-2">
          {ROLES.map((r) => {
            const isSelected = r.value === role;
            return (
              <button
                key={r.value}
                type="button"
                onClick={() => setRole(r.value)}
                className={[
                  'rounded-full px-4 py-1.5 text-sm border transition-all duration-200',
                  isSelected
                    ? 'bg-vault-accent/10 text-vault-accent border-vault-accent/25 font-medium'
                    : 'bg-transparent text-vault-muted border-vault-border hover:text-vault-text hover:border-vault-muted',
                ].join(' ')}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading indicator */}
      {loading && (
        <div className="mt-3 text-vault-muted text-sm">
          Generating SQL<span className="loading-dots" />
        </div>
      )}
    </form>
  );
}
