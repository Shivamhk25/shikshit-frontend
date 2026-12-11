import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Circle, Eye, LogOut, Menu, Search, X } from 'lucide-react';
import { toast, Toaster } from 'sonner';
import { buildNavigation, type NavNode } from '@shikshit/shared/access';
import { appearanceFromBrand, type ThemeMode } from '@shikshit/shared/tokens';
import { createAppearanceApi, storedMode, storeMode } from '../features/iam/appearanceApi';
import { API_BASE } from './web-session';
import { Button, Logo, LogoMark, ThemeProvider, cx } from '../design-system';
import { useAccessState } from './AccessProvider';
import { useAuth } from './AuthProvider';
import { CommandPalette } from './CommandPalette';
import { createNotificationsApi } from '../features/notifications/notificationsApi';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { NAV_ICONS } from './navIcons';
import { registry } from './registry';
import { ChildProvider, useAudience } from '../features/slf/ChildProvider';
import { ChildSwitcher } from '../features/slf/ChildSwitcher';
import { MY_CHILD_PATH, selfStudent, withParentScreens } from '../features/slf/myChild';
import { MY_PROFILE_PATH } from '../features/stf/profile';

const CLIENT = { name: 'web', version: '0.1.0' } as const;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?';
}

function NavItems({ nodes, depth = 0 }: { nodes: NavNode[]; depth?: number }) {
  return (
    <ul className={cx('space-y-0.5', depth > 0 && 'mt-0.5')}>
      {nodes.map((n) => {
        const Icon = NAV_ICONS[n.screenId] ?? Circle;
        return (
          <li key={n.screenId}>
            {n.target ? (
              <NavLink
                to={n.target}
                end={n.target === '/' || n.target === MY_CHILD_PATH}
                className={({ isActive }) =>
                  cx(
                    'group relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors duration-150',
                    isActive ? 'bg-white/10 font-medium text-white' : 'text-white/65 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span aria-hidden="true" className={cx('absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand-gold transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} />
                    <Icon aria-hidden="true" className={cx('size-4 shrink-0', isActive ? 'text-brand-gold-soft' : 'text-white/45 group-hover:text-white/75')} />
                    <span className="truncate">{n.label}</span>
                  </>
                )}
              </NavLink>
            ) : (
              <span className="mt-5 block px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">{n.label}</span>
            )}
            {n.children.length > 0 ? <NavItems nodes={n.children} depth={depth + 1} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** The server refuses approvals in a read-only support visit, so the menu does not offer them there. */
function withoutVisitScreens(nodes: NavNode[], visit: boolean): NavNode[] {
  return visit ? nodes.filter((n) => n.screenId !== 'approvals').map((n) => ({ ...n, children: withoutVisitScreens(n.children, visit) })) : nodes;
}

function Hint({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="top" sideOffset={6} className="z-50 rounded-md bg-brand-ink-deep px-2.5 py-1.5 text-xs font-medium text-white shadow-card">
          {label}
          <Tooltip.Arrow className="fill-brand-ink-deep" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function Sidebar({ nav, tenantName, userName, profilePath, onSignOut, onSearch }: { nav: NavNode[]; tenantName: string; userName: string; /** STF-02: staff open "My profile" from their name. */ profilePath: string | null; onSignOut: () => void; onSearch: () => void }) {
  return (
    <div className="flex h-full flex-col bg-brand-ink text-white" style={{ backgroundImage: 'radial-gradient(140% 50% at 0% 0%, rgba(184,147,90,0.10), transparent 60%)' }}>
      <div className="px-5 pb-6 pt-6">
        <Logo tone="light" size={32} />
        <p className="mt-4 truncate border-t border-white/10 pt-4 text-xs font-medium uppercase tracking-[0.12em] text-white/50">{tenantName}</p>
      </div>
      <div className="px-3 pb-4">
        <button type="button" onClick={onSearch} className="flex h-9 w-full items-center gap-2.5 rounded-md border border-white/10 bg-white/5 px-3 text-sm text-white/55 transition-colors hover:border-white/20 hover:text-white/80">
          <Search aria-hidden="true" className="size-4" />
          <span className="flex-1 text-left">Go to a page</span>
          <kbd className="rounded border border-white/15 px-1.5 text-[11px] text-white/45">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
      </div>
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 pb-6">
        <NavItems nodes={nav} />
      </nav>
      <div className="flex items-center gap-3 border-t border-white/10 px-4 py-4">
        {profilePath ? (
          <Link to={profilePath} className="-m-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-md p-1.5 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            <UserBadge userName={userName} detail="My profile" />
          </Link>
        ) : (
          <UserBadge userName={userName} detail="Signed in" />
        )}
        <Hint label="Sign out">
          <button type="button" onClick={onSignOut} className="flex size-9 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white" aria-label="Sign out">
            <LogOut aria-hidden="true" className="size-4" />
          </button>
        </Hint>
      </div>
    </div>
  );
}

function UserBadge({ userName, detail }: { userName: string; detail: string }) {
  return (
    <>
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-gold-soft text-xs font-semibold text-brand-ink-deep">
        {initials(userName)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{userName}</span>
        <span className="block truncate text-xs text-white/50">{detail}</span>
      </span>
    </>
  );
}

/** Shown on every screen during a read-only support visit (SAD-05): who is visiting, why, and until when. */
function VisitBanner({ visit, onEnd }: { visit: { by: string; reason: string; expiresAt: string }; onEnd: () => void }) {
  const until = new Date(visit.expiresAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-warning-line bg-warning-bg px-4 py-2.5 text-sm text-fg sm:px-8">
      <span className="flex flex-1 items-center gap-2 font-semibold text-warning sm:flex-none">
        <Eye aria-hidden="true" className="size-4" />
        Read-only support visit
      </span>
      <span className="order-last w-full text-fg-muted sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
        <span className="font-medium text-fg">{visit.by}</span> from Shikshit · “{visit.reason}” · ends at {until}. Nothing can be changed, and every page viewed is recorded for the school.
      </span>
      <Button size="sm" variant="secondary" onClick={onEnd}>
        End visit
      </Button>
    </div>
  );
}

/**
 * Sign-in gate and layout. Navigation comes from the server's access payload, filtered by what this build can render,
 * plus the self-service screens (SLF-01, SLF-03), which the server menu does not list: "My child" for accounts linked
 * to a child, "Me" for a student account (which sees its own record through the same pages).
 */
export function AppShell() {
  const access = useAccessState();
  const self = access.phase === 'ready' ? selfStudent(access.payload.user) : null;
  return (
    <ChildProvider known={access.phase === 'ready'} self={self}>
      <Layout />
    </ChildProvider>
  );
}

function Layout() {
  const access = useAccessState();
  const audience = useAudience();
  const isParent = audience === 'parent';
  const { signOut, session } = useAuth();
  const appearanceApi = useMemo(() => createAppearanceApi(session, API_BASE), [session]);
  const notificationsApi = useMemo(() => createNotificationsApi(session, API_BASE), [session]);
  const [themeChoice, setThemeChoice] = useState<ThemeMode>(storedMode);
  const ready = access.phase === 'ready';
  useEffect(() => {
    if (!ready) return;
    let live = true;
    appearanceApi.getPreferences().then(
      (p) => {
        if (!live) return;
        setThemeChoice(p.themeMode);
        storeMode(p.themeMode);
      },
      () => {
        /* keep this browser's last choice */
      },
    );
    return () => {
      live = false;
    };
  }, [ready, appearanceApi]);
  const saveThemeChoice = useCallback(
    (c: ThemeMode) => {
      setThemeChoice(c);
      storeMode(c);
      appearanceApi.setPreferences(c).catch(() => toast.error('Your choice is used here but could not be saved. Try again later.'));
    },
    [appearanceApi],
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const nav = useMemo(
    () =>
      access.phase === 'ready'
        ? withParentScreens(withoutVisitScreens(buildNavigation(access.access, access.payload.workspace.navigation, registry, CLIENT), Boolean(access.payload.visit)), audience, { fees: access.access.hasModule('fee') })
        : [],
    [access, audience],
  );

  if (access.phase === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-canvas" role="status">
        <Logo size={40} />
        <p className="text-sm text-fg-muted">Loading your workspace…</p>
      </div>
    );
  }
  if (access.phase === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-canvas px-6 text-center">
        <Logo size={40} />
        <p className="text-fg">We could not load your workspace.</p>
        <Button onClick={access.retry}>Try again</Button>
      </div>
    );
  }

  const { payload } = access;
  const tenantName = payload.tenant?.name ?? 'Shikshit';
  const sidebar = <Sidebar nav={nav} tenantName={tenantName} userName={payload.user.name} profilePath={access.access.can('stf.my_profile.view') ? MY_PROFILE_PATH : null} onSignOut={() => void signOut()} onSearch={() => setPaletteOpen(true)} />;
  return (
    <ThemeProvider {...appearanceFromBrand(payload.tenant?.brand)} initialChoice={themeChoice} onChoiceChange={saveThemeChoice}>
      <Tooltip.Provider delayDuration={300}>
        <div className="min-h-screen bg-canvas text-fg">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block print:hidden">{sidebar}</aside>
        {menuOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-overlay" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <div className="relative h-full w-72 max-w-[85%] shadow-float">{sidebar}</div>
          </div>
        ) : null}
        <div className="flex min-h-screen flex-col lg:pl-64 print:pl-0">
          {payload.visit ? <VisitBanner visit={payload.visit} onEnd={() => void signOut()} /> : null}
          <header className={cx('sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line-subtle bg-canvas/85 px-4 backdrop-blur-sm sm:px-8', payload.visit && 'lg:hidden', 'print:hidden')}>
            <button type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} className="flex size-9 items-center justify-center rounded-md text-fg-muted hover:bg-subtle hover:text-fg lg:hidden">
              {menuOpen ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
            </button>
            {/* A parent's child switcher needs the room on a phone, so the mark stands in for the full logo there. */}
            <span className="lg:hidden">{isParent ? <><LogoMark size={28} className="sm:hidden" /><Logo size={28} className="hidden sm:inline-flex" /></> : <Logo size={28} />}</span>
            <div className="ml-auto flex min-w-0 items-center gap-2">
              <ChildSwitcher />
              {/* A read-only support visit cannot read or change notifications (the server answers 403), so no bell there. */}
              <NotificationBell api={notificationsApi} enabled={!payload.visit} />
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8 lg:px-12 lg:py-12 print:max-w-none print:p-0">
            <Outlet />
          </main>
        </div>
        </div>
        <CommandPalette nav={nav} open={paletteOpen} onOpenChange={setPaletteOpen} onSignOut={() => void signOut()} />
        <Toaster position="bottom-right" toastOptions={{ classNames: { toast: '!rounded-lg !border !border-line-subtle !bg-surface !text-fg !shadow-float !font-sans', description: '!text-fg-muted' } }} />
      </Tooltip.Provider>
    </ThemeProvider>
  );
}
