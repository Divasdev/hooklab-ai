import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

import { filmPath, postPath, scriptsPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { quietButton } from '../styles';

export type ScriptStep = 'write' | 'film' | 'post';

/** Back to the list, and the three places one script is worked on. */
export function ScriptSteps({
  scriptId,
  step,
}: {
  scriptId: string;
  step: ScriptStep;
}) {
  const hasAccount = useAccountId() !== '';
  const steps: Array<{ name: ScriptStep; label: string; to: string }> = [
    { name: 'write', label: 'Write', to: scriptsPath(hasAccount, scriptId) },
    { name: 'film', label: 'Film', to: filmPath(hasAccount, scriptId) },
    { name: 'post', label: 'Post', to: postPath(hasAccount, scriptId) },
  ];
  return (
    <div className="-mt-2 mb-2 flex flex-wrap items-center justify-between gap-x-4">
      <Link to={scriptsPath(hasAccount)} className={`${quietButton} -mx-2`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Scripts
      </Link>
      <nav aria-label="Steps of this script" className="-mx-3 sm:mx-0">
        <ul className="flex">
          {steps.map(({ name, label, to }) => (
            <li key={name}>
              <Link
                to={to}
                aria-current={name === step ? 'page' : undefined}
                className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber aria-[current=page]:border-amber aria-[current=page]:text-primary"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
