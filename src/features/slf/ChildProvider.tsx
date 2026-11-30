import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '../../shell/AuthProvider';
import { createMyChildApi, pickChild, storeChildId, storedChildId, type Audience, type MyChild, type MyChildApi } from './myChild';

export type MyChildrenState =
  | { phase: 'loading' }
  | { phase: 'error'; retry: () => void }
  | { phase: 'ready'; audience: Audience | null; children: MyChild[]; selected: MyChild | null; select: (studentId: string) => void };

const ChildContext = createContext<{ state: MyChildrenState; api: MyChildApi } | null>(null);

const noop = () => {};

/**
 * The one answer to "which student are the self-service pages showing".
 *
 * A student account (`self`, from `/me/access`) gets itself as the only, fixed child and /me/children is never asked.
 * Any other account loads GET /me/children once per sign-in and keeps the child the parent is looking at; the choice is
 * remembered in this browser (localStorage `shikshit.selectedChild`) and a child no longer linked falls back to the
 * first one. Until `known` is true (the access payload is still loading) nothing is fetched.
 */
export function ChildProvider({
  children,
  api: given,
  self = null,
  known = true,
}: {
  children: ReactNode;
  api?: MyChildApi;
  self?: { studentId: string; name: string } | null;
  known?: boolean;
}) {
  const { session } = useAuth();
  const api = useMemo(() => given ?? createMyChildApi(session), [given, session]);
  const [list, setList] = useState<MyChild[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(storedChildId);
  const selfId = self?.studentId ?? null;
  const selfName = self?.name ?? '';
  const asParent = known && !selfId;

  const load = useCallback(() => {
    setFailed(false);
    setList(null);
    if (asParent) api.children().then(setList, () => setFailed(true));
  }, [api, asParent]);
  useEffect(load, [load]);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    storeChildId(id);
  }, []);

  const state = useMemo<MyChildrenState>(() => {
    if (selfId) {
      const me: MyChild = { studentId: selfId, name: selfName, registrationCode: '', relation: 'other' };
      return { phase: 'ready', audience: 'student', children: [me], selected: me, select: noop };
    }
    if (failed) return { phase: 'error', retry: load };
    if (!list) return { phase: 'loading' };
    return { phase: 'ready', audience: list.length > 0 ? 'parent' : null, children: list, selected: pickChild(list, selectedId), select };
  }, [selfId, selfName, failed, list, selectedId, select, load]);

  const value = useMemo(() => ({ state, api }), [state, api]);
  return <ChildContext.Provider value={value}>{children}</ChildContext.Provider>;
}

/** The parent's children and the selected one. Outside a provider it reports no children (staff screens, tests). */
// eslint-disable-next-line react-refresh/only-export-components
export function useMyChildren(): MyChildrenState {
  return useContext(ChildContext)?.state ?? { phase: 'ready', audience: null, children: [], selected: null, select: noop };
}

// eslint-disable-next-line react-refresh/only-export-components
export function useMyChildApi(): MyChildApi {
  const v = useContext(ChildContext);
  if (!v) throw new Error('useMyChildApi must be used inside <ChildProvider>');
  return v.api;
}

/** 'parent' once the account is known to have a linked child, 'student' for a student account, otherwise null. */
// eslint-disable-next-line react-refresh/only-export-components
export function useAudience(): Audience | null {
  const s = useMyChildren();
  return s.phase === 'ready' ? s.audience : null;
}

/** True once the account is known to have at least one linked child. */
// eslint-disable-next-line react-refresh/only-export-components
export function useIsParent(): boolean {
  return useAudience() === 'parent';
}
