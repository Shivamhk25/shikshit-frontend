import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { MyChildError, createMyChildApi, pickChild, selfStudent, withParentScreens, type MyChild } from './myChild';

const kids: MyChild[] = [
  { studentId: 's1', name: 'Kabir Mehta', registrationCode: 'STU-1', relation: 'mother' },
  { studentId: 's2', name: 'Meera Mehta', registrationCode: 'STU-2', relation: 'mother' },
];

function api(handler: (path: string) => Response) {
  const calls: string[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    calls.push(p + url.search);
    return handler(p);
  }) as typeof fetch;
  return { api: createMyChildApi(createWebSession(fetchFn)), calls, json };
}

describe('SLF-01 selected child and menu', () => {
  it('keeps the remembered child while it is linked, else the first, else none', () => {
    expect(pickChild(kids, 's2')?.studentId).toBe('s2');
    expect(pickChild(kids, 'gone')?.studentId).toBe('s1');
    expect(pickChild(kids, null)?.studentId).toBe('s1');
    expect(pickChild([], 's1')).toBeNull();
  });

  it('adds the My child group after Home only for parents', () => {
    const nav = [
      { screenId: 'home', label: 'Home', target: '/', children: [] },
      { screenId: 'profile', label: 'Profile', target: '/profile', children: [] },
    ];
    expect(withParentScreens(nav, null)).toBe(nav);
    const out = withParentScreens(nav, 'parent');
    expect(out.map((n) => n.screenId)).toEqual(['home', 'my_child_group', 'profile']);
    expect(out[1].children.map((n) => n.target)).toEqual(['/my-child', '/my-child/attendance', '/my-child/leave', '/my-child/diary', '/my-child/homework']);
    expect(out[1].children.map((n) => n.label)).toEqual(['Child profile', 'Attendance', 'Leave', 'Diary', 'Homework']);
    expect(withParentScreens([], 'parent')[0].screenId).toBe('my_child_group');
  });

  it('gives a student account a Me group with My profile and My attendance on the same pages', () => {
    const nav = [{ screenId: 'home', label: 'Home', target: '/', children: [] }];
    const out = withParentScreens(nav, 'student');
    expect(out.map((n) => n.label)).toEqual(['Home', 'Me']);
    expect(out[1].children.map((n) => [n.label, n.target])).toEqual([
      ['My profile', '/my-child'],
      ['My attendance', '/my-child/attendance'],
      ['My leave', '/my-child/leave'],
      ['My diary', '/my-child/diary'],
      ['My homework', '/my-child/homework'],
    ]);
  });

  it('reads the student record only from a student account with a student id', () => {
    const base = { id: 'u1', name: 'Aarav Shah', tier: 'tenant' as const };
    expect(selfStudent({ ...base, personType: 'student', studentId: 'st1' })).toEqual({ studentId: 'st1', name: 'Aarav Shah' });
    expect(selfStudent({ ...base, personType: 'student', studentId: null })).toBeNull();
    expect(selfStudent({ ...base, personType: 'guardian', studentId: 'st1' })).toBeNull();
    expect(selfStudent(base)).toBeNull();
  });
});

describe('SLF API client', () => {
  it('treats a 404 on /me/children as no children and keeps other failures', async () => {
    const a = api(() => new Response('{}', { status: 404 }));
    expect(await a.api.children()).toEqual([]);
    const b = api(() => new Response('{}', { status: 500 }));
    await expect(b.api.children()).rejects.toMatchObject({ status: 500 });
  });

  it('asks for the profile and calendar with escaped ids and reports 404 as such', async () => {
    const a = api((p) => (p.startsWith('/me/children/') ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ days: [] }), { status: 200 })));
    const err = await a.api.profile('a/b').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MyChildError);
    expect((err as MyChildError).status).toBe(404);
    await a.api.calendar('s1', '2026-03');
    expect(a.calls).toEqual(['/me/children/a%2Fb/profile', '/me/attendance-calendar?studentId=s1&month=2026-03']);
  });

  it('asks for the photo link with an escaped id, treats 404 as no photo and keeps other failures', async () => {
    const link = { url: 'https://files.example/p.jpg?sig=1', expiresAt: '2026-11-30T10:05:00Z' };
    const a = api(() => new Response(JSON.stringify(link), { status: 200 }));
    expect(await a.api.photo('a/b')).toEqual(link);
    expect(a.calls).toEqual(['/me/children/a%2Fb/photo']);
    expect(await api(() => new Response('{}', { status: 404 })).api.photo('s1')).toBeNull();
    await expect(api(() => new Response('{}', { status: 403 })).api.photo('s1')).rejects.toMatchObject({ status: 403 });
  });

  it('keeps a 403 apart from a 404 on both pages', async () => {
    const a = api(() => new Response('{}', { status: 403 }));
    await expect(a.api.profile('s1')).rejects.toMatchObject({ status: 403 });
    await expect(a.api.calendar('s1', '2026-03')).rejects.toMatchObject({ status: 403 });
  });
});
