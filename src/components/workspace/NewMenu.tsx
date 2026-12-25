import {
  FileText,
  Flame,
  FolderPlus,
  Plus,
  Scale,
  Scissors,
} from 'lucide-react';

import { Menu } from '../ui/Menu';

interface NewMenuProps {
  /** Just the icon, where there is no room for words. */
  compact?: boolean;
  align?: 'start' | 'end';
  onNewProject: () => void;
  onNavigate?: () => void;
}

/** The quickest way to start something, from any page. */
export function NewMenu({
  compact = false,
  align = 'end',
  onNewProject,
  onNavigate,
}: NewMenuProps) {
  return (
    <Menu
      label="Create new"
      align={align}
      buttonClassName={`inline-flex h-11 items-center justify-center gap-2 rounded-md bg-amber text-sm font-semibold text-bg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
        compact ? 'w-11' : 'w-full px-4'
      }`}
      items={[
        {
          label: 'Write hooks',
          Icon: Scissors,
          to: '/studio/hooks?mode=generate',
          onSelect: onNavigate,
        },
        {
          label: 'Write a script',
          Icon: FileText,
          to: '/studio/scripts?new=1',
          onSelect: onNavigate,
        },
        {
          label: 'Roast a hook',
          Icon: Flame,
          to: '/studio/hooks?mode=roast',
          onSelect: onNavigate,
        },
        {
          label: 'Compare two hooks',
          Icon: Scale,
          to: '/studio/hooks?mode=compare',
          onSelect: onNavigate,
        },
        {
          label: 'New project',
          Icon: FolderPlus,
          onSelect: () => {
            onNavigate?.();
            onNewProject();
          },
        },
      ]}
    >
      <Plus size={18} aria-hidden="true" />
      {compact ? null : 'New'}
    </Menu>
  );
}
