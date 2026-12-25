/**
 * What a creator knows about a video and where it comes from. The database, the
 * browser and the server all use these names.
 */

/**
 * "note" is the creator's own text, "link" an address nobody has read yet, and
 * "excerpt" words that stand in a source.
 */
export const sourceKinds = ['note', 'link', 'excerpt'] as const;
export type SourceKind = (typeof sourceKinds)[number];

/** What a source is about: exactly one of these. */
export type ResearchPlace =
  | { type: 'project'; id: string }
  | { type: 'script'; id: string }
  /** A subject by its name, for work that has neither yet. */
  | { type: 'topic'; id: string };

/** Made by the server when it read a page itself. Nobody else can make one. */
export interface ReadProof {
  /** When it was read, as an ISO time. */
  readAt: string;
  proof: string;
}

export interface ResearchSource {
  /** Made by the browser, so adding the same source twice makes one. */
  id: string;
  place: ResearchPlace;
  kind: SourceKind;
  title: string;
  /** Always https. Empty when there is none. */
  url: string;
  text: string;
  /** The date the source carries, and the day someone read it. */
  sourceDay: string | null;
  readDay: string | null;
  /**
   * Set when HookLab says it read the page. Only a claim: a screen may show it
   * as read once the server has confirmed it (services/researchService).
   */
  read: ReadProof | null;
  createdAt: number;
}

/** A page the server just read, ready to become an excerpt. */
export interface ReadPage extends ReadProof {
  /** Where the text was in the end, after any redirect. */
  url: string;
  title: string;
  text: string;
  sourceDay: string | null;
  /** There was more on the page than is kept. */
  isCut: boolean;
}

/** One source as it goes to the AI's side of the server. */
export interface SentSource {
  id: string;
  title: string;
  url: string;
  text: string;
  sourceDay: string | null;
  isNote: boolean;
  read: ReadProof | null;
}

/** One statement that can be true or false, and what backs it. */
export interface FactCheck {
  /** Copied from the script or the answer, word for word. */
  text: string;
  /**
   * The id of the source, "own" for what the creator told HookLab in the script
   * settings, or null: then there is no source for this.
   */
  source: string | null;
  /** The words in that source. The server found them there. */
  quote?: string;
  /** The source is about this but says something else. */
  differs?: true;
  /** The server confirmed that HookLab itself read that page. */
  isRead?: true;
}

/** Stands for the details the creator typed in, which are no outside source. */
export const ownSource = 'own';

export const researchLimits = {
  title: 160,
  url: 2000,
  text: 12000,
  topic: 120,
  /** In an account, and in a guest's browser. */
  account: 1000,
  guest: 40,
  /** Per question: how many sources, and all their text together. */
  sent: 12,
  sentText: 24000,
  /** Statements in one answer or one check. */
  facts: 24,
  statement: 600,
  quote: 400,
  /** Shorter than this, "the words are in the source" says nothing. */
  minQuote: 12,
  /** How many sources can be confirmed in one request. */
  confirm: 40,
} as const;
