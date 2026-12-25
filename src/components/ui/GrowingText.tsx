import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

type GrowingTextProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value'
> & { value: string };

/** A text box as tall as its text, so nothing is hidden behind a scroll bar. */
export function GrowingText({
  value,
  className = '',
  ...props
}: GrowingTextProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const fit = (): void => {
      element.style.height = 'auto';
      const border = element.offsetHeight - element.clientHeight;
      element.style.height = `${element.scrollHeight + border}px`;
    };
    fit();
    // The same text needs more lines in a narrower column.
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fit();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      className={`resize-none overflow-hidden ${className}`}
      {...props}
    />
  );
}
