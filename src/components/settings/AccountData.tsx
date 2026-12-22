import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { site } from '../../config/site';
import { usePreferences, useSavePreferences } from '../../hooks/useAccountData';
import { useAuth } from '../../hooks/useAuth';
import { useGuestImport } from '../../hooks/useGuestImport';
import { useHistory } from '../../hooks/useHistory';
import { useSavedHooks } from '../../hooks/useSavedHooks';
import { buildAccountExport } from '../../services/accountExport';
import { cloudMessage } from '../../services/cloud';
import { deleteLocalData } from '../../utils/backup';
import { toDay } from '../../utils/dates';
import { downloadTextFile } from '../../utils/export';
import { showToast } from '../../utils/toast';
import { ConfirmButton } from '../ConfirmButton';
import { secondaryButton, textLink } from '../styles';
import { ImportStatus } from '../workspace/ImportStatus';

const heading = 'text-base font-semibold text-primary';
const words = 'mt-1 max-w-[65ch] text-sm leading-6 text-secondary';

/** What the account keeps, what this browser keeps, and how to get rid of it. */
export function AccountData() {
  const { user } = useAuth();
  const { data: preferences } = usePreferences();
  const savePreferences = useSavePreferences();
  const history = useHistory();
  const { savedHooks } = useSavedHooks();
  const guest = useGuestImport();
  const [exporting, setExporting] = useState(false);

  const exportAll = async (): Promise<void> => {
    if (!user) return;
    setExporting(true);
    try {
      downloadTextFile(
        `hooklab-account-${toDay()}.json`,
        await buildAccountExport(user.id, user.email),
        'application/json',
      );
    } catch (error) {
      showToast(cloudMessage(error), { tone: 'problem' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h3 className={heading}>History</h3>
        <label className="mt-1 flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm leading-6 text-primary">
          <input
            type="checkbox"
            checked={preferences?.saveHistory ?? true}
            disabled={!preferences}
            onChange={(event) =>
              savePreferences.mutate(
                { saveHistory: event.target.checked },
                {
                  onError: (error) =>
                    showToast(cloudMessage(error), { tone: 'problem' }),
                },
              )
            }
            className="mt-1 h-4 w-4 shrink-0 accent-amber"
          />
          <span>
            Save my runs to my account
            <span className="block text-secondary">
              Your scripts and their results, newest 500, so you can reopen them
              on any device. Turning this off keeps what is already saved.
            </span>
          </span>
        </label>
        <div className="mt-2">
          <ConfirmButton
            label={
              history.total > 0
                ? `Clear history (${history.total})`
                : 'Clear history'
            }
            disabled={history.total === 0}
            question="This deletes every saved run from your account. Projects and saved hooks stay."
            confirmLabel="Clear history"
            onConfirm={history.clearEntries}
          />
        </div>
      </div>

      <div>
        <h3 className={heading}>Saved hooks</h3>
        <p className={words}>
          {savedHooks.length === 0
            ? 'You have no saved hooks yet.'
            : `You have ${savedHooks.length} saved ${savedHooks.length === 1 ? 'hook' : 'hooks'}.`}{' '}
          <Link to="/app/library" className={textLink}>
            Open the library
          </Link>
        </p>
      </div>

      {guest.waiting > 0 || guest.progress || guest.result ? (
        <div>
          <h3 className={heading}>From before you signed in</h3>
          {guest.progress || guest.result ? (
            <div className="mt-2">
              <ImportStatus progress={guest.progress} result={guest.result} />
            </div>
          ) : (
            <p className={words}>
              This browser has {guest.waiting} saved{' '}
              {guest.waiting === 1 ? 'hook or run' : 'hooks and runs'} that
              aren't in your account. Importing copies them; the originals stay
              here.
            </p>
          )}
          {guest.waiting > 0 && !guest.progress ? (
            <button
              type="button"
              onClick={guest.run}
              className={`${secondaryButton} mt-3`}
            >
              Import existing data
            </button>
          ) : null}
        </div>
      ) : null}

      <div>
        <h3 className={heading}>Download your data</h3>
        <p className={words}>
          One file with your profile, projects, hooks, history and what this
          browser keeps. Your password and Pro key are not in it.
        </p>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void exportAll()}
          className={`${secondaryButton} mt-3`}
        >
          <Download size={16} aria-hidden="true" />
          {exporting ? 'Collecting…' : 'Download everything'}
        </button>
      </div>

      <div>
        <h3 className={heading}>Kept on this device only</h3>
        <p className={words}>
          Ideas, chats in Ask, your week plan, results of posted hooks, My Voice
          and unfinished drafts are not in your account yet. They stay in this
          browser and don't follow you to other devices.
        </p>
        <div className="mt-3">
          <ConfirmButton
            label="Delete this device's copy"
            question="This deletes your ideas, chats, week plan, results, voice and drafts from this browser. Your account stays as it is."
            confirmLabel="Delete them"
            onConfirm={() => {
              deleteLocalData();
              window.location.reload();
            }}
          />
        </div>
      </div>

      <div>
        <h3 className={heading}>Deleting your account</h3>
        <p className={words}>
          There is no button for this yet.{' '}
          {site.contactEmail ? (
            <>
              Write to{' '}
              <a href={`mailto:${site.contactEmail}`} className={textLink}>
                {site.contactEmail}
              </a>{' '}
              from the email you signed up with and we'll delete it.
            </>
          ) : (
            'You can delete your projects, saved hooks and history yourself, which removes them from our database.'
          )}{' '}
          <Link to="/privacy" className={textLink}>
            How your data is used
          </Link>
        </p>
      </div>
    </div>
  );
}
