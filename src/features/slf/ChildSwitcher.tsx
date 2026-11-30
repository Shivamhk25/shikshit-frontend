import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { useMyChildren } from './ChildProvider';

/** Header control for parents: which child the "My child" pages show. Hidden for accounts with no children and for students. */
export function ChildSwitcher() {
  const s = useMyChildren();
  const id = useId();
  if (s.phase !== 'ready' || s.audience !== 'parent' || !s.selected) return null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor={id} className="sr-only text-sm text-fg-muted sm:not-sr-only">
        Child
      </label>
      <span className="relative min-w-0">
        <select
          id={id}
          value={s.selected.studentId}
          onChange={(e) => s.select(e.target.value)}
          className="h-10 w-full max-w-[13rem] appearance-none truncate rounded-md border border-line bg-surface pl-3 pr-8 text-sm font-medium text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle sm:max-w-[16rem]"
        >
          {s.children.map((c) => (
            <option key={c.studentId} value={c.studentId}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted" />
      </span>
    </div>
  );
}
