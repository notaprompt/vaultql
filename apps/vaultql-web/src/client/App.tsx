import { QueryBar } from './components/QueryBar';
import { QueryHistory } from './components/QueryHistory';
import { SQLPreview } from './components/SQLPreview';
import { ResultsTable } from './components/ResultsTable';
import { VaultLogo } from './components/VaultLogo';
import { useStore } from './store';

const themeLabel: Record<string, string> = {
  dark: 'Dark',
  light: 'Light',
  'high-contrast': 'Synth',
};

export function App() {
  const error = useStore((s) => s.error);
  const theme = useStore((s) => s.theme);
  const cycleTheme = useStore((s) => s.cycleTheme);

  return (
    <div className="flex flex-col h-screen bg-vault-base text-vault-text">
      {/* Top bar */}
      <header className="h-14 flex-shrink-0 glass flex items-center justify-between px-5">
        <div className="flex items-center gap-3">
          <VaultLogo size={34} />
          <span className="font-display text-xl font-bold bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
            VaultQL
          </span>
        </div>

        <div className="flex items-center gap-3">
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
