import { create } from 'zustand';

export type Role = 'aml_analyst' | 'cfo' | 'member_solutions';
export type Theme = 'dark' | 'light' | 'high-contrast';
export type QueryPhase = 'idle' | 'planning' | 'confirming' | 'executing';

export interface QueryResult {
  sql: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

export interface QueryPlan {
  domain: string;
  tables: string[];
  fields: string[];
  interpretation: string;
}

export interface HistoryEntry {
  question: string;
  role: Role;
  result: QueryResult;
}

interface AppState {
  question: string;
  role: Role;
  results: QueryResult | null;
  history: HistoryEntry[];
  loading: boolean;
  error: string | null;
  theme: Theme;
  phase: QueryPhase;
  plan: QueryPlan | null;

  setQuestion: (q: string) => void;
  setRole: (r: Role) => void;
  submitQuery: () => Promise<void>;
  planQuery: () => Promise<void>;
  confirmQuery: () => Promise<void>;
  resetPlan: () => void;
  clearResults: () => void;
  loadFromHistory: (entry: HistoryEntry) => void;
  setTheme: (t: Theme) => void;
  cycleTheme: () => void;
}

const initTheme = (): Theme => {
  const stored = localStorage.getItem('vaultql-theme');
  if (stored === 'dark' || stored === 'light' || stored === 'high-contrast') {
    return stored;
  }
  return 'dark';
};

const initialTheme = initTheme();
document.documentElement.setAttribute('data-theme', initialTheme);

export const useStore = create<AppState>((set, get) => ({
  question: '',
  role: 'aml_analyst',
  results: null,
  history: [],
  loading: false,
  error: null,
  theme: initialTheme,
  phase: 'idle',
  plan: null,

  setQuestion: (question) => set({ question }),
  setRole: (role) => set({ role }),

  submitQuery: async () => {
    const { question, role } = get();
    if (!question.trim()) return;

    set({ loading: true, error: null });

    try {
      const res = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, role }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        set({ error: data.error || `Request failed (${res.status})`, loading: false });
        return;
      }

      const result: QueryResult = {
        sql: data.sql,
        columns: data.columns,
        rows: data.rows,
        rowCount: data.rowCount,
      };

      set((state) => ({
        results: result,
        history: [{ question, role, result }, ...state.history],
        loading: false,
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Network error', loading: false });
    }
  },

  planQuery: async () => {
    const { question, role } = get();
    if (!question.trim()) return;

    set({ phase: 'planning', loading: true, error: null });

    try {
      const res = await fetch('/api/query/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, role }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        set({
          phase: 'idle',
          error: data.error || `Plan request failed (${res.status})`,
          loading: false,
        });
        return;
      }

      set({ phase: 'confirming', plan: data, loading: false });
    } catch (err) {
      set({
        phase: 'idle',
        error: err instanceof Error ? err.message : 'Network error',
        loading: false,
      });
    }
  },

  confirmQuery: async () => {
    const { question, role } = get();
    if (!question.trim()) return;

    set({ phase: 'executing', loading: true, error: null });

    try {
      const res = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, role }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        set({
          phase: 'idle',
          error: data.error || `Request failed (${res.status})`,
          loading: false,
        });
        return;
      }

      const result: QueryResult = {
        sql: data.sql,
        columns: data.columns,
        rows: data.rows,
        rowCount: data.rowCount,
      };

      set((state) => ({
        phase: 'idle',
        plan: null,
        results: result,
        history: [{ question, role, result }, ...state.history],
        loading: false,
      }));
    } catch (err) {
      set({
        phase: 'idle',
        error: err instanceof Error ? err.message : 'Network error',
        loading: false,
      });
    }
  },

  resetPlan: () => set({ phase: 'idle', plan: null }),

  clearResults: () => set({ results: null, error: null }),
  loadFromHistory: (entry) =>
    set({ question: entry.question, role: entry.role, results: entry.result, error: null }),

  setTheme: (t) => {
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('vaultql-theme', t);
    set({ theme: t });
  },

  cycleTheme: () => {
    const order: Theme[] = ['dark', 'light', 'high-contrast'];
    const current = get().theme;
    const next = order[(order.indexOf(current) + 1) % order.length];
    get().setTheme(next);
  },
}));
