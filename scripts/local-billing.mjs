/**
 * Razorpay on this computer, for local work and tests only. The site sends its
 * real requests; this stands where api.razorpay.com would be, keeps plans,
 * subscriptions, invoices and payments in memory, and sends webhooks signed the
 * way Razorpay signs them. So the site's real handler, checks and database run.
 *
 * Its payment page is a page of its own on 127.0.0.1. Nothing in src/ or api/
 * knows this file, and a deployed site refuses the kind of key it uses.
 * Written from https://razorpay.com/docs/webhooks/subscriptions and
 * https://razorpay.com/docs/api/payments/subscriptions, read on 2026-12-25.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

export const localBillingLabel = 'Local billing simulator: no money moves';
export const localBillingKey = 'rzp_test_LocalSimulator';
const keySecret = 'local-billing-key-secret';
const webhookSecret = 'local-billing-webhook-secret';

const day = 86_400;
const seconds = (ms = Date.now()) => Math.floor(ms / 1000);
const newId = (kind) => `${kind}_${randomBytes(7).toString('hex')}`;

/** Made-up amounts, chosen so nobody takes them for real prices. */
export const samplePlans = {
  plan_LocalMonthly: { period: 'monthly', amount: 12_300, days: 30 },
  plan_LocalYearly: { period: 'yearly', amount: 123_000, days: 365 },
};

/** The settings the site needs to use this. */
export const localBillingSettings = {
  RAZORPAY_KEY_ID: localBillingKey,
  RAZORPAY_KEY_SECRET: keySecret,
  RAZORPAY_WEBHOOK_SECRET: webhookSecret,
  RAZORPAY_PLAN_MONTHLY: 'plan_LocalMonthly',
  RAZORPAY_PLAN_YEARLY: 'plan_LocalYearly',
  BILLING_MONTHLY_AMOUNT: String(samplePlans.plan_LocalMonthly.amount),
  BILLING_YEARLY_AMOUNT: String(samplePlans.plan_LocalYearly.amount),
};

export const signMessage = (body, secret = webhookSecret) =>
  createHmac('sha256', secret).update(body).digest('hex');

