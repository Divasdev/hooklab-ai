import { useState } from 'react';

const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    // Array.from keeps letters made of several units, such as Hindi ones.
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();

interface AvatarProps {
  name: string;
  src?: string;
  size?: number;
}

/** Decorative: the name is always written next to it. */
export function Avatar({ name, src, size = 32 }: AvatarProps) {
  const [broken, setBroken] = useState<string>();
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-amber/15 font-semibold text-amber"
    >
      {src && src !== broken ? (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          onError={() => setBroken(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials(name) || '?'
      )}
    </span>
  );
}
