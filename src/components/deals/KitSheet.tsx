import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import type { KitLine, KitPage } from '../../utils/mediaKit';

const Line = ({ line }: { line: KitLine }) =>
  line.link ? (
    <a href={line.link} target="_blank" rel="noreferrer" className="underline">
      {line.text}
    </a>
  ) : (
    line.text
  );

/** The kit as a brand sees it: black on white, only what was approved. */
export function KitSheet({ page }: { page: KitPage }) {
  return (
    <article
      aria-label="What the brand gets"
      className="rounded-lg bg-white p-6 text-[0.9375rem] leading-6 text-[#1a1a1a]"
    >
      <h3 className="break-words text-2xl font-bold leading-tight">
        {page.title}
      </h3>
      {page.blocks.map(({ heading, lines }) => (
        <section key={heading} className="mt-5">
          <h4 className="font-bold">{heading}</h4>
          {lines.map((line, index) => (
            <p key={index} className="whitespace-pre-wrap break-words">
              <Line line={line} />
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}

/** The same on paper. On the page only while the browser prints. */
export function KitPrint({
  page,
  onDone,
}: {
  page: KitPage;
  onDone: () => void;
}) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const finish = (): void => done.current();
    window.addEventListener('afterprint', finish);
    const timer = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, []);
  return createPortal(
    <article className="print-sheet">
      <h1>{page.title}</h1>
      {page.blocks.map(({ heading, lines }) => (
        <section key={heading}>
          <h2>{heading}</h2>
          {lines.map(({ text, link }, index) => (
            <p key={index}>
              {/* Paper can't be clicked, so the address is written out. */}
              {link && !link.startsWith('mailto:') && link !== text
                ? `${text}: ${link}`
                : text}
            </p>
          ))}
        </section>
      ))}
    </article>,
    document.body,
  );
}
