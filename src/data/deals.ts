import type {
  DealStage,
  DeliverableStatus,
  PaymentStatus,
} from '../types/deals';

export const stageLabels: Record<DealStage, string> = {
  lead: 'Lead',
  talking: 'Talking',
  agreed: 'Agreed',
  in_progress: 'In progress',
  delivered: 'Delivered',
  closed: 'Closed',
  lost: 'Lost',
};

/** What each stage means, for the one place where that is asked. */
export const stageHints: Record<DealStage, string> = {
  lead: 'A brand you want to work with, or one that wrote to you.',
  talking: 'You are discussing what to make and for how much.',
  agreed: 'Both sides said yes. The work has not started.',
  in_progress: 'You are making it.',
  delivered: 'The brand has everything. Money may still be on its way.',
  closed: 'Delivered and paid. Nothing left to do.',
  lost: 'It did not happen.',
};

export const deliverableLabels: Record<DeliverableStatus, string> = {
  todo: 'To do',
  with_brand: 'With the brand',
  delivered: 'Delivered',
};

export const paymentLabels: Record<PaymentStatus | 'late', string> = {
  expected: 'Expected',
  invoiced: 'Invoiced',
  late: 'Late',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

/** For editors and viewers of a team. */
export const moneyIsKept =
  'Only admins and the owner of this team see fees and payments.';
