import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

export type MenuItem = {
  label: string;
  Icon?: LucideIcon;
  tone?: 'danger';
} & (
  { to: string; onSelect?: () => void } | { to?: never; onSelect: () => void }
);

interface MenuProps {
  /** Read out for the button, and shown by it unless it has its own content. */
  label: string;
  items: Array<MenuItem | null | false>;
  /** What the button shows. */
  children: ReactNode;
  buttonClassName: string;
  /** Which way the list opens. Left out: where there is room for it. */
  side?: 'bottom' | 'top';
  align?: 'start' | 'end';
  /** Text above the choices, such as who is signed in. */
  header?: ReactNode;
}

const itemHeight = 44;
/** The bars at the top and bottom of a small screen, or just some air. */
const edge = (): number => (window.innerWidth < 1024 ? 76 : 16);

/** Below the button if it fits there, else on the side with more room. */
const placeFor = (
  button: HTMLElement | null,
  count: number,
): { side: 'bottom' | 'top'; room: number } => {
  const box = button?.getBoundingClientRect();
  if (!box) return { side: 'bottom', room: 480 };
  const above = box.top - edge();
  const below = window.innerHeight - box.bottom - edge();
  const side =
    below >= count * itemHeight + 16 || below >= above ? 'bottom' : 'top';
  return { side, room: Math.max(180, side === 'top' ? above : below) };
};

const itemClass =
  'flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm outline-none transition-colors hover:bg-white/5 focus:bg-white/10';

/** A button with a list of actions. Arrow keys move, Escape closes. */
export function Menu({
  label,
  items,
  children,
  buttonClassName,
  side: fixedSide,
  align = 'end',
  header,
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState(() => placeFor(null, 0));
  const side = fixedSide ?? place.side;
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const shown = items.filter((item): item is MenuItem => Boolean(item));

  const entries = (): HTMLElement[] =>
    Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );

  useEffect(() => {
    if (!open) return;
    entries()[0]?.focus();
    const onPointer = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const close = (): void => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    const all = entries();
    const index = all.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'ArrowDown'
        ? (index + 1) % all.length
        : event.key === 'ArrowUp'
          ? (index - 1 + all.length) % all.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? all.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    all[next]?.focus();
  };

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          if (!fixedSide) setPlace(placeFor(buttonRef.current, shown.length));
          setOpen((value) => !value);
        }}
        className={buttonClassName}
      >
        {children}
      </button>
      {open ? (
        <div
          ref={listRef}
          id={menuId}
          role="menu"
          aria-label={label}
          // Scrolls where neither side has room for all of it.
          style={fixedSide ? undefined : { maxHeight: place.room }}
          className={`absolute z-40 min-w-56 overflow-y-auto rounded-lg border border-white/15 bg-surface-elevated p-1.5 shadow-panel motion-safe:animate-menuIn ${
            side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
          } ${align === 'start' ? 'left-0' : 'right-0'}`}
        >
          {header ? (
            <div className="mb-1 border-b border-white/10 px-3 pb-2.5 pt-1.5">
              {header}
            </div>
          ) : null}
          {shown.map(({ label: name, Icon, tone, to, onSelect }, index) => {
            const content = (
              <>
                {Icon ? (
                  <Icon size={16} aria-hidden="true" className="shrink-0" />
                ) : null}
                {name}
              </>
            );
            const className = `${itemClass} ${tone === 'danger' ? 'text-red' : 'text-primary'}`;
            return to === undefined ? (
              <button
                key={index}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close();
                  onSelect();
                }}
                className={className}
              >
                {content}
              </button>
            ) : (
              <Link
                key={index}
                to={to}
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  setOpen(false);
                  onSelect?.();
                }}
                className={className}
              >
                {content}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
