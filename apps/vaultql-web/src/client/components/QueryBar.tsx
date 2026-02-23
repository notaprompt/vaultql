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

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-3 px-6 py-4 border-b border-slate-700">
      <input
        type="text"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="Ask a question about your data..."
        className="flex-1 rounded bg-slate-800 border border-slate-600 px-3 py-2 text-sm text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
      />

      <select
        value={role}
        onChange={(e) => setRole(e.target.value as Role)}
        className="rounded bg-slate-800 border border-slate-600 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
      >
        {ROLES.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>

      <button
        type="submit"
        disabled={loading || !question.trim()}
        className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? 'Querying...' : 'Run'}
      </button>
    </form>
  );
}
