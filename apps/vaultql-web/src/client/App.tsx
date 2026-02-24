import { QueryBar } from './components/QueryBar';
import { QueryHistory } from './components/QueryHistory';
import { QueryPlan } from './components/QueryPlan';
import { SQLPreview } from './components/SQLPreview';
import { ResultsTable } from './components/ResultsTable';
import { VaultLogo } from './components/VaultLogo';
import { useStore } from './store';
import type { Role } from './store';

const themeLabel: Record<string, string> = {
  dark: 'Dark',
  light: 'Light',
  'high-contrast': 'Synth',
};

const ROLE_DISPLAY: Record<Role, string> = {
  aml_analyst: 'AML Analyst',
  cfo: 'CFO',
  member_solutions: 'Member Solutions',
};

export function App() {
  const error = useStore((s) => s.error);
  const theme = useStore((s) => s.theme);
  const cycleTheme = useStore((s) => s.cycleTheme);
  const role = useStore((s) => s.role);
  const setRole = useStore((s) => s.setRole);

  return (
    <div className="flex flex-col h-screen bg-vault-base text-vault-text">
      {/* Top bar */}
      <header className="h-14 flex-shrink-0 glass flex items-center justify-between px-5">
        <div className="flex items-center gap-3">
          <VaultLogo />
          <span style={{ fontFamily: "'Space Grotesk', sans-serif" }} className="text-lg font-medium tracking-tight">
            <span className="text-vault-text">Vault</span>
            <span className="text-vault-accent">QL</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="bg-transparent text-vault-muted text-xs border border-vault-border rounded-lg px-3 py-1.5 cursor-pointer hover:text-vault-text transition-colors focus:outline-none focus:border-vault-accent appearance-none"
            style={{ backgroundImage: 'none' }}
          >
            {(Object.keys(ROLE_DISPLAY) as Role[]).map((r) => (
              <option key={r} value={r} className="bg-vault-elevated text-vault-text">
                {ROLE_DISPLAY[r]}
              </option>
            ))}
          </select>
          <button
            onClick={cycleTheme}
            className="text-vault-muted text-xs hover:text-vault-text transition-colors border border-vault-border rounded-lg px-3 py-1.5"
          >
            {themeLabel[theme]}
          </button>
          <span className="text-vault-dim text-2xs">v0.1</span>
        </div>
      </header>

      {/* Body: sidebar + main */}
      <div className="flex flex-1 min-h-0">
        {/* Left sidebar */}
        <aside className="w-64 flex-shrink-0 glass rounded-2xl m-3 ml-3 mr-0 flex flex-col overflow-y-auto">
          <QueryHistory />
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-3xl w-full mx-auto px-8">
            <div className="pt-12 pb-6">
              <QueryBar />
            </div>

            <div className="space-y-5">
              <QueryPlan />
            </div>

            {error && (
              <div className="mb-6 pl-4 border-l-2 border-vault-accent/40 py-2">
                <p className="text-vault-accent text-sm leading-relaxed">
                  {error}
                </p>
              </div>
            )}

            <div className="space-y-5 pb-12">
              <SQLPreview />
              <ResultsTable />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
