import { isCurrency } from '../data/currencies';
import type { Json, Row, Update } from '../types/database';
import {
  dealStages,
  deliverableStatuses,
  paymentStatuses,
  type Deal,
  type DealContact,
  type DealFee,
  type Deliverable,
  type Payment,
} from '../types/deals';
import { platforms } from '../types/hooks';
import type { MediaKit } from '../types/mediaKit';
import { NewerVersion, type Stored } from '../utils/documentSession';
import { parseMediaKit } from '../utils/mediaKit';
import { askCloud, CloudError } from './cloud';
import {
  expectRemoved,
  inWorkspace,
  ownedBy,
  storeTexts,
  type Workspace,
} from './workspace';

type DealTable =
  | 'deal_contacts'
  | 'deals'
  | 'deal_deliverables'
  | 'deal_fees'
  | 'deal_payments';

/** One kind of record. The app makes the ids, so saving twice makes one. */
export interface DealStorage<T> {
  list: () => Promise<T[]>;
  add: (item: T) => Promise<void>;
  /** Changes what is named and nothing else, so two devices can differ. */
  change: (id: string, change: Partial<T>) => Promise<void>;
  /** For a longer text: what others wrote in it since `seen` stays, too. */
  write: (id: string, text: Partial<T>, seen: Partial<T>) => Promise<T>;
  remove: (id: string) => Promise<void>;
}

const pageSize = 1000;

const keepIn = <T extends { id: string }, Name extends DealTable>(
  team: Workspace,
  name: Name,
  idColumn: 'id' | 'deal_id',
  read: (row: Row<Name>) => T | null,
  /** Only what is given: a field that is left out stays as it was. */
  write: (change: Partial<T>) => Update<Name>,
  /** Said once when the row is made and never changed after. */
  writeOnce: (item: T) => Partial<Update<Name>> = () => ({}),
): DealStorage<T> => {
  // All five tables have the columns used here; the types can't say that.
  const table = name as unknown as 'deal_payments';
  const id = idColumn as 'id';
  return {
    list: async () => {
      const items: T[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data } = await askCloud((cloud) =>
          inWorkspace(cloud.from(table).select('*'), team)
            .order('created_at')
            .order(id)
            .range(from, from + pageSize - 1),
        );
        items.push(
          ...(data as unknown as Row<Name>[]).flatMap((row) => read(row) ?? []),
        );
        if (data.length < pageSize) return items;
      }
    },
    add: async (item) => {
      await askCloud((cloud) =>
        cloud.from(table).upsert(
          [
            {
              ...write(item),
              ...writeOnce(item),
              ...ownedBy(team),
              [id]: item.id,
            },
          ] as never,
          { onConflict: id, ignoreDuplicates: true },
        ),
      );
    },
    change: async (itemId, change) => {
      await askCloud((cloud) =>
        cloud
          .from(table)
          .update(write(change) as never)
          .eq(id, itemId)
          .select(id)
          .single(),
      );
    },
    write: async (itemId, text, seen) => {
      const row = await storeTexts<Row<'deal_payments'>>(
        write(text) as Record<string, string>,
        write(seen) as Record<string, string>,
        async () =>
          (
            await askCloud((cloud) =>
              cloud.from(table).select('*').eq(id, itemId).single(),
            )
          ).data,
        async (merged, at) =>
          (
            await askCloud((cloud) =>
              cloud
                .from(table)
                .update(merged as never)
                .eq(id, itemId)
                .eq('updated_at', at)
                .select(),
            )
          ).data,
      );
      const item = read(row);
      if (!item) throw new CloudError('missing');
      return item;
    },
    remove: async (itemId) => {
      const { data } = await askCloud((cloud) =>
        cloud.from(table).delete().eq(id, itemId).select(id),
      );
      expectRemoved(team, data);
    },
  };
};

const oneOf = <T extends string>(
  allowed: readonly T[],
  value: string,
  otherwise: T,
): T => allowed.find((item) => item === value) ?? otherwise;

