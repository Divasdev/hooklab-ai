import { appEvents, valueEvents, type AppEvent } from '../types/events.js';
import { getUpstashConfig, upstashPipeline, type Visitor } from './limits.js';

type Env = Record<string, string | undefined>;

const keepSeconds = 40 * 86_400;
const eventsPerVisitorPerDay = 200;

export const isAppEvent = (value: unknown): value is AppEvent =>
  typeof value === 'string' && Object.keys(appEvents).includes(value);

/**
 * Adds one to today's count. No text, address or key is stored: only totals,
 * and the hashed browser id in a set that expires, which is what makes "came
 * back the next week" countable. Losing a count never breaks a request.
 */
export const recordEvent = async (
  event: AppEvent,
  detail: unknown,
  visitor: Visitor,
  options: { env?: Env; now?: number } = {},
): Promise<void> => {
  const config = getUpstashConfig(options.env ?? process.env);
  if (!config) return;
  const day = new Date(options.now ?? Date.now()).toISOString().slice(0, 10);

  try {
    const seen = `hl:ec:${day}:${visitor.id}`;
    const [count] = await upstashPipeline(config, [
      ['INCR', seen],
      ['EXPIRE', seen, 172_800, 'NX'],
    ]);
    if (typeof count !== 'number' || count > eventsPerVisitorPerDay) return;

    const allowed: readonly string[] = appEvents[event];
    const counters = [`hl:e:${day}:${event}`];
    if (typeof detail === 'string' && allowed.includes(detail)) {
      counters.push(`hl:e:${day}:${event}:${detail}`);
    }
    const commands: Array<Array<string | number>> = counters.flatMap((key) => [
      ['INCR', key],
      ['EXPIRE', key, keepSeconds, 'NX'],
    ]);
    // A connection is not a person, so only cookie and key ids are counted.
    if (visitor.id !== visitor.network) {
      const sets = [`hl:u:${day}:active`];
      if (valueEvents.includes(event)) sets.push(`hl:u:${day}:value`);
      for (const key of sets) {
        commands.push(
          ['SADD', key, visitor.id],
          ['EXPIRE', key, keepSeconds, 'NX'],
        );
      }
    }
    await upstashPipeline(config, commands);
  } catch {
    console.warn('[HookLab] Could not record an event.');
  }
};
