import * as React from 'react';

export type ViewMode = 'grid' | 'list';
export type SortKey = 'name' | 'updatedAt' | 'size';
export type SortDirection = 'asc' | 'desc';
export type ExplorerMode = 'files' | 'recent' | 'trash';

export interface SortState {
  key: SortKey;
  direction: SortDirection;
}

interface StoredPreferences {
  version: 1;
  viewMode: ViewMode;
  sort: Record<ExplorerMode, SortState>;
}

const STORAGE_KEY = 'naswebts.explorer.preferences';

const DEFAULT_PREFERENCES: StoredPreferences = {
  version: 1,
  viewMode: 'grid',
  sort: {
    files: { key: 'name', direction: 'asc' },
    recent: { key: 'updatedAt', direction: 'desc' },
    trash: { key: 'updatedAt', direction: 'desc' },
  },
};

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function getSnapshot(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

const isSortState = (value: unknown): value is SortState =>
  typeof value === 'object' &&
  value !== null &&
  ['name', 'updatedAt', 'size'].includes((value as SortState).key) &&
  ['asc', 'desc'].includes((value as SortState).direction);

function parse(raw: string | null): StoredPreferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const value = JSON.parse(raw) as Partial<StoredPreferences>;
    if (value.version !== 1) return DEFAULT_PREFERENCES;
    return {
      version: 1,
      viewMode: value.viewMode === 'list' ? 'list' : 'grid',
      sort: {
        files: isSortState(value.sort?.files) ? value.sort.files : DEFAULT_PREFERENCES.sort.files,
        recent: isSortState(value.sort?.recent) ? value.sort.recent : DEFAULT_PREFERENCES.sort.recent,
        trash: isSortState(value.sort?.trash) ? value.sort.trash : DEFAULT_PREFERENCES.sort.trash,
      },
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/** View mode and per-view sort order, kept in versioned localStorage so they survive reloads. */
export function useExplorerPreferences(mode: ExplorerMode) {
  const raw = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const preferences = React.useMemo(() => parse(raw), [raw]);

  const save = React.useCallback(
    (next: StoredPreferences) => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage can be unavailable (private mode, quota); preferences then last for this page only.
      }
      listeners.forEach((listener) => listener());
    },
    [],
  );

  const setViewMode = React.useCallback(
    (viewMode: ViewMode) => save({ ...preferences, viewMode }),
    [preferences, save],
  );

  const setSort = React.useCallback(
    (sort: SortState) => save({ ...preferences, sort: { ...preferences.sort, [mode]: sort } }),
    [mode, preferences, save],
  );

  return { viewMode: preferences.viewMode, sort: preferences.sort[mode], setViewMode, setSort };
}