const openContacts = (team: Workspace): DealStorage<DealContact> =>
  keepIn<DealContact, 'deal_contacts'>(
    team,
    'deal_contacts',
    'id',
    ({ id, name, role, email, phone, notes }) => ({
      ...{ id, name, role, email, phone, notes },
    }),
    ({ name, role, email, phone, notes }) => ({
      ...{ name, role, email, phone, notes },
    }),
  );

const openDeals = (team: Workspace): DealStorage<Deal> =>
  keepIn<Deal, 'deals'>(
    team,
    'deals',
    'id',
    (row) => ({
      id: row.id,
      brand: row.brand,
      title: row.title,
      stage: oneOf(dealStages, row.stage, 'lead'),
      contactId: row.contact_id,
      brief: row.brief,
      notes: row.notes,
      nextStep: row.next_step,
      nextDay: row.next_day,
      startDay: row.start_day,
      endDay: row.end_day,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
    (deal) => ({
      brand: deal.brand,
      title: deal.title,
      stage: deal.stage,
      contact_id: deal.contactId,
      brief: deal.brief,
      notes: deal.notes,
      next_step: deal.nextStep,
      next_day: deal.nextDay,
      start_day: deal.startDay,
      end_day: deal.endDay,
    }),
  );

const openDeliverables = (team: Workspace): DealStorage<Deliverable> =>
  keepIn<Deliverable, 'deal_deliverables'>(
    team,
    'deal_deliverables',
    'id',
    (row) => ({
      id: row.id,
      dealId: row.deal_id,
      title: row.title,
      details: row.details,
      platform: platforms.find((platform) => platform === row.platform) ?? null,
      status: oneOf(deliverableStatuses, row.status, 'todo'),
      dueDay: row.due_day,
      deliveredDay: row.delivered_day,
      link: row.link,
      projectId: row.project_id,
      scriptId: row.script_id,
      createdAt: row.created_at,
    }),
    (deliverable) => ({
      title: deliverable.title,
      details: deliverable.details,
      platform: deliverable.platform,
      status: deliverable.status,
      due_day: deliverable.dueDay,
      delivered_day: deliverable.deliveredDay,
      link: deliverable.link,
      project_id: deliverable.projectId,
      script_id: deliverable.scriptId,
    }),
    ({ dealId, createdAt }) => ({ deal_id: dealId, created_at: createdAt }),
  );

const openFees = (team: Workspace): DealStorage<DealFee> =>
  keepIn<DealFee, 'deal_fees'>(
    team,
    'deal_fees',
    'deal_id',
    ({ deal_id: id, amount, currency }) =>
      isCurrency(currency) ? { id, amount, currency } : null,
    ({ amount, currency }) => ({ amount, currency }),
  );

const openPayments = (team: Workspace): DealStorage<Payment> =>
  keepIn<Payment, 'deal_payments'>(
    team,
    'deal_payments',
    'id',
    (row) =>
      isCurrency(row.currency)
        ? {
            id: row.id,
            dealId: row.deal_id,
            label: row.label,
            amount: row.amount,
            currency: row.currency,
            status: oneOf(paymentStatuses, row.status, 'expected'),
            dueDay: row.due_day,
            invoicedDay: row.invoiced_day,
            paidDay: row.paid_day,
            invoiceNumber: row.invoice_number,
            createdAt: row.created_at,
          }
        : null,
    (payment) => ({
      label: payment.label,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      due_day: payment.dueDay,
      invoiced_day: payment.invoicedDay,
      paid_day: payment.paidDay,
      invoice_number: payment.invoiceNumber,
    }),
    ({ dealId, createdAt }) => ({ deal_id: dealId, created_at: createdAt }),
  );

const openStorage = (team: Workspace) => ({
  contacts: openContacts(team),
  deals: openDeals(team),
  deliverables: openDeliverables(team),
  fees: openFees(team),
  payments: openPayments(team),
});
export type DealStorages = ReturnType<typeof openStorage>;

const storages = new Map<Workspace, DealStorages>();
/** The brand deals of a team, or one's own. Always the same object for one. */
export const dealsOf = (team: Workspace): DealStorages => {
  const storage = storages.get(team) ?? openStorage(team);
  storages.set(team, storage);
  return storage;
};

// --- Media kit ---------------------------------------------------------------------

/** Whose kit it is: a person has one, a team has one for each creator. */
export interface KitOwner {
  team: Workspace;
  /** A creator profile of the team. Null for one's own kit. */
  creatorId: string | null;
}

const toStored = (
  row: Pick<Row<'media_kits'>, 'content' | 'revision'>,
): Stored<MediaKit> => ({
  revision: row.revision,
  content: parseMediaKit(row.content),
});

const ofKit = <Q>(query: Q, { team, creatorId }: KitOwner): Q => {
  const rows = inWorkspace(query, team);
  return creatorId
    ? (rows as { eq: (column: string, value: string) => Q }).eq(
        'creator_profile_id',
        creatorId,
      )
    : rows;
};

/** Null while nothing was saved yet. */
export const loadMediaKit = async (
  owner: KitOwner,
): Promise<Stored<MediaKit> | null> => {
  const { data } = await askCloud((cloud) =>
    ofKit(cloud.from('media_kits').select('*'), owner),
  );
  return data[0] ? toStored(data[0]) : null;
};

export const saveMediaKit = async (
  owner: KitOwner,
  revision: number,
  kit: MediaKit,
): Promise<Stored<MediaKit>> => {
  const { team, creatorId } = owner;
  const content = kit as unknown as Json;
  const { data } = await askCloud((cloud) =>
    revision === 0
      ? cloud
          .from('media_kits')
          .upsert(
            [
              {
                content,
                ...ownedBy(team),
                ...(creatorId ? { creator_profile_id: creatorId } : {}),
              },
            ],
            {
              onConflict: team ? 'team_id,creator_profile_id' : 'user_id',
              ignoreDuplicates: true,
            },
          )
          .select()
      : ofKit(cloud.from('media_kits').update({ content }), owner)
          .eq('revision', revision)
          .select(),
  );
  if (data[0]) return toStored(data[0]);
  const newest = await loadMediaKit(owner);
  // Nothing deletes a kit on its own, so there is always a newer one.
  throw new NewerVersion(newest ?? { revision: 0, content: kit });
};

/** Which workspace a deal is in, or null when this person can't read it. */
export const findDealTeam = async (
  id: string,
): Promise<{ team: Workspace } | null> => {
  const { data } = await askCloud((cloud) =>
    cloud.from('deals').select('team_id').eq('id', id),
  );
  return data[0] ? { team: data[0].team_id } : null;
};

// --- Export ------------------------------------------------------------------------

/**
 * Everything about someone's own brand deals, for the export of an account. A
 * team's stay out: they aren't theirs alone, and not every role sees the money.
 */
export const exportDeals = async () => {
  const own = dealsOf(null);
  const [contacts, deals, deliverables, fees, payments, kit] =
    await Promise.all([
      own.contacts.list(),
      own.deals.list(),
      own.deliverables.list(),
      own.fees.list(),
      own.payments.list(),
      loadMediaKit({ team: null, creatorId: null }),
    ]);
  return {
    // So that "amount": 5000 can't be read as five thousand rupees.
    amountsAre: 'in the smallest unit of the currency, such as paise or cents',
    contacts,
    deals: deals.map((deal) => ({
      ...deal,
      fee: fees.find(({ id }) => id === deal.id) ?? null,
      deliverables: deliverables.filter(({ dealId }) => dealId === deal.id),
      payments: payments.filter(({ dealId }) => dealId === deal.id),
    })),
    mediaKit: kit?.content ?? null,
  };
};
