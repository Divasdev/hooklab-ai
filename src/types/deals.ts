import type { Platform } from './hooks';

/** The order a deal usually goes through. "lost" is the other way it can end. */
export const dealStages = [
  'lead',
  'talking',
  'agreed',
  'in_progress',
  'delivered',
  'closed',
  'lost',
] as const;
export type DealStage = (typeof dealStages)[number];

export interface DealContact {
  id: string;
  name: string;
  /** Their job, or the agency they write for. */
  role: string;
  email: string;
  phone: string;
  notes: string;
}

export interface Deal {
  id: string;
  brand: string;
  /** What it is about. Empty while nobody has decided. */
  title: string;
  stage: DealStage;
  contactId: string | null;
  brief: string;
  notes: string;
  nextStep: string;
  nextDay: string | null;
  /** When the campaign runs. */
  startDay: string | null;
  endDay: string | null;
  createdAt: string;
  updatedAt: string;
}

export const deliverableStatuses = ['todo', 'with_brand', 'delivered'] as const;
export type DeliverableStatus = (typeof deliverableStatuses)[number];

/** One thing the brand gets: a Reel, a Short, a set of stories. */
export interface Deliverable {
  id: string;
  dealId: string;
  title: string;
  details: string;
  platform: Platform | null;
  status: DeliverableStatus;
  dueDay: string | null;
  /** Set exactly while the status is "delivered". */
  deliveredDay: string | null;
  link: string;
  projectId: string | null;
  scriptId: string | null;
  createdAt: string;
}

/** An amount in the smallest unit of its currency: paise, cents, whole yen. */
export interface Money {
  amount: number;
  currency: string;
}

/** The whole fee of a deal, asked or agreed. One per deal. */
export interface DealFee extends Money {
  /** The deal's id: a deal has at most one fee. */
  id: string;
}

export const paymentStatuses = [
  'expected',
  'invoiced',
  'paid',
  'cancelled',
] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];

export interface Payment extends Money {
  id: string;
  dealId: string;
  label: string;
  status: PaymentStatus;
  dueDay: string | null;
  invoicedDay: string | null;
  /** Set exactly while the status is "paid". */
  paidDay: string | null;
  invoiceNumber: string;
  createdAt: string;
}

/** The same limits as in supabase/migrations/20261228100000_deals.sql. */
export const dealLimits = {
  name: 120,
  role: 120,
  email: 254,
  phone: 40,
  contactNotes: 1000,
  brand: 120,
  title: 120,
  brief: 8000,
  notes: 5000,
  nextStep: 200,
  details: 2000,
  link: 500,
  label: 120,
  invoiceNumber: 60,
  amount: 1_000_000_000_000,
  kitBytes: 60_000,
} as const;
