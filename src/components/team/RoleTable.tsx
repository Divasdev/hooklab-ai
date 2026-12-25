import { Check, Minus } from 'lucide-react';

import {
  can,
  teamActions,
  type TeamAction,
} from '../../config/teamPermissions';
import { roleLabels } from '../../data/teams';
import { teamRoles } from '../../types/teams';

/** Who may do what, straight from the list the whole app asks. */
export function RoleTable() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full max-w-2xl border-collapse text-sm">
        <caption className="sr-only">What each role in a team may do</caption>
        <thead>
          <tr className="border-b border-white/15 text-xs text-secondary">
            <th scope="col" className="py-2 pr-3 text-left font-medium">
              <span className="sr-only">Action</span>
            </th>
            {teamRoles.map((role) => (
              <th
                key={role}
                scope="col"
                className="w-12 px-1 py-2 text-center font-medium sm:w-20"
              >
                {roleLabels[role]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {(Object.keys(teamActions) as TeamAction[]).map((action) => (
            <tr key={action}>
              <th
                scope="row"
                className="py-2 pr-3 text-left font-normal leading-5 text-primary"
              >
                {teamActions[action].label}
              </th>
              {teamRoles.map((role) => (
                <td key={role} className="px-1 py-2 text-center">
                  {can(role, action) ? (
                    <Check
                      size={16}
                      role="img"
                      aria-label="Yes"
                      className="mx-auto text-cyan"
                    />
                  ) : (
                    <Minus
                      size={16}
                      role="img"
                      aria-label="No"
                      className="mx-auto text-muted"
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
