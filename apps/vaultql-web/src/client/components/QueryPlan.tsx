import { useStore } from '../store';

export function QueryPlan() {
  const phase = useStore((s) => s.phase);
  const plan = useStore((s) => s.plan);
  const confirmQuery = useStore((s) => s.confirmQuery);
  const resetPlan = useStore((s) => s.resetPlan);

  if (phase === 'planning') {
    return (
      <div className="glass rounded-2xl px-5 py-4">
        <p className="text-vault-muted text-sm">
          Analyzing your question<span className="loading-dots" />
        </p>
      </div>
    );
  }

  if (phase === 'executing') {
    return (
      <div className="glass rounded-2xl px-5 py-4">
        <p className="text-vault-muted text-sm">
          Generating SQL and executing<span className="loading-dots" />
        </p>
      </div>
    );
  }

  if (phase !== 'confirming' || !plan) return null;

  return (
    <div className="glass rounded-2xl px-6 py-5 space-y-4">
      {/* Interpretation */}
      <p className="text-vault-text text-sm leading-relaxed">
        {plan.interpretation}
      </p>

      {/* Tables */}
      <div>
        <p className="text-vault-dim text-xs uppercase tracking-widest mb-2">Tables</p>
        <div className="flex flex-wrap gap-1.5">
          {plan.tables.map((t) => (
            <span
              key={t}
              className="text-xs px-2.5 py-1 rounded-full bg-vault-accent/10 text-vault-accent border border-vault-accent/20"
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* Fields (show first 8, truncate) */}
      <div>
        <p className="text-vault-dim text-xs uppercase tracking-widest mb-2">Fields</p>
        <p className="text-vault-muted text-xs leading-relaxed">
          {plan.fields.slice(0, 8).join(' \u00b7 ')}
          {plan.fields.length > 8 && ` + ${plan.fields.length - 8} more`}
        </p>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3 pt-1">
        <button
          onClick={confirmQuery}
          className="bg-vault-accent hover:bg-vault-accent-hover text-white rounded-xl px-5 py-2 text-sm font-medium transition-all duration-200"
        >
          Generate SQL
        </button>
        <button
          onClick={resetPlan}
          className="text-vault-muted text-sm hover:text-vault-text transition-colors"
        >
          Cancel
        </button>
      </div>

      <p className="text-vault-dim text-xs">
        Edit your question above and press the arrow to refine this plan.
      </p>
    </div>
  );
}
