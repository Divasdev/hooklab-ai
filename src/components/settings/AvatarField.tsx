import { useRef, useState } from 'react';

import {
  useAvatarUrl,
  useProfile,
  useSaveAvatar,
} from '../../hooks/useAccountData';
import { cloudMessage } from '../../services/cloud';
import { prepareAvatar } from '../../utils/avatar';
import { quietButton, secondaryButton } from '../styles';
import { Avatar } from '../ui/Avatar';

/** The profile picture. It is saved as soon as one is chosen. */
export function AvatarField() {
  const { data: profile } = useProfile();
  const url = useAvatarUrl();
  const { mutate, isPending } = useSaveAvatar();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');

  const save = (picture: Blob | null): void =>
    mutate(picture, {
      onSuccess: () =>
        setMessage(picture ? 'Picture saved.' : 'Picture removed.'),
      onError: (error) => setMessage(cloudMessage(error)),
    });

  const choose = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setMessage('');
    const picture = await prepareAvatar(file);
    if (picture) save(picture);
    else
      setMessage("That file can't be used. Choose a JPG, PNG or WebP photo.");
  };

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-secondary">Picture</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Avatar name={profile?.name ?? ''} src={url} size={56} />
        <button
          type="button"
          disabled={isPending}
          onClick={() => fileRef.current?.click()}
          className={`${secondaryButton} ml-1`}
        >
          {isPending
            ? 'Saving…'
            : profile?.avatarPath
              ? 'Change picture'
              : 'Add a picture'}
        </button>
        {profile?.avatarPath ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => save(null)}
            className={quietButton}
          >
            Remove
          </button>
        ) : null}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Profile picture file"
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            // Lets the same file be picked again.
            event.target.value = '';
          }}
        />
      </div>
      <p role="status" className="mt-2 text-sm text-secondary empty:mt-0">
        {message}
      </p>
    </div>
  );
}
