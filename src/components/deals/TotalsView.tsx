import { formatMoney } from '../../utils/money';
import type { Totals } from '../../utils/deals';

const columns = [
  ['open', 'Still to come'],
  ['invoiced', 'Invoiced'],
  ['late', 'Late'],
  ['paid', 'Paid'],
] as const;

/** One line per currency. Two currencies are never added up. */
export function TotalsView({ totals }: { totals: readonly Totals[] }) {
  return (
    <>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {totals.map((line) => (
          <li key={line.currency} className="py-3">
            <h3 className="text-sm font-semibold text-primary">
              {line.currency}
            </h3>
            <dl className="mt-1 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4 lg:grid-cols-2">
              {columns.map(([name, label]) => (
                <div key={name} className="min-w-0">
                  <dt className="text-xs leading-5 text-secondary">{label}</dt>
                  <dd
                    className={`break-words tabular-nums ${
                      name === 'late' && line.late > 0
                        ? 'font-medium text-amber'
                        : 'text-primary'
                    }`}
                  >
                    {formatMoney({
                      amount: line[name],
                      currency: line.currency,
                    })}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-5 text-secondary">
        Invoiced and late are parts of what is still to come.
        {totals.length > 1
          ? ' Currencies are never converted or added up.'
          : ''}
      </p>
    </>
  );
}
