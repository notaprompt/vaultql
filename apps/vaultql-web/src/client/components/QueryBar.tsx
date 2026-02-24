import { useStore } from '../store';

export function QueryBar() {
  const question = useStore((s) => s.question);
  const loading = useStore((s) => s.loading);
  const phase = useStore((s) => s.phase);
  const setQuestion = useStore((s) => s.setQuestion);
  const planQuery = useStore((s) => s.planQuery);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phase === 'idle' || phase === 'confirming') {
      planQuery();
    }
  };

  const isPlanning = phase === 'planning';
  const canSubmit = !loading && question.trim().length > 0;

  return (
    <form onSubmit={handleSubmit}>
      {/* Input container -- glass card with input + inline arrow button */}
      <div
        className={[
          'glass rounded-2xl flex items-center transition-all duration-200',
          isPlanning
            ? 'query-loading-border'
            : 'focus-within:border-vault-accent focus-within:shadow-[0_0_0_3px_var(--vq-accent-glow)]',
        ].join(' ')}
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question about your data..."
          disabled={isPlanning || phase === 'executing'}
          className="flex-1 bg-transparent text-lg text-vault-text placeholder-vault-dim px-5 py-4 rounded-2xl focus:outline-none disabled:opacity-60"
        />

        <div className="pr-2.5 flex-shrink-0">
          <button
            type="submit"
            disabled={!canSubmit}
            className={[
              'glass rounded-xl w-11 h-11 flex items-center justify-center transition-all duration-200',
              'hover:bg-vault-accent/10 disabled:opacity-40 disabled:cursor-not-allowed',
              isPlanning ? 'animate-pulse' : '',
            ].join(' ')}
            aria-label="Plan query"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-4.5 h-4.5 text-vault-accent"
            >
              <path
                d="M3.5 9H14.5M14.5 9L9.5 4M14.5 9L9.5 14"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

    </form>
  );
}
