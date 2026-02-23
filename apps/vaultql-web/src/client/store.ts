import { create } from 'zustand';

export type Role = 'aml_analyst' | 'cfo' | 'member_solutions';

export interface QueryResult {
  sql: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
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

  setQuestion: (q: string) => void;
  setRole: (r: Role) => void;
  submitQuery: () => Promise<void>;
  clearResults: () => void;
  loadFromHistory: (entry: HistoryEntry) => void;
}

export const useStore = create<AppState>((set, get) => ({
  question: '',
  role: 'aml_analyst',
  results: null,
  history: [],
  loading: false,
  error: null,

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

  clearResults: () => set({ results: null, error: null }),
  loadFromHistory: (entry) =>
    set({ question: entry.question, role: entry.role, results: entry.result, error: null }),
}));
