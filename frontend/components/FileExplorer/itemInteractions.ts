import type * as React from 'react';
import type { FileInfo } from '@/types/file';
import type { FileItemActions } from './FileActionsMenu';

export function getSelectionMode(event: React.MouseEvent | React.KeyboardEvent): 'single' | 'toggle' | 'range' {
  if (event.shiftKey) return 'range';
  if (event.ctrlKey || event.metaKey) return 'toggle';
  return 'single';
}

/** Keyboard support shared by grid cards and list rows. */
export function handleItemKeyDown(
  event: React.KeyboardEvent,
  file: FileInfo,
  actions: FileItemActions,
  menu: { openFromButton: (event: React.MouseEvent<HTMLElement>) => void },
) {
  if (event.target !== event.currentTarget) return;

  switch (event.key) {
    case 'Enter':
      event.preventDefault();
      actions.onOpen(file);
      break;
    case ' ':
      event.preventDefault();
      actions.onSelect(file, event.shiftKey ? 'range' : 'toggle');
      break;
    case 'ContextMenu':
    case 'F10':
      if (event.key === 'F10' && !event.shiftKey) return;
      event.preventDefault();
      menu.openFromButton({
        currentTarget: event.currentTarget,
        stopPropagation: () => undefined,
      } as unknown as React.MouseEvent<HTMLElement>);
      break;
    case 'F2':
      if (actions.onRename) {
        event.preventDefault();
        actions.onRename(file);
      }
      break;
    default:
      break;
  }
}
