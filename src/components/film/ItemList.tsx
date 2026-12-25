import { Plus, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';

import { productionLimits, type ListItem } from '../../types/production';
import { field, plainIconButton, secondaryButton } from '../styles';

/** Things to tick off, with a line to add another. */
export function ItemList({
  label,
  addLabel,
  items,
  done,
  max,
  onAdd,
  onToggle,
  onRemove,
}: {
  label: string;
  /** What the empty line asks for. */
  addLabel: string;
  items: ListItem[];
  done: Record<string, true>;
  max: number;
  onAdd: (text: string) => void;
  onToggle: (id: string, isDone: boolean) => void;
  onRemove: (item: ListItem) => void;
}) {
  const [text, setText] = useState('');
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const add = (event: FormEvent): void => {
    event.preventDefault();
    if (!text.trim()) {
      // Pressed first and typed after is just as good.
      inputRef.current?.focus();
      return;
    }
    onAdd(text);
    setText('');
  };

  return (
    <div>
      {items.length > 0 ? (
        <ul aria-label={label} className="mb-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-1">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 py-2.5 text-sm leading-6 text-primary">
                <input
                  type="checkbox"
                  checked={done[item.id] === true}
                  onChange={(event) => onToggle(item.id, event.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-amber"
                />
                <span
                  className={`min-w-0 break-words ${done[item.id] ? 'text-secondary line-through' : ''}`}
                >
                  {item.text}
                </span>
              </label>
              <button
                type="button"
                aria-label={`Remove “${item.text}”`}
                onClick={() => onRemove(item)}
                className={plainIconButton}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {items.length < max ? (
        <form onSubmit={add} className="flex gap-2">
          <label htmlFor={id} className="sr-only">
            {addLabel}
          </label>
          <input
            ref={inputRef}
            id={id}
            type="text"
            value={text}
            maxLength={productionLimits.item}
            placeholder={addLabel}
            onChange={(event) => setText(event.target.value)}
            className={field}
          />
          <button
            type="submit"
            aria-label={`Add to ${label}`}
            className={`${secondaryButton} shrink-0 !px-3`}
          >
            <Plus size={17} aria-hidden="true" />
          </button>
        </form>
      ) : (
        <p className="text-sm text-secondary">That is as many as fit here.</p>
      )}
    </div>
  );
}
