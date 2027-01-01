import { Images } from 'lucide-react';
import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { joinList, splitList } from '../../crud/descriptor';
import { formatDate, formatDateTime } from '../adm/dates';
import { ClassIdsEditor } from './MessagingEditors';
import { orNull, text } from './messaging';

export interface Album {
  id: string;
  code: string;
  title: string;
  category: string | null;
  description: string | null;
  eventName: string | null;
  eventDate: string;
  endsOn: string | null;
  venue: string | null;
  audience: 'staff' | 'classes' | 'institute';
  tags: string[];
  classIds: string[];
  classNames: string[];
  photoCount: number;
  state: 'draft' | 'published';
  liveOn: string | null;
  createdByName: string | null;
}

export const AUDIENCE_OPTIONS = [
  { value: 'staff', label: 'Staff only' },
  { value: 'classes', label: 'Staff and the families of the classes it is about' },
  { value: 'institute', label: 'Everyone in the school' },
];
const STATES = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
];
const audienceLabel = (v: string) => AUDIENCE_OPTIONS.find((o) => o.value === v)?.label ?? v;
const stateLabel = (v: string) => STATES.find((o) => o.value === v)?.label ?? v;

/** Tags are typed as comma-separated words and sent as a list of at most 10, each up to 40 characters. */
export const parseTags = (v: string | number | boolean | undefined) => [...new Set(text(v).split(',').map((t) => t.trim()).filter(Boolean))];

/** Checks run before anything is sent; the server checks again. */
export function validateAlbum(v: FormValues): Record<string, string> {
  const out: Record<string, string> = {};
  if (text(v.endsOn) && text(v.eventDate) && text(v.endsOn) < text(v.eventDate)) out.endsOn = 'The last day cannot be before the event date.';
  if (text(v.audience) === 'classes' && splitList(v.classIds).length === 0) out.classIds = 'Choose at least one class.';
  const tags = parseTags(v.tags);
  if (tags.length > 10) out.tags = 'Use at most 10 tags.';
  else if (tags.some((t) => t.length > 40)) out.tags = 'Each tag can be at most 40 characters.';
  return out;
}

/**
 * COM-02 Albums: the staff side of school event photos. An album has an event, an audience (staff, the families of some
 * classes, or everyone) and a state; publishing makes it visible to its audience in the gallery (COM-01) where photos
 * are added and read. Families never use this screen.
 */
export const albumsDescriptor: CrudDescriptor<Album> = {
  singular: 'album',
  title: 'Albums',
  endpoint: '/albums',
  permissions: { view: 'com.albums.view', create: 'com.albums.create', edit: 'com.albums.edit', delete: 'com.albums.delete' },
  defaultSort: '-eventDate',
  searchPlaceholder: 'Search by title, event or tag',
  label: (r) => r.title,
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'title', label: 'Title', sort: 'title' },
    { key: 'eventDate', label: 'Event date', sort: 'eventDate', render: (r) => (r.endsOn ? `${formatDate(r.eventDate)} to ${formatDate(r.endsOn)}` : formatDate(r.eventDate)) },
    { key: 'photoCount', label: 'Photos', render: (r) => String(r.photoCount) },
    { key: 'audience', label: 'Who may see it', render: (r) => (r.audience === 'classes' && r.classNames.length ? `Classes: ${r.classNames.join(', ')}` : audienceLabel(r.audience).split(' and ')[0]) },
    { key: 'state', label: 'State', tone: (r) => (r.state === 'published' ? 'success' : 'neutral'), render: (r) => stateLabel(r.state) },
    { key: 'liveOn', label: 'Live on', render: (r) => (r.liveOn ? formatDateTime(r.liveOn) : '—') },
  ],
  fields: [
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 150 },
    { key: 'category', label: 'Category', kind: 'text', maxLength: 60, hint: 'For example Sports day.' },
    { key: 'description', label: 'Description', kind: 'textarea', maxLength: 1000 },
    { key: 'eventName', label: 'Event', kind: 'text', maxLength: 150 },
    { key: 'eventDate', label: 'Date', kind: 'date', required: true },
    { key: 'endsOn', label: 'Ends', kind: 'date', hint: 'Only for an event of several days.' },
    { key: 'venue', label: 'Venue', kind: 'text', maxLength: 150 },
    { key: 'audience', label: 'Who may see it', kind: 'select', required: true, defaultValue: 'staff', options: AUDIENCE_OPTIONS, hint: 'Applies once the album is published. Families see it in the gallery.' },
    { key: 'classIds', label: 'Classes this is about', kind: 'custom', required: true, editor: ClassIdsEditor, visible: (v) => text(v.audience) === 'classes' },
    { key: 'tags', label: 'Tags', kind: 'text', hint: 'Short labels separated by commas, at most 10.' },
    { key: 'state', label: 'State', kind: 'select', required: true, defaultValue: 'draft', options: STATES, hint: 'A draft is seen only by staff who manage albums.' },
  ],
  filters: [
    { key: 'state', label: 'State', kind: 'select', options: STATES },
    { key: 'audience', label: 'Who may see it', kind: 'select', options: AUDIENCE_OPTIONS.map((o) => ({ value: o.value, label: o.label.split(' and ')[0] })) },
    { key: 'classId', label: 'Class', kind: 'select', remote: { endpoint: '/classes', value: 'id', label: 'name' } },
    { key: 'from', label: 'Event from', kind: 'date' },
    { key: 'to', label: 'Event to', kind: 'date' },
  ],
  rowLinks: [{ key: 'photos', label: 'Photos', permission: 'com.gallery.view', icon: Images, href: (r) => `/gallery/${encodeURIComponent(r.id)}` }],
  detail: (r) => [
    { label: 'Code', value: r.code },
    { label: 'Title', value: r.title },
    { label: 'Category', value: r.category ?? '—' },
    { label: 'Event', value: r.eventName ?? '—' },
    { label: 'Date', value: r.endsOn ? `${formatDate(r.eventDate)} to ${formatDate(r.endsOn)}` : formatDate(r.eventDate) },
    { label: 'Venue', value: r.venue ?? '—' },
    { label: 'Who may see it', value: audienceLabel(r.audience) },
    { label: 'Classes', value: r.classNames.length ? r.classNames.join(', ') : '—' },
    { label: 'Tags', value: r.tags.length ? r.tags.join(', ') : '—' },
    { label: 'Photos', value: String(r.photoCount) },
    { label: 'State', value: stateLabel(r.state) },
    { label: 'Added by', value: r.createdByName ?? '—' },
  ],
  toForm: (r): FormValues => ({
    title: r.title, category: r.category ?? '', description: r.description ?? '', eventName: r.eventName ?? '', eventDate: r.eventDate, endsOn: r.endsOn ?? '', venue: r.venue ?? '',
    audience: r.audience, classIds: joinList(r.classIds), tags: r.tags.join(', '), state: r.state,
  }),
  toInput: (v) => ({
    title: text(v.title), category: orNull(v.category), description: orNull(v.description), eventName: orNull(v.eventName), eventDate: text(v.eventDate), endsOn: orNull(v.endsOn), venue: orNull(v.venue),
    audience: text(v.audience) || 'staff', tags: parseTags(v.tags), classIds: text(v.audience) === 'classes' ? splitList(v.classIds) : [], state: text(v.state) || 'draft',
  }),
  validate: validateAlbum,
};
