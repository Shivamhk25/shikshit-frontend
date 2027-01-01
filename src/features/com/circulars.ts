import { Send } from 'lucide-react';
import type { CrudDescriptor, FormValues, Tone } from '../../crud/descriptor';
import { formatDateTime } from '../adm/dates';
import { CONFLICTS, audienceText, channelLabels, channelsColumn, deliveryFields, deliveryToForm, deliveryToInput, orNull, people, reachedColumn, statusColumn, statusFilter, statusLabel, text, validateDelivery, whenColumn, whenText, type Message } from './messaging';

export type Importance = 'normal' | 'important' | 'urgent';
export interface Circular extends Message {
  summary: string | null;
  importance: Importance;
}

export const IMPORTANCE = [
  { value: 'normal', label: 'Normal' },
  { value: 'important', label: 'Important' },
  { value: 'urgent', label: 'Urgent' },
];
const importanceLabel = (v: string) => IMPORTANCE.find((o) => o.value === v)?.label ?? v;
const importanceTone = (v: Importance): Tone => (v === 'urgent' ? 'danger' : v === 'important' ? 'warning' : 'neutral');

/**
 * COM-06 Circulars: a notice written once and sent to everyone, to holders of some roles, or to the families and
 * students of some class sections. A draft can be edited and sent ("Send"); sending now, or scheduling when the time
 * is still ahead, is the server's decision. A circular that is scheduled or sent is read-only here, and a sent one
 * cannot be deleted. Parents and students read circulars in their inbox, not on this screen.
 */
export const circularsDescriptor: CrudDescriptor<Circular> = {
  singular: 'circular',
  title: 'Circulars',
  endpoint: '/circulars',
  permissions: { view: 'com.circulars.view', create: 'com.circulars.create', edit: 'com.circulars.edit', delete: 'com.circulars.delete' },
  defaultSort: '-createdAt',
  searchPlaceholder: 'Search by title or notice',
  label: (r) => r.title,
  canEditRow: (r) => r.status === 'draft',
  canDeleteRow: (r) => r.status !== 'sent',
  columns: [
    { key: 'title', label: 'Circular', sort: 'title' },
    { key: 'importance', label: 'How loud', sort: 'importance', tone: (r) => importanceTone(r.importance), render: (r) => importanceLabel(r.importance) },
    channelsColumn(),
    whenColumn(),
    statusColumn(),
    reachedColumn(),
  ],
  fields: [
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 120 },
    { key: 'body', label: 'The notice', kind: 'textarea', required: true, maxLength: 5000 },
    { key: 'summary', label: 'One-line summary', kind: 'text', maxLength: 200, hint: 'Shown in lists and notifications. When empty, the start of the notice is used.' },
    { key: 'importance', label: 'How loud', kind: 'select', required: true, defaultValue: 'normal', options: IMPORTANCE },
    ...deliveryFields('/circulars'),
  ],
  filters: [statusFilter(), { key: 'importance', label: 'How loud', kind: 'select', options: IMPORTANCE }],
  detail: (r) => [
    { label: 'Title', value: r.title },
    { label: 'The notice', value: r.body },
    { label: 'Summary', value: r.summary ?? '—' },
    { label: 'How loud', value: importanceLabel(r.importance) },
    { label: 'Goes by', value: channelLabels(r.channels) },
    { label: 'For', value: audienceText(r) },
    { label: 'Status', value: statusLabel(r.status) },
    { label: 'When', value: whenText(r) },
    { label: 'Reached', value: r.status === 'sent' ? people(r.reachedCount) : '—' },
  ],
  rowActions: [
    {
      key: 'publish',
      label: 'Send',
      icon: Send,
      permission: 'com.circulars.edit',
      visible: (r) => r.status === 'draft',
      endpoint: (r) => `/circulars/${encodeURIComponent(r.id)}/publish`,
      confirm: (r) => ({
        title: `Send “${r.title}”?`,
        body: `It goes out ${r.sendAt && Date.parse(r.sendAt) > Date.now() ? `at ${formatDateTime(r.sendAt)}` : 'now'} to ${audienceText(r).toLowerCase()}, by ${channelLabels(r.channels).toLowerCase()}. After that it cannot be changed or deleted.`,
      }),
      success: (res) => (res.status === 'scheduled' ? `Circular scheduled for ${formatDateTime(String(res.sendAt ?? ''))}.` : `Circular sent to ${people(Number(res.reachedCount ?? 0))}.`),
    },
  ],
  toForm: (r): FormValues => ({ title: r.title, body: r.body, summary: r.summary ?? '', importance: r.importance, ...deliveryToForm(r) }),
  toInput: (v) => ({ title: text(v.title), body: text(v.body), summary: orNull(v.summary), importance: text(v.importance) || 'normal', ...deliveryToInput(v) }),
  validate: validateDelivery,
  errorMessages: CONFLICTS,
};
