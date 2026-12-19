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
    case 'ArrowRight':
    case 'ArrowLeft':
    case 'ArrowDown':
    case 'ArrowUp':
    case 'Home':
    case 'End': {
      const next = findNeighbour(event.currentTarget as HTMLElement, event.key);
      if (next) {
        event.preventDefault();
        next.focus();
        if (event.shiftKey) {
          const id = next.getAttribute('data-id');
          if (id) next.dispatchEvent(new CustomEvent('explorer-range-select', { bubbles: true, detail: id }));
        }
      }
      break;
    }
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

/**
 * Finds the item to move focus to. In the grid, Up/Down jump to the item in the row above/below
 * (closest horizontally); in the list they move one row.
 */
function findNeighbour(current: HTMLElement, key: string): HTMLElement | null {
  const container = current.closest('[data-explorer-items]');
  if (!container) return null;
  const items = Array.from(container.querySelectorAll<HTMLElement>('.selectable-item'));
  const index = items.indexOf(current);
  if (index === -1) return null;

  if (key === 'Home') return items[0] ?? null;
  if (key === 'End') return items[items.length - 1] ?? null;
  if (key === 'ArrowRight') return items[index + 1] ?? null;
  if (key === 'ArrowLeft') return items[index - 1] ?? null;

  const rect = current.getBoundingClientRect();
  const down = key === 'ArrowDown';
  const candidates = items.filter((item) => {
    const r = item.getBoundingClientRect();
    return down ? r.top > rect.top + rect.height / 2 : r.bottom < rect.bottom - rect.height / 2;
  });
  if (candidates.length === 0) return null;
  // Nearest row first, then the closest column within that row.
  const rowTop = down
    ? Math.min(...candidates.map((c) => c.getBoundingClientRect().top))
    : Math.max(...candidates.map((c) => c.getBoundingClientRect().top));
  const row = candidates.filter((c) => Math.abs(c.getBoundingClientRect().top - rowTop) < 2);
  const center = rect.left + rect.width / 2;
  return row.reduce((best, item) => {
    const r = item.getBoundingClientRect();
    const b = best.getBoundingClientRect();
    return Math.abs(r.left + r.width / 2 - center) < Math.abs(b.left + b.width / 2 - center) ? item : best;
  });
}
