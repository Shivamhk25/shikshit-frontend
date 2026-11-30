import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '../../shell/AuthProvider';
import { createMyChildApi, pickChild, storeChildId, storedChildId, type MyChild, type MyChildApi } from './myChild';

export type MyChildrenState =
  | { phase: 'loading' }
  | { phase: 'error'; retry: () => void }
  | { phase: 'ready'; children: MyChild[]; selected: MyChild | null; select: (studentId: string) => void };

const ChildContext = createContext<{ state: MyChildrenState; api: MyChildApi } | null>(null);

/**
 * Loads GET /me/children once per sign-in and keeps the child the parent is looking at. The choice is remembered in
 * this browser (localStorage `shikshit.selectedChild`); a child no longer linked falls back to the first one.
 */
export function ChildProvider({ children, api: given }: { children: ReactNode; api?: MyChildApi }) {
  const { session } = useAuth();
  const api = useMemo(() => given ?? createMyChildApi(session), [given, session]);
  const [list, setList] = useState<MyChild[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(storedChildId);

  const load = useCallback(() => {
    setFailed(false);
    setList(null);
    api.children().then(setList, () => setFailed(true));
  }, [api]);
  useEffect(load, [load]);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    storeChildId(id);
  }, []);

  const state = useMemo<MyChildrenState>(() => {
    if (failed) return { phase: 'error', retry: load };
    if (!list) return { phase: 'loading' };
    return { phase: 'ready', children: list, selected: pickChild(list, selectedId), select };
  }, [failed, list, selectedId, select, load]);

  const value = useMemo(() => ({ state, api }), [state, api]);
  return <ChildContext.Provider value={value}>{children}</ChildContext.Provider>;
}

/** The parent's children and the selected one. Outside a provider it reports no children (staff screens, tests). */
// eslint-disable-next-line react-refresh/only-export-components
export function useMyChildren(): MyChildrenState {
  return useContext(ChildContext)?.state ?? { phase: 'ready', children: [], selected: null, select: () => {} };
}

// eslint-disable-next-line react-refresh/only-export-components
export function useMyChildApi(): MyChildApi {
  const v = useContext(ChildContext);
  if (!v) throw new Error('useMyChildApi must be used inside <ChildProvider>');
  return v.api;
}

/** True once the account is known to have at least one linked child. */
// eslint-disable-next-line react-refresh/only-export-components
export function useIsParent(): boolean {
  const s = useMyChildren();
  return s.phase === 'ready' && s.children.length > 0;
}
