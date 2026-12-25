import { useScripts } from '../../hooks/useScripts';
import type { OpenScript } from '../../utils/scripts';
import { EmptyState } from '../EmptyState';
import { secondaryButton } from '../styles';
import { ScriptList } from './ScriptList';

/** The same list as in Script Studio, next to everything else that was kept. */
export function LibraryScripts({ onScript }: { onScript: OpenScript }) {
  const { data } = useScripts();
  if (data?.length !== 0) return <ScriptList />;
  return (
    <>
      <EmptyState title="No scripts yet">
        Write one from an idea or a hook, or start with an empty page. Every
        script you make is listed here.
      </EmptyState>
      <button
        type="button"
        onClick={() => onScript({})}
        className={secondaryButton}
      >
        New script
      </button>
    </>
  );
}
