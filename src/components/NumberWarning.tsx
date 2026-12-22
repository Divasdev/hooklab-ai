import { TriangleAlert } from 'lucide-react';

interface NumberWarningProps {
  numbers?: string[];
}

/** The AI can make up a price or a percentage; the creator would be saying it. */
export function NumberWarning({ numbers }: NumberWarningProps) {
  if (!numbers || numbers.length === 0) return null;

  return (
    <p className="mt-2 flex gap-2 text-sm leading-6 text-amber">
      <TriangleAlert size={15} aria-hidden="true" className="mt-1 shrink-0" />
      <span>
        <span className="font-semibold">Check {numbers.join(', ')}.</span> You
        didn't give this number, so change it to your own.
      </span>
    </p>
  );
}
