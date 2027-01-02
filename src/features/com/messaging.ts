import { joinList, splitList, type ColumnDef, type FieldDef, type FilterDef, type FormValues, type Tone } from '../../crud/descriptor';
import { formatDateTime, fromLocalInput, toLocalInput } from '../adm/dates';
import { AudienceIdsEditor, CircularChannelsEditor, InstantMessageChannelsEditor } from './MessagingEditors';

/**
 * What circulars (COM-06) and instant messages (COM-04) share: the same audience, the same two channels and the same
 * draft, scheduled, sent life. The server does the delivery; the screens only choose and show.
 */
export type MessageStatus = 'draft' | 'scheduled' | 'sent';
export type AudienceKind = 'everyone' | 'roles' | 'class_sections';

export interface Message {
  id: string;
  title: string;
  body: string;
  sendAt: string | null;
  channels: string[];
  audienceKind: AudienceKind;
  audienceIds: string[];
  status: MessageStatus;
  sentAt: string | null;
  reachedCount: number;
}

export const AUDIENCES = [
  { value: 'everyone', label: 'Everyone with an account' },
  { value: 'roles', label: 'People with certain roles' },
  { value: 'class_sections', label: 'Families and students of class sections' },
];
export const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'sent', label: 'Sent' },
];
const CHANNEL_LABELS: Record<string, string> = { in_app: 'In the app', email: 'Email' };

export const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
export const orNull = (v: string | number | boolean | undefined) => text(v) || null;
const labelOf = (list: { value: string; label: string }[], v: string) => list.find((o) => o.value === v)?.label ?? v;
export const channelLabels = (codes: string[]) => (codes.length ? codes.map((c) => CHANNEL_LABELS[c] ?? c).join(', ') : '—');
export const statusLabel = (s: string) => labelOf(STATUSES, s);
export const statusTone = (s: MessageStatus): Tone => (s === 'sent' ? 'success' : s === 'scheduled' ? 'info' : 'neutral');
export const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** The "When" cell: the moment it went out, goes out, or is planned. */
export function whenText(m: Pick<Message, 'status' | 'sentAt' | 'sendAt'>): string {
  if (m.status === 'sent') return `Sent ${formatDateTime(m.sentAt)}`;
  if (m.status === 'scheduled') return `Goes out ${formatDateTime(m.sendAt)}`;
  return m.sendAt ? `Planned ${formatDateTime(m.sendAt)}` : 'Not sent yet';
}

/** Who the message is for, in words (names of roles and class sections are not on the message, only how many). */
export function audienceText(m: Pick<Message, 'audienceKind' | 'audienceIds'>): string {
  const n = m.audienceIds.length;
  if (m.audienceKind === 'roles') return `${n} ${n === 1 ? 'role' : 'roles'}`;
  if (m.audienceKind === 'class_sections') return `${n} class ${n === 1 ? 'section' : 'sections'}`;
  return 'Everyone with an account';
}

export const channelsColumn = (): ColumnDef<Message> => ({ key: 'channels', label: 'Goes by', render: (r) => channelLabels(r.channels) });
export const whenColumn = (): ColumnDef<Message> => ({ key: 'sendAt', label: 'When', sort: 'sendAt', render: whenText });
export const statusColumn = (): ColumnDef<Message> => ({ key: 'status', label: 'Status', sort: 'status', tone: (r) => statusTone(r.status), render: (r) => statusLabel(r.status) });
export const reachedColumn = (): ColumnDef<Message> => ({ key: 'reachedCount', label: 'Reached', render: (r) => (r.status === 'sent' ? String(r.reachedCount) : '—') });
export const statusFilter = (): FilterDef => ({ key: 'status', label: 'Status', kind: 'select', options: STATUSES });

/** The three fields every message form ends with: when, how it goes and who it is for. */
export function deliveryFields(endpoint: string): FieldDef[] {
  return [
    { key: 'sendAt', label: 'Send it at', kind: 'datetime', hint: 'India time. Leave empty to send as soon as you publish; a later time schedules it.' },
    { key: 'channels', label: 'How should it go?', kind: 'custom', editor: endpoint === '/circulars' ? CircularChannelsEditor : InstantMessageChannelsEditor, defaultValue: 'in_app', hint: 'The app is always available. Email needs the school’s mail server to be set up.' },
    { key: 'audienceKind', label: 'Who is this for?', kind: 'select', required: true, defaultValue: 'everyone', options: AUDIENCES },
    { key: 'audienceIds', label: 'Choose who', kind: 'custom', editor: AudienceIdsEditor, visible: (v) => text(v.audienceKind) !== 'everyone' },
  ];
}

/** The delivery part of a stored row as form values, and back as the request body. */
export const deliveryToForm = (r: Message): FormValues => ({ sendAt: toLocalInput(r.sendAt), channels: joinList(r.channels), audienceKind: r.audienceKind, audienceIds: joinList(r.audienceIds) });
export function deliveryToInput(v: FormValues) {
  const kind = text(v.audienceKind);
  return { sendAt: fromLocalInput(text(v.sendAt)), channels: splitList(v.channels), audienceKind: kind, audienceIds: kind === 'everyone' ? [] : splitList(v.audienceIds) };
}

/** Checks the form before anything is sent; the server checks again. */
export function validateDelivery(v: FormValues): Record<string, string> {
  const out: Record<string, string> = {};
  if (splitList(v.channels).length === 0) out.channels = 'Choose at least one way for it to go.';
  const kind = text(v.audienceKind);
  if (kind === 'roles' && splitList(v.audienceIds).length === 0) out.audienceIds = 'Choose at least one role.';
  if (kind === 'class_sections' && splitList(v.audienceIds).length === 0) out.audienceIds = 'Choose at least one class section.';
  if (splitList(v.audienceIds).length > 200) out.audienceIds = 'Choose at most 200.';
  return out;
}

/** Plain words for the server's conflict codes. */
export const CONFLICTS = {
  not_draft: 'Only a draft can be changed or sent. This one has already been scheduled or sent.',
  already_sent: 'This has already been sent, so it cannot be changed or deleted.',
  // The server answers 404 for a notice the caller may not touch: a teacher changes and sends only the notices they wrote.
  // The API does not say who wrote a notice, so the actions stay visible and this explains the refusal.
  not_found: 'This notice is not available to you. Teachers can change, send and delete only the notices they wrote, and it may also have been removed.',
  channel_unavailable: 'Email is not set up for this school yet. Choose the app only, or ask your administrator to set up mail.',
};
