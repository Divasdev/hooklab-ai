import { Mail, Pencil, Phone, UserPlus } from 'lucide-react';
import { useCallback, useState, type FormEvent } from 'react';

import type { Deals } from '../../hooks/useDeals';
import { dealLimits, type Deal, type DealContact } from '../../types/deals';
import { createId } from '../../utils/localStore';
import {
  dangerButton,
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  textArea,
  textLink,
} from '../styles';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

const isEmail = (text: string): boolean =>
  /^[^\s@,;:<>"?&]+@[^\s@,;:<>"?&]+\.[^\s@,;:<>"?&]+$/.test(text);

function ContactDialog({
  contact,
  otherDeals,
  onSave,
  onRemove,
  onClose,
}: {
  contact?: DealContact;
  /** How many more deals have this contact. */
  otherDeals: number;
  onSave: (contact: DealContact) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<DealContact>(
    () =>
      contact ?? {
        id: createId(),
        ...{ name: '', role: '', email: '', phone: '', notes: '' },
      },
  );
  const [checked, setChecked] = useState(false);
  const set = (change: Partial<DealContact>): void =>
    setDraft((current) => ({ ...current, ...change }));
  const nameProblem = draft.name.trim() ? '' : 'Who is it?';
  const emailProblem =
    !draft.email.trim() || isEmail(draft.email.trim())
      ? ''
      : 'That is not an email address.';

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setChecked(true);
    if (nameProblem || emailProblem) return;
    onSave({
      id: draft.id,
      name: draft.name.trim(),
      role: draft.role.trim(),
      email: draft.email.trim(),
      phone: draft.phone.trim(),
      notes: draft.notes.trim(),
    });
  };

  const line = (
    name: 'name' | 'role' | 'email' | 'phone',
    label: string,
    type: string,
    error = '',
  ) => (
    <Field label={label} optional={name !== 'name'} error={error}>
      {(control) => (
        <input
          {...control}
          type={type}
          autoComplete="off"
          value={draft[name]}
          maxLength={dealLimits[name]}
          onChange={(event) => set({ [name]: event.target.value })}
          className={field}
        />
      )}
    </Field>
  );

  return (
    <Dialog
      title={contact ? 'Edit the contact' : 'New contact'}
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="space-y-5 pt-1">
        {line('name', 'Name', 'text', checked ? nameProblem : '')}
        {line('role', 'Job or agency', 'text')}
        <div className="grid gap-5 sm:grid-cols-2">
          {line('email', 'Email', 'email', checked ? emailProblem : '')}
          {line('phone', 'Phone', 'tel')}
        </div>
        <Field label="Notes" optional>
          {(control) => (
            <textarea
              {...control}
              rows={2}
              value={draft.notes}
              maxLength={dealLimits.contactNotes}
              onChange={(event) => set({ notes: event.target.value })}
              className={textArea}
            />
          )}
        </Field>
        {otherDeals > 0 ? (
          <p className="text-xs leading-5 text-secondary">
            {otherDeals === 1
              ? 'One other deal has this contact too, and changes with it.'
              : `${otherDeals} other deals have this contact too, and change with it.`}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          {contact ? (
            <button
              type="button"
              onClick={onRemove}
              className={`${dangerButton} mr-auto`}
            >
              Delete contact
            </button>
          ) : null}
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            {contact ? 'Save changes' : 'Add contact'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Who the deal is with. One contact can belong to several deals. */
export function ContactBox({ deal, data }: { deal: Deal; data: Deals }) {
  const { contacts, deals, refreshAll } = data;
  const { canEdit } = data.workspace;
  const contact = contacts.items.find(({ id }) => id === deal.contactId);
  const [open, setOpen] = useState<'form' | 'delete' | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const others = contacts.items
    .filter(({ id }) => id !== contact?.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const otherDeals = deals.items.filter(
    ({ id, contactId }) => contactId === contact?.id && id !== deal.id,
  ).length;

  return (
    <section aria-labelledby="deal-contact">
      <h2 id="deal-contact" className="text-sm font-medium text-secondary">
        Contact
      </h2>
      {contact ? (
        <div className="mt-1.5 text-sm leading-6">
          <p className="break-words font-medium text-primary">{contact.name}</p>
          {contact.role ? (
            <p className="break-words text-secondary">{contact.role}</p>
          ) : null}
          {contact.email ? (
            <p className="flex min-h-9 items-center gap-2">
              <Mail
                size={14}
                aria-hidden="true"
                className="shrink-0 text-secondary"
              />
              <a
                href={`mailto:${contact.email}`}
                className={`${textLink} min-w-0 break-all`}
              >
                {contact.email}
              </a>
            </p>
          ) : null}
          {contact.phone ? (
            <p className="flex min-h-9 items-center gap-2">
              <Phone
                size={14}
                aria-hidden="true"
                className="shrink-0 text-secondary"
              />
              <a
                href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}
                className={textLink}
              >
                {contact.phone}
              </a>
            </p>
          ) : null}
          {contact.notes ? (
            <p className="whitespace-pre-wrap break-words text-secondary">
              {contact.notes}
            </p>
          ) : null}
          {canEdit ? (
            <div className="-mx-2 flex flex-wrap">
              <button
                type="button"
                onClick={() => setOpen('form')}
                className={quietButton}
              >
                <Pencil size={14} aria-hidden="true" />
                Edit contact
              </button>
              <button
                type="button"
                onClick={() => void deals.change(deal.id, { contactId: null })}
                className={quietButton}
              >
                Take off this deal
              </button>
            </div>
          ) : null}
        </div>
      ) : !canEdit ? (
        <p className="mt-1.5 text-sm leading-6 text-secondary">
          Nobody noted yet.
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          <button
            type="button"
            onClick={() => setOpen('form')}
            className={secondaryButton}
          >
            <UserPlus size={16} aria-hidden="true" />
            New contact
          </button>
          {others.length > 0 ? (
            <select
              aria-label="Choose a contact you already have"
              value=""
              onChange={(event) =>
                void deals.change(deal.id, { contactId: event.target.value })
              }
              className={field}
            >
              <option value="">Or choose one you have</option>
              {others.map(({ id, name, role }) => (
                <option key={id} value={id}>
                  {role ? `${name}, ${role}` : name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      )}

      {open === 'form' ? (
        <ContactDialog
          contact={contact}
          otherDeals={otherDeals}
          onClose={close}
          onRemove={() => setOpen('delete')}
          onSave={(saved) => {
            close();
            if (contact) {
              const { id, ...change } = saved;
              void contacts.change(id, change);
              return;
            }
            void contacts.add(saved).then((done) => {
              if (done) void deals.change(deal.id, { contactId: saved.id });
            });
          }}
        />
      ) : null}
      {open === 'delete' && contact ? (
        <ConfirmDialog
          title={`Delete ${contact.name}?`}
          confirmLabel="Delete contact"
          onClose={close}
          onConfirm={() => {
            close();
            void contacts.remove(contact).then((done) => {
              if (done) refreshAll();
            });
          }}
        >
          {otherDeals > 0
            ? `The contact also disappears from ${otherDeals === 1 ? 'one other deal' : `${otherDeals} other deals`}. The deals stay.`
            : 'The deal stays, without a contact.'}
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
