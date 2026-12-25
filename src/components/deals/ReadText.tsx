/** A text for someone who may read a team's deals but not change them. */
export function ReadText({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <h2 className="text-sm font-medium text-secondary">{label}</h2>
      <p
        className={`mt-1.5 max-w-[65ch] whitespace-pre-wrap break-words text-sm leading-6 ${
          text ? 'text-primary' : 'text-secondary'
        }`}
      >
        {text || 'Nothing noted yet.'}
      </p>
    </div>
  );
}