export const startLocalBilling = async ({ port = 0 } = {}) => {
  const realFetch = globalThis.fetch;
  const plans = structuredClone(samplePlans);
  const subscriptions = new Map();
  const payments = new Map();
  const state = {
    plans,
    subscriptions,
    payments,
    /** Requests of the site as "METHOD /path". */
    requests: [],
    /** Every message sent: { id, body, signature, status, reply }. */
    sent: [],
    /** Set to keep messages back, as when a delivery is late. */
    holdMessages: false,
    held: [],
    /** The id of a subscription whose messages get lost. */
    quiet: null,
    /** Set to make Razorpay itself unreachable. */
    down: false,
    webhookUrl: '',
  };

  const entity = (sub) => ({
    id: sub.id,
    entity: 'subscription',
    plan_id: sub.plan_id,
    customer_id: sub.customer_id,
    status: sub.status,
    current_start: sub.current_start,
    current_end: sub.current_end,
    ended_at: sub.ended_at,
    quantity: 1,
    notes: sub.notes,
    charge_at: sub.current_end,
    start_at: sub.current_start,
    end_at: null,
    auth_attempts: sub.auth_attempts,
    total_count: sub.total_count,
    paid_count: sub.invoices.length,
    customer_notify: true,
    created_at: sub.created_at,
    expire_by: sub.expire_by,
    short_url: sub.short_url,
    has_scheduled_changes: false,
    change_scheduled_at: null,
    source: 'api',
    remaining_count: sub.total_count - sub.invoices.length,
  });

  const deliver = async (message) => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await realFetch(state.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Razorpay-Signature': message.signature,
          'x-razorpay-event-id': message.id,
        },
        body: message.body,
      });
      Object.assign(message, {
        status: response.status,
        reply: await response.json(),
      });
      // Razorpay tries again when the answer isn't 2xx, with the same id.
      if (response.ok) break;
    }
    return message;
  };
  const send = async (event, payload, at = seconds()) => {
    const body = JSON.stringify({
      entity: 'event',
      account_id: 'acc_LocalSimulator',
      event,
      contains: Object.keys(payload),
      payload: Object.fromEntries(
        Object.entries(payload).map(([name, value]) => [
          name,
          { entity: value },
        ]),
      ),
      created_at: at,
    });
    const message = {
      ...{ event, body, id: newId('evt') },
      signature: signMessage(body),
    };
    if (state.quiet && payload.subscription?.id === state.quiet) return message;
    state.sent.push(message);
    if (state.holdMessages) state.held.push(message);
    else await deliver(message);
    return message;
  };
  /** The newest message about this subscription; others may pay meanwhile. */
  const lastAbout = (sub) => {
    const ids = [sub.id, ...sub.invoices.map((invoice) => invoice.payment_id)];
    return state.sent.findLast(({ body }) =>
      ids.some((id) => body.includes(id)),
    );
  };
  /** Delivers what was held back, in the order given by `sort`. */
  const release = async (sort = (messages) => messages) => {
    const waiting = sort(state.held.splice(0));
    for (const message of waiting) await deliver(message);
    return waiting;
  };

  const find = (id) => {
    const sub = subscriptions.get(id);
    if (!sub) throw new Error(`No such subscription: ${id}`);
    return sub;
  };
  const makePayment = (sub, at, change = {}) => {
    const payment = {
      id: newId('pay'),
      entity: 'payment',
      amount: plans[sub.plan_id].amount,
      currency: 'INR',
      status: 'captured',
      invoice_id: newId('inv'),
      method: 'card',
      amount_refunded: 0,
      captured: true,
      email: 'payer@example.com',
      contact: '+910000000000',
      created_at: at,
      ...change,
    };
    payments.set(payment.id, payment);
    return payment;
  };

  /**
   * A successful payment for the next period. `at` (seconds) lets a test start
   * in the past, `change` make it a payment that doesn't fit.
   */
  const charge = async (id, { at = seconds(), change } = {}) => {
    const sub = find(id);
    const first = sub.invoices.length === 0;
    const start = first ? at : sub.current_end;
    const wasActive = sub.status === 'active';
    Object.assign(sub, {
      status: 'active',
      customer_id: sub.customer_id ?? newId('cust'),
      current_start: start,
      current_end: start + plans[sub.plan_id].days * day,
      auth_attempts: 0,
    });
    const payment = makePayment(sub, Math.max(at, start), change);
    sub.invoices.unshift({
      ...{ id: payment.invoice_id, payment_id: payment.id },
      ...{ start: sub.current_start, end: sub.current_end },
    });
    const payload = { subscription: entity(sub), payment: { ...payment } };
    if (first) await send('subscription.authenticated', payload, at);
    if (!wasActive) await send('subscription.activated', payload, at);
    await send('subscription.charged', payload, at);
    return payment;
  };
  /** The renewal didn't work. After four tries Razorpay stops trying. */
  const failRenewal = async (id, { at = seconds(), halt = false } = {}) => {
    const sub = find(id);
    if (sub.status === 'active') {
      const { current_end: start } = sub;
      Object.assign(sub, {
        current_start: start,
        current_end: start + plans[sub.plan_id].days * day,
      });
    }
    sub.auth_attempts = halt ? 4 : sub.auth_attempts + 1;
    sub.status = halt ? 'halted' : 'pending';
    const payment = makePayment(sub, at, { status: 'failed', captured: false });
    await send(
      halt ? 'subscription.halted' : 'subscription.pending',
      { subscription: entity(sub), payment },
      at,
    );
  };
  const end = async (id, status = 'cancelled', at = seconds()) => {
    const sub = find(id);
    Object.assign(sub, { status, ended_at: at });
    await send(`subscription.${status}`, { subscription: entity(sub) }, at);
  };
  const refund = async (paymentId, amount, at = seconds()) => {
    const payment = payments.get(paymentId);
    const given = amount ?? payment.amount - payment.amount_refunded;
    payment.amount_refunded += given;
    if (payment.amount_refunded >= payment.amount) payment.status = 'refunded';
    const entry = {
      id: newId('rfnd'),
      entity: 'refund',
      amount: given,
      currency: 'INR',
      payment_id: paymentId,
      created_at: at,
      status: 'processed',
    };
    for (const event of ['refund.created', 'refund.processed']) {
      await send(event, { refund: entry, payment: { ...payment } }, at);
    }
  };

  // --- The API the site calls -------------------------------------------------
  const refusal = (description, status = 400) =>
    Response.json(
      { error: { code: 'BAD_REQUEST_ERROR', description } },
      { status },
    );
  const answer = async (request, url) => {
    const expected = `Basic ${Buffer.from(`${localBillingKey}:${keySecret}`).toString('base64')}`;
    if (request.headers.get('authorization') !== expected) {
      return refusal('Authentication failed', 401);
    }
    const [, kind, id, action] =
      url.pathname.match(/^\/v1\/(\w+)(?:\/([\w-]+))?(?:\/(\w+))?$/) ?? [];
    if (kind === 'plans' && plans[id]) {
      const { period, amount } = plans[id];
      return Response.json({
        ...{ id, entity: 'plan', interval: 1, period },
        item: { name: 'Sample plan', amount, currency: 'INR' },
      });
    }
    if (kind === 'payments' && payments.has(id)) {
      return Response.json(payments.get(id));
    }
    if (kind === 'invoices') {
      const sub = subscriptions.get(url.searchParams.get('subscription_id'));
      const items = (sub?.invoices ?? []).map((invoice) => ({
        ...{ id: invoice.id, entity: 'invoice', status: 'paid' },
        ...{ payment_id: invoice.payment_id, subscription_id: sub.id },
        ...{ billing_start: invoice.start, billing_end: invoice.end },
      }));
      return Response.json({
        ...{ entity: 'collection', count: items.length, items },
      });
    }
    if (kind === 'subscriptions' && request.method === 'POST' && !id) {
      const body = await request.json();
      if (!plans[body.plan_id]) return refusal('No such plan');
      const sub = {
        ...{ plan_id: body.plan_id, notes: body.notes ?? [] },
        ...{ total_count: body.total_count, expire_by: body.expire_by },
        ...{ id: newId('sub'), status: 'created', customer_id: null },
        ...{ current_start: null, current_end: null, ended_at: null },
        ...{ auth_attempts: 0, created_at: seconds(), invoices: [] },
      };
      sub.short_url = `${state.url}/pay/${sub.id}`;
      subscriptions.set(sub.id, sub);
      return Response.json(entity(sub));
    }
    const sub = kind === 'subscriptions' ? subscriptions.get(id) : null;
    if (!sub) return refusal('The id provided does not exist');
    if (action === 'cancel') {
      if (['cancelled', 'completed', 'expired'].includes(sub.status)) {
        return refusal(
          `Subscription is not cancellable in ${sub.status} status.`,
        );
      }
      await end(id);
    }
    return Response.json(entity(sub));
  };
  const outer = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname !== 'api.razorpay.com') return outer(input, init);
    state.requests.push(`${request.method} ${url.pathname}`);
    if (state.down) throw new TypeError('The simulator is switched off');
    return answer(request, url);
  };

  // --- The payment page -------------------------------------------------------
  const actions = {
    pay: ['Pay (works)', (sub) => charge(sub.id)],
    renew: ['Next period: the renewal works', (sub) => charge(sub.id)],
    fail: ['Next period: the renewal fails', (sub) => failRenewal(sub.id)],
    halt: ['All tries used up', (sub) => failRenewal(sub.id, { halt: true })],
    refund: [
      'Give the last payment back',
      (sub) => refund(sub.invoices[0].payment_id),
    ],
    cancel: ['Cancel it at Razorpay', (sub) => end(sub.id)],
    again: [
      'Send the last message again',
      async (sub) => {
        const last = lastAbout(sub);
        if (last) await deliver(last);
      },
    ],
  };
  const actionsFor = ({ status, invoices }) =>
    status === 'created'
      ? ['pay']
      : ['cancelled', 'completed', 'expired'].includes(status)
        ? [...(invoices.length > 0 ? ['refund'] : []), 'again']
        : ['renew', 'fail', 'halt', 'refund', 'cancel', 'again'];
  const page = (sub, note = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Local billing simulator</title>
<meta name="viewport" content="width=device-width"><style>
body{font:16px/1.5 system-ui;max-width:34rem;margin:2rem auto;padding:0 1rem}
button{font:inherit;min-height:44px;margin:.25rem 0;padding:0 1rem;display:block}
</style></head><body><h1>Local billing simulator</h1>
<p>No money moves. In place of Razorpay's payment page.</p>
<p>${(plans[sub.plan_id].amount / 100).toFixed(2)} INR, ${plans[sub.plan_id].period}. State: <b>${sub.status}</b></p>
${note ? `<p role="status">${note}</p>` : ''}
<form method="post">${actionsFor(sub)
    .map(
      (name) =>
        `<button name="action" value="${name}">${actions[name][0]}</button>`,
    )
    .join('')}</form></body></html>`;
  const server = createServer(async (request, response) => {
    const sub = subscriptions.get(request.url.match(/^\/pay\/(\w+)$/)?.[1]);
    if (!sub) {
      response.writeHead(404).end('No such payment page');
      return;
    }
    let note = '';
    if (request.method === 'POST') {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const name = new URLSearchParams(Buffer.concat(chunks).toString()).get(
        'action',
      );
      if (actionsFor(sub).includes(name)) {
        await actions[name][1](sub);
        const last = lastAbout(sub);
        note = `Done. HookLab answered ${last?.status ?? 'nothing yet'}. Go back to HookLab.`;
      }
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(page(sub, note));
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));

  return Object.assign(state, {
    url: `http://127.0.0.1:${server.address().port}`,
    ...{ send, deliver, release, charge, failRenewal, end, refund },
    /** The newest subscription, which is what a test has just started. */
    latest: () => [...subscriptions.values()].at(-1),
    close: async () => {
      globalThis.fetch = outer;
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  });
};
