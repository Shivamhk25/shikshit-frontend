import type { Access } from '@shikshit/shared/access';

/**
 * The class sections a person is limited to for a resource ("asg.assignments"), or null when they are not limited.
 * Mirrors the server: a tenant scope means the whole school; when every scope is "class_section:<id>", only those
 * sections. Anything else (no scopes reported, or other kinds) gives null, so nothing is hidden on a guess; the server
 * still refuses what the person may not use.
 */
export function sectionLimit(access: Pick<Access, 'scopesFor'>, resource: string): Set<string> | null {
  const scopes = access.scopesFor(resource);
  if (scopes.length === 0 || scopes.includes('tenant')) return null;
  const ids: string[] = [];
  for (const s of scopes) {
    if (!s.startsWith('class_section:')) return null;
    ids.push(s.slice('class_section:'.length));
  }
  return new Set(ids);
}
