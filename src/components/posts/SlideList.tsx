import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';

import { postLimits, type PostSlide } from '../../types/publishing';
import { createId } from '../../utils/localStore';
import { showToast } from '../../utils/toast';
import { field, plainIconButton, secondaryButton, textArea } from '../styles';
import { GrowingText } from '../ui/GrowingText';

/** The slides of a carousel, in the order they are swiped. */
export function SlideList({
  slides,
  onChange,
}: {
  slides: PostSlide[];
  onChange: (change: (slides: PostSlide[]) => PostSlide[]) => void;
}) {
  const focusNext = useRef<string | null>(null);
  // A moved or added slide takes the keyboard with it.
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });
  const edit = (id: string, change: Partial<PostSlide>): void =>
    onChange((now) =>
      now.map((slide) => (slide.id === id ? { ...slide, ...change } : slide)),
    );
  const move = (id: string, by: -1 | 1): void =>
    onChange((now) => {
      const from = now.findIndex((slide) => slide.id === id);
      const to = from + by;
      if (from < 0 || !now[to]) return now;
      const next = [...now];
      [next[from], next[to]] = [next[to], next[from]];
      focusNext.current = `heading-${id}`;
      return next;
    });
  const remove = (slide: PostSlide, at: number): void => {
    onChange((now) => now.filter(({ id }) => id !== slide.id));
    showToast(`Slide ${at + 1} deleted.`, {
      action: {
        label: 'Undo',
        run: () =>
          onChange((now) =>
            now.some(({ id }) => id === slide.id)
              ? now
              : [...now.slice(0, at), slide, ...now.slice(at)],
          ),
      },
    });
  };

  return (
    <div>
      {slides.length > 0 ? (
        <ol className="divide-y divide-white/10">
          {slides.map((slide, index) => {
            const number = index + 1;
            return (
              <li
                key={slide.id}
                aria-label={`Slide ${number}`}
                className="py-3 first:pt-0"
              >
                <div className="flex items-start gap-1">
                  <input
                    id={`heading-${slide.id}`}
                    type="text"
                    aria-label={`Heading of slide ${number}`}
                    placeholder={`Heading ${number}`}
                    value={slide.heading}
                    maxLength={postLimits.heading}
                    onChange={(event) =>
                      edit(slide.id, { heading: event.target.value })
                    }
                    className={`${field} font-medium`}
                  />
                  <button
                    type="button"
                    aria-label={`Move slide ${number} up`}
                    disabled={index === 0}
                    onClick={() => move(slide.id, -1)}
                    className={plainIconButton}
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move slide ${number} down`}
                    disabled={index === slides.length - 1}
                    onClick={() => move(slide.id, 1)}
                    className={plainIconButton}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete slide ${number}`}
                    onClick={() => remove(slide, index)}
                    className={plainIconButton}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                <GrowingText
                  aria-label={`Text of slide ${number}`}
                  placeholder="Text"
                  value={slide.text}
                  maxLength={postLimits.slideText}
                  onChange={(event) =>
                    edit(slide.id, { text: event.target.value })
                  }
                  className={`${textArea} mt-2`}
                />
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm leading-6 text-secondary">
          The same story as slides to swipe through.
        </p>
      )}
      {slides.length < postLimits.newSlides ? (
        <button
          type="button"
          onClick={() =>
            onChange((now) => {
              const slide = { id: createId(), heading: '', text: '' };
              focusNext.current = `heading-${slide.id}`;
              return [...now, slide];
            })
          }
          className={`${secondaryButton} mt-3`}
        >
          <Plus size={16} aria-hidden="true" />
          Add a slide
        </button>
      ) : (
        <p className="mt-3 text-sm text-secondary">
          {postLimits.newSlides} slides is the most here.
        </p>
      )}
    </div>
  );
}
