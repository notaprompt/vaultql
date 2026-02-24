import { useStore } from '../store';
import type { Role } from '../store';

const ROLES: { value: Role; label: string }[] = [
  { value: 'aml_analyst', label: 'AML Analyst' },
  { value: 'cfo', label: 'CFO' },
  { value: 'member_solutions', label: 'Member Solutions' },
];

const ROLE_BADGE_COLORS: Record<Role, string> = {
  aml_analyst: 'bg-red-600',
  cfo: 'bg-blue-600',
  member_solutions: 'bg-green-600',
};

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

  const activeRole = ROLES.find((r) => r.value === role);

  return (
    <form onSubmit={handleSubmit} className="px-6 py-5 border-b border-gray-800">
      <div className="flex items-center gap-4">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question about your data..."
          className="flex-1 rounded-lg bg-gray-900 border border-gray-700 px-4 py-3 text-lg text-slate-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        />

        <div className="flex items-center gap-3">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="rounded-lg bg-gray-900 border border-gray-700 px-4 py-3 text-base text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>

          <span
            className={`${ROLE_BADGE_COLORS[role]} px-3 py-1.5 rounded-full text-sm font-semibold text-white whitespace-nowrap`}
          >
            {activeRole?.label}
          </span>
        </div>

        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="rounded-lg bg-blue-600 px-6 py-3 text-base font-semibold text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? 'Querying...' : 'Run'}
        </button>
      </div>

      {loading && (
        <div className="mt-3 text-blue-400 text-base animate-pulse">
          Generating SQL...
        </div>
      )}
    </form>
  );
}
