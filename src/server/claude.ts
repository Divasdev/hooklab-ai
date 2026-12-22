import type { GeminiSchema } from './geminiSchemas.js';

export const defaultClaudeModel = 'claude-haiku-5-5';

export const isClaudeModel = (model: string): boolean =>
  model.startsWith('claude-');

export type JsonSchema = Record<string, unknown>;

/**
 * The app describes replies with Gemini's schema subset. Claude takes standard
 * JSON Schema: lower-case types, closed objects, and no item counts (those are
 * stated in the prompts and checked when the reply is parsed).
 */
export const toJsonSchema = (schema: GeminiSchema): JsonSchema => {
  const type = schema.type.toLowerCase();
  if (schema.type === 'OBJECT') {
    const properties = schema.properties ?? {};
    const order = schema.propertyOrdering ?? Object.keys(properties);
    return {
      type,
      properties: Object.fromEntries(
        order.map((key) => [key, toJsonSchema(properties[key])]),
      ),
      required: schema.required ?? order,
      additionalProperties: false,
    };
  }
  if (schema.type === 'ARRAY' && schema.items) {
    return { type, items: toJsonSchema(schema.items) };
  }
  return schema.enum ? { type, enum: schema.enum } : { type };
};

export interface ClaudeCall {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  schema?: GeminiSchema;
  onText?: (accumulatedText: string) => void;
  timeoutMs: number;
  /** Tests pass a stand-in so nothing reaches the network. */
  fetch?: typeof globalThis.fetch;
}

/** A failed call, reduced to what the shared retry and refund logic needs. */
export class ClaudeCallError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'ClaudeCallError';
  }
}

const tooSlow = 'The AI took too long to respond. Please try again.';

export const callClaude = async ({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  schema,
  onText,
  timeoutMs,
  fetch,
}: ClaudeCall): Promise<string | null> => {
  // Loaded on demand: most deployments run on Gemini and never need the SDK.
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // Every retry has to fit the site's daily budget, so the SDK makes none.
  const client = new Anthropic({
    apiKey,
    maxRetries: 0,
    timeout: timeoutMs,
    ...(fetch ? { fetch } : {}),
  });

  try {
    const stream = client.messages.stream(
      {
        model,
        // Room for ten Devanagari hooks plus the model's own thinking.
        max_tokens: 16_000,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        output_config: {
          effort: 'low',
          ...(schema
            ? {
                format: {
                  type: 'json_schema' as const,
                  schema: toJsonSchema(schema),
                },
              }
            : {}),
        },
      },
      { signal: AbortSignal.timeout(timeoutMs) },
    );
    if (onText) {
      stream.on('text', (_delta, accumulated) => onText(accumulated));
    }

    const message = await stream.finalMessage();
    if (message.stop_reason !== 'end_turn') {
      // A refusal, a cut-off or a schema failure: nothing here is usable.
      console.warn(`[HookLab] Claude stopped early: ${message.stop_reason}`);
      return null;
    }
    const text = message.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
      .trim();
    return text || null;
  } catch (error) {
    if (
      error instanceof Anthropic.APIConnectionTimeoutError ||
      error instanceof Anthropic.APIUserAbortError
    ) {
      throw new ClaudeCallError(504, tooSlow);
    }
    if (error instanceof Anthropic.RateLimitError) {
      const wait = Number(error.headers?.get('retry-after'));
      throw new ClaudeCallError(
        429,
        'Claude rate limit',
        Number.isFinite(wait) && wait > 0 ? wait * 1000 : undefined,
      );
    }
    if (error instanceof Anthropic.APIError) {
      // 529 means overloaded: rest and report "busy", like a rate limit.
      const status = Number(error.status) || 502;
      throw new ClaudeCallError(status === 529 ? 429 : status, 'Claude error');
    }
    throw error;
  }
};
