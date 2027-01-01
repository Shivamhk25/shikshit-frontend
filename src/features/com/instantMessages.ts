import { Send } from 'lucide-react';
import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { formatDateTime } from '../adm/dates';
import { CONFLICTS, audienceText, channelLabels, channelsColumn, deliveryFields, deliveryToForm, deliveryToInput, people, reachedColumn, statusColumn, statusFilter, statusLabel, text, validateDelivery, whenColumn, whenText, type Message } from './messaging';

export type InstantMessage = Message;

/** The headline is optional, so a message is named by its headline or else the start of its text. */
const nameOf = (r: InstantMessage) => r.title || (r.body.length > 40 ? `${r.body.slice(0, 40)}…` : r.body);

/**
 * COM-04 Instant messages: a short message (up to 1000 characters) sent at once, or later, to everyone, to holders of
 * some roles, or to the families and students of some class sections. Same life as a circular: a draft can be edited
 * and sent; a scheduled or sent message is read-only here and a sent one cannot be deleted. There is no template
 * picker yet because the API has no templates endpoint.
 */
export const instantMessagesDescriptor: CrudDescriptor<InstantMessage> = {
  singular: 'message',
  title: 'Instant messages',
  plural: 'instant messages',
  endpoint: '/instant-messages',
  permissions: { view: 'com.instant_messages.view', create: 'com.instant_messages.create', edit: 'com.instant_messages.edit', delete: 'com.instant_messages.delete' },
  defaultSort: '-createdAt',
  searchPlaceholder: 'Search by headline or message',
  label: nameOf,
  canEditRow: (r) => r.status === 'draft',
  canDeleteRow: (r) => r.status !== 'sent',
  columns: [{ key: 'body', label: 'Message', render: (r) => nameOf(r) }, channelsColumn(), whenColumn(), statusColumn(), reachedColumn()],
  fields: [
    { key: 'title', label: 'Headline', kind: 'text', maxLength: 120, hint: 'Optional. Notifications and emails say “New message” when empty.' },
    { key: 'body', label: 'Message', kind: 'textarea', required: true, maxLength: 1000 },
    ...deliveryFields('/instant-messages'),
  ],
  filters: [statusFilter()],
  detail: (r) => [
    { label: 'Headline', value: r.title || '—' },
    { label: 'Message', value: r.body },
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
      permission: 'com.instant_messages.edit',
      visible: (r) => r.status === 'draft',
      endpoint: (r) => `/instant-messages/${encodeURIComponent(r.id)}/publish`,
      confirm: (r) => ({
        title: `Send “${nameOf(r)}”?`,
        body: `It goes out ${r.sendAt && Date.parse(r.sendAt) > Date.now() ? `at ${formatDateTime(r.sendAt)}` : 'now'} to ${audienceText(r).toLowerCase()}, by ${channelLabels(r.channels).toLowerCase()}. After that it cannot be changed or deleted.`,
      }),
      success: (res) => (res.status === 'scheduled' ? `Message scheduled for ${formatDateTime(String(res.sendAt ?? ''))}.` : `Message sent to ${people(Number(res.reachedCount ?? 0))}.`),
    },
  ],
  toForm: (r): FormValues => ({ title: r.title, body: r.body, ...deliveryToForm(r) }),
  toInput: (v) => ({ title: text(v.title), body: text(v.body), ...deliveryToInput(v) }),
  validate: validateDelivery,
  errorMessages: CONFLICTS,
};
