import type { ReactNode } from 'react';

import type { ShotSize } from '../../types/production';

/** A photo or clip from this device, shown behind a scene. Never uploaded. */
export interface LocalMedia {
  url: string;
  isVideo: boolean;
}

const figures: Record<ShotSize, ReactNode> = {
  wide: (
    <>
      <path d="M0 136h90" stroke="currentColor" strokeWidth="1" />
      <circle cx="45" cy="80" r="6" />
      <path d="M37 91q8-5 16 0l2 22h-4l-1 23h-4l-1-20-1 20h-4l-1-23h-4z" />
    </>
  ),
  medium: (
    <>
      <circle cx="45" cy="72" r="15" />
      <path d="M12 160q1-61 33-64 32 3 33 64z" />
    </>
  ),
  close: (
    <>
      <ellipse cx="45" cy="82" rx="27" ry="35" />
      <path d="M-6 160q8-32 37-36h28q29 4 37 36z" />
    </>
  ),
  detail: (
    <>
      <rect x="26" y="58" width="38" height="46" rx="5" />
      <path d="M0 148l24-40q6-7 12 0l3 9-20 43H0zM90 148l-24-40q-6-7-12 0l-3 9 20 43h19z" />
    </>
  ),
};

/** One 9:16 picture of a scene: a sketch of the shot, or the creator's own. */
export function SceneFrame({
  size,
  media,
  children,
  className = '',
}: {
  size: ShotSize | '';
  media: LocalMedia | undefined;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative aspect-[9/16] overflow-hidden bg-[#1c2028] [container-type:inline-size] ${className}`}
    >
      {media ? (
        media.isVideo ? (
          <video
            src={media.url}
            muted
            loop
            playsInline
            autoPlay
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <img
            src={media.url}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )
      ) : (
        <svg
          viewBox="0 0 90 160"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full fill-current text-white/15"
        >
          {size ? figures[size] : null}
        </svg>
      )}
      {children}
    </div>
  );
}
