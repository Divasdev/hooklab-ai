import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import {
  buildBackup,
  deleteLocalData,
  readBackup,
  restoreBackup,
} from '../utils/backup';
import { toDay } from '../utils/dates';
import { downloadTextFile } from '../utils/export';
import { ConfirmButton } from './ConfirmButton';
import { primaryButton, quietButton, secondaryButton } from './styles';

const maxBackupBytes = 8_000_000;

/** Nothing is stored on a server, so moving and deleting happen here. */
export function DataPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Map<string, unknown> | null>(null);
  const [message, setMessage] = useState('');

  const readFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setPending(null);
    const backup =
      file.size <= maxBackupBytes
        ? readBackup(await file.text().catch(() => ''))
        : null;
    if (backup) {
      setPending(backup);
      setMessage('');
    } else {
      setMessage("That file isn't a HookLab backup, or it's damaged.");
    }
  };

  return (
    <div className="max-w-[60ch] space-y-5">
      <p className="text-sm leading-6 text-secondary">
        Your profile, ideas, scripts, plan, hooks and results live in this
        browser only. Clearing site data removes them. Save a backup file to
        keep them safe or move them to another phone or computer.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => {
            downloadTextFile(
              `hooklab-backup-${toDay()}.json`,
              buildBackup(),
              'application/json',
            );
            setMessage('Backup saved. Your Pro key is not in the file.');
          }}
          className={secondaryButton}
        >
          <Download size={16} aria-hidden="true" />
          Save a backup
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={secondaryButton}
        >
          <Upload size={16} aria-hidden="true" />
          Load a backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-label="HookLab backup file"
          onChange={(event) => {
            void readFile(event.target.files?.[0]);
            // Lets the same file be picked again.
            event.target.value = '';
          }}
        />
      </div>
      {pending ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="basis-full text-sm leading-6 text-primary">
            Load this backup? It replaces what is in this browser now.
          </p>
          <button
            type="button"
            onClick={() => {
              if (restoreBackup(pending)) window.location.reload();
              else {
                setPending(null);
                setMessage(
                  "This browser didn't let HookLab save the backup. Check its storage settings.",
                );
              }
            }}
            className={primaryButton}
          >
            Load it
          </button>
          <button
            type="button"
            onClick={() => setPending(null)}
            className={quietButton}
          >
            Cancel
          </button>
        </div>
      ) : null}
      <p role="status" className="text-sm leading-6 text-secondary">
        {message}
      </p>
      <ConfirmButton
        label="Delete everything"
        question="This deletes your profile, ideas, scripts, plan, hooks, results and Pro key from this browser. It can't be undone."
        confirmLabel="Delete everything"
        onConfirm={() => {
          deleteLocalData();
          window.location.assign('/app');
        }}
      />
    </div>
  );
}
