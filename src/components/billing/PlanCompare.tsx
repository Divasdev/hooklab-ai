import { actionLabels, labelledActions, proFeatures } from '../../data/plans';
import { isProOnly, planLimits } from '../../types/plans';

const { free, pro } = planLimits;

const rows: [what: string, free: string, pro: string][] = [
  ...labelledActions
    .filter((action) => !isProOnly(action))
    .map((action): [string, string, string] => [
      `${actionLabels[action]} a day`,
      `${free[action]}`,
      `${pro[action]}`,
    ]),
  ...proFeatures.map((what): [string, string, string] => [what, 'No', 'Yes']),
];

/** Straight from the limits the server uses, so it can't promise more. */
export function PlanCompare() {
  return (
    <table className="w-full text-left text-sm leading-6">
      <caption className="sr-only">The free plan and Pro compared</caption>
      <thead>
        <tr className="border-b border-white/15 text-primary">
          <td />
          <th scope="col" className="w-16 py-2 text-right font-semibold">
            Free
          </th>
          <th scope="col" className="w-16 py-2 text-right font-semibold">
            Pro
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([what, inFree, inPro]) => (
          <tr key={what} className="border-b border-white/10 align-top">
            <th scope="row" className="py-2 pr-2 font-normal text-secondary">
              {what}
            </th>
            <td className="py-2 text-right tabular-nums text-secondary">
              {inFree}
            </td>
            <td className="py-2 text-right font-medium tabular-nums text-primary">
              {inPro}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
