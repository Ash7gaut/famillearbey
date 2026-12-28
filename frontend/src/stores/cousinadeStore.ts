import { create } from 'zustand';
import { api } from '../services/api';
import type { CousinadeDetail, CousinadeSummary } from '../types/cousinade';

type WriteMethod = 'post' | 'put' | 'patch' | 'delete';

interface CousinadeState {
  list: CousinadeSummary[];
  detail: CousinadeDetail | null;
  loading: boolean;
  error: string | null;

  fetchList: () => Promise<void>;
  fetchDetail: (id: string) => Promise<void>;
  createCousinade: (fields: Record<string, unknown>) => Promise<CousinadeDetail>;
  deleteCousinade: (id: string) => Promise<void>;
  /** Écriture sur la cousinade affichée : `path` est relatif à `/cousinades/:id`. */
  write: (method: WriteMethod, path: string, body?: unknown) => Promise<void>;
}

export const useCousinadeStore = create<CousinadeState>((set, get) => ({
  list: [],
  detail: null,
  loading: false,
  error: null,

  fetchList: async () => {
    set({ loading: get().list.length === 0, error: null });
    try {
      const list = await api.get<CousinadeSummary[]>('/cousinades');
      set({ list, loading: false });
    } catch (err) {
      set({ error: (err as Error).message, loading: false });
    }
  },

  fetchDetail: async (id) => {
    const cached = get().detail?.id === id;
    set({ loading: !cached, error: null, ...(cached ? {} : { detail: null }) });
    try {
      const detail = await api.get<CousinadeDetail>(`/cousinades/${id}`);
      set({ detail, loading: false });
    } catch (err) {
      set({ error: (err as Error).message, loading: false });
    }
  },

  createCousinade: async (fields) => {
    const detail = await api.post<CousinadeDetail>('/cousinades', fields);
    set({ detail });
    return detail;
  },

  deleteCousinade: async (id) => {
    await api.delete(`/cousinades/${id}`);
    set({ list: get().list.filter((c) => c.id !== id), detail: null });
  },

  write: async (method, path, body) => {
    const id = get().detail?.id;
    if (!id) return;
    const url = `/cousinades/${id}${path}`;
    const detail =
      method === 'delete'
        ? await api.delete<CousinadeDetail>(url)
        : method === 'patch'
          ? await api.patch<CousinadeDetail>(url, body)
          : await api[method]<CousinadeDetail>(url, body);
    if (get().detail?.id === id) set({ detail });
  },
}));
