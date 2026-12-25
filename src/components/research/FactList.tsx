import { Check, CircleAlert, CircleHelp, UserRound } from 'lucide-react';

import { ownSource } from '../../types/research';
import type { CitedFact } from '../../utils/chat';
import { countFacts, hostOf } from '../../utils/research';
import { textLink } from '../styles';

function Source({ fact }: { fact: CitedFact }) {
  const name = fact.from ?? 'your source';
  return (
    <>
      {fact.url ? (
        <a
          href={fact.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className={textLink}
        >
          {name}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        <span className="text-primary">{name}</span>
      )}
      {fact.url && fact.from !== hostOf(fact.url)
        ? `, ${hostOf(fact.url)}`
        : ''}
      {fact.isRead ? ', read by HookLab' : ''}
    </>
  );
}

function Fact({ fact }: { fact: CitedFact }) {
  const isOwn = fact.source === ownSource;
  const Icon = !fact.source
    ? CircleHelp
    : fact.differs
      ? CircleAlert
      : isOwn
        ? UserRound
        : Check;
  return (
    <li className="flex gap-3 py-3">
      <Icon
        size={17}
        aria-hidden="true"
        className={`mt-1 shrink-0 ${!fact.source || fact.differs ? 'text-amber' : 'text-cyan'}`}
      />
      <div className="min-w-0 text-sm leading-6">
        <p className="break-words text-primary">{fact.text}</p>
        {!fact.source ? (
          <p className="font-medium text-amber">No source for this</p>
        ) : (
          <p className="break-words text-secondary">
            {fact.differs ? (
              <span className="font-medium text-amber">
                Your source says something else:{' '}
              </span>
            ) : null}
            “{fact.quote}”{' '}
            {isOwn ? (
              'From the details you gave.'
            ) : (
              <>
                From <Source fact={fact} />.
              </>
            )}
          </p>
        )}
      </div>
    </li>
  );
}

const summary = (facts: CitedFact[]): string => {
  const { backed, differs, open } = countFacts(facts);
  return [
    backed > 0 ? `${backed} with a source` : '',
    differs > 0
      ? `${differs} that ${differs === 1 ? 'differs' : 'differ'} from your source`
      : '',
    open > 0 ? `${open} without a source` : '',
  ]
    .filter(Boolean)
    .join(', ');
};

/** Statements that can be checked, each with what backs it or that nothing does. */
export function FactList({ facts }: { facts: CitedFact[] }) {
  const hasQuotes = facts.some(({ source }) => source);
  return (
    <div className="max-w-[68ch]">
      <p className="text-sm font-semibold leading-6 text-primary">
        {facts.length} {facts.length === 1 ? 'fact' : 'facts'} to check:{' '}
        {summary(facts)}
      </p>
      <ul className="divide-y divide-white/10">
        {facts.map((fact, index) => (
          <Fact key={`${index}-${fact.text}`} fact={fact} />
        ))}
      </ul>
      <p className="text-xs leading-5 text-secondary">
        {hasQuotes
          ? 'HookLab makes sure the quoted words really are in your source. Whether they mean the same is for you to judge.'
          : 'Look these up before you say them on camera, or add a source.'}
      </p>
    </div>
  );
}
