'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Snackbar from '@mui/material/Snackbar';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import LinearProgress from '@mui/material/LinearProgress';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Checkbox from '@mui/material/Checkbox';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableSortLabel from '@mui/material/TableSortLabel';
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import DownloadIcon from '@mui/icons-material/Download';
import RestoreFromTrashIcon from '@mui/icons-material/RestoreFromTrash';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewListIcon from '@mui/icons-material/ViewList';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import SelectAllIcon from '@mui/icons-material/SelectAll';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import HomeIcon from '@mui/icons-material/Home';
import { useDropzone } from 'react-dropzone';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/errors';
import { downloadAsZip, downloadFile } from '@/lib/download';
import { FileInfo } from '@/types/file';
import { UserRole } from '@/types/user';
import { useAuth } from '@/context/AuthContext';
import { useDragSelect } from '@/hooks/useDragSelect';
import { ExplorerMode, SortKey, SortState, useExplorerPreferences } from '@/hooks/useExplorerPreferences';
import { UploadResult, useUploadQueue } from '@/hooks/useUploadQueue';
import FileGridItem from './FileGridItem';
import FileListItem from './FileListItem';
import BreadcrumbsNav from './BreadcrumbsNav';
import NameDialog from './NameDialog';
import ConfirmDialog from './ConfirmDialog';
import type { FileItemActions } from './FileActionsMenu';
import EmptyState from './EmptyState';
import SortMenuButton from './SortMenuButton';
import { visuallyHidden } from '@/lib/a11y';

interface FileExplorerProps {
  mode?: ExplorerMode;
}

interface BulkResult {
  succeeded: string[];
  failed: { name: string; reason: string }[];
}

type Notice = { key: number; message: string; severity: 'success' | 'info' | 'warning' | 'error' };

const GRID_ITEM_SIZE = { xs: 6, sm: 4, md: 3, lg: 2 } as const;
const SORT_LABELS: Record<SortKey, string> = { name: 'Name', updatedAt: 'Date modified', size: 'Size' };
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const MODE_HEADERS: Record<Exclude<ExplorerMode, 'files'>, { title: string; description: string; icon: React.ReactNode }> = {
  recent: {
    title: 'Recent files',
    description: 'The 20 most recently modified files across your storage.',
    icon: <AccessTimeIcon />,
  },
  trash: {
    title: 'Trash',
    description: 'Deleted items stay here until you restore them or delete them permanently.',
    icon: <DeleteOutlineIcon />,
  },
};

function joinPath(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`;
}

function parentFolderLabel(relativePath: string | undefined): string | undefined {
  if (!relativePath) return undefined;
  const parts = relativePath.split('/').filter(Boolean);
  parts.pop();
  return parts.length === 0 ? 'in Home' : `in /${parts.join('/')}`;
}

function originalFolderLabel(originalPath: string | undefined): string | undefined {
  if (!originalPath) return undefined;
  const parts = originalPath.split('/').filter(Boolean);
  parts.pop();
  return parts.length === 0 ? 'from Home' : `from /${parts.join('/')}`;
}

function sortFiles(files: FileInfo[], sort: SortState): FileInfo[] {
  const factor = sort.direction === 'asc' ? 1 : -1;
  return [...files].sort((a, b) => {
    // Folders always come first, like in desktop file managers.
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    let result = 0;
    if (sort.key === 'size') result = a.size - b.size;
    else if (sort.key === 'updatedAt') result = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
    if (result === 0) result = collator.compare(a.name, b.name);
    return result * factor;
  });
}

function pluralize(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export default function FileExplorer({ mode = 'files' }: FileExplorerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentPath = searchParams.get('path') || '/';
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canWrite = user?.role === UserRole.ADMIN || user?.role === UserRole.USER;

  const { viewMode, setViewMode, sort, setSort } = useExplorerPreferences(mode);
  const [search, setSearch] = React.useState('');

  // Selection is scoped to the folder/view it was made in, so navigating away clears it without an effect.
  const scope = `${mode}:${currentPath}`;
  const [selection, setSelection] = React.useState<{ scope: string; ids: Set<string>; anchorId: string | null }>({
    scope,
    ids: new Set(),
    anchorId: null,
  });
  const selectedIds = React.useMemo(
    () => (selection.scope === scope ? selection.ids : new Set<string>()),
    [selection, scope],
  );

  const [notice, setNotice] = React.useState<Notice | null>(null);
  const notify = React.useCallback((message: string, severity: Notice['severity'] = 'success') => {
    setNotice({ key: Date.now(), message, severity });
  }, []);

  const [createFolderOpen, setCreateFolderOpen] = React.useState(false);
  const [renameTarget, setRenameTarget] = React.useState<FileInfo | null>(null);
  const [deleteTargets, setDeleteTargets] = React.useState<FileInfo[] | null>(null);
  const [isDownloading, setIsDownloading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const queryKey = React.useMemo(
    () => (mode === 'files' ? ['files', mode, currentPath] : ['files', mode]),
    [mode, currentPath],
  );

  const { data: files, isLoading, isFetching, error, refetch } = useQuery<FileInfo[]>({
    queryKey,
    queryFn: async () => {
      if (mode === 'recent') return (await api.get('/files/recent')).data;
      if (mode === 'trash') return (await api.get('/files/trash')).data;
      return (await api.get('/files', { params: { path: currentPath } })).data;
    },
    retry: false,
  });

  const getItemId = React.useCallback((file: FileInfo) => file.path ?? file.name, []);

  /** API path for an item, or null when the view doesn't know where it lives. */
  const getItemPath = React.useCallback(
    (file: FileInfo): string | null => {
      if (mode === 'trash') return `/.trash/${file.name}`;
      if (mode === 'recent') return file.path ? `/${file.path}` : null;
      return joinPath(currentPath, file.name);
    },
    [mode, currentPath],
  );

  const visibleFiles = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = query ? (files ?? []).filter((f) => f.name.toLowerCase().includes(query)) : files ?? [];
    return sortFiles(filtered, sort);
  }, [files, search, sort]);

  const selectedFiles = React.useMemo(
    () => visibleFiles.filter((f) => selectedIds.has(getItemId(f))),
    [visibleFiles, selectedIds, getItemId],
  );

  const setSelectedIds = React.useCallback(
    (ids: Set<string>, anchorId: string | null = null) => setSelection({ scope, ids, anchorId }),
    [scope],
  );
  const clearSelection = React.useCallback(() => setSelectedIds(new Set()), [setSelectedIds]);
  const selectAll = React.useCallback(
    () => setSelectedIds(new Set(visibleFiles.map(getItemId))),
    [setSelectedIds, visibleFiles, getItemId],
  );

  // ---------- Drag (rubber-band) selection ----------
  const dragBaseRef = React.useRef<Set<string> | null>(null);
  const { isSelecting, selectionBox, handleMouseDown: handleDragMouseDown } = useDragSelect(containerRef, {
    onSelectionChange: (dragSelection) => {
      const base = dragBaseRef.current;
      setSelectedIds(base ? new Set([...base, ...dragSelection]) : dragSelection);
    },
    onDragStart: (e) => {
      if (e.ctrlKey || e.metaKey) {
        dragBaseRef.current = selectedIds;
      } else {
        dragBaseRef.current = null;
        clearSelection();
      }
    },
    itemSelector: '.selectable-item',
  });

  // ---------- Mutations ----------
  const invalidateFiles = React.useCallback(
    () => queryClient.invalidateQueries({ queryKey: ['files'] }),
    [queryClient],
  );

  const createFolderMutation = useMutation({
    mutationFn: (name: string) => api.post('/files/mkdir', { path: currentPath, name }),
    onSuccess: (_data, name) => {
      setCreateFolderOpen(false);
      notify(`Created folder "${name}"`);
      void invalidateFiles();
    },
    onError: (err) => notify(getApiErrorMessage(err, 'Failed to create folder'), 'error'),
  });

  const renameMutation = useMutation({
    mutationFn: ({ file, newName }: { file: FileInfo; newName: string }) =>
      api.patch('/files/rename', { path: joinPath(currentPath, file.name), newName }),
    onSuccess: (_data, { newName }) => {
      setRenameTarget(null);
      notify(`Renamed to "${newName}"`);
      void invalidateFiles();
    },
    onError: (err) => notify(getApiErrorMessage(err, 'Failed to rename'), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (targets: FileInfo[]) => {
      const pathToName = new Map<string, string>();
      targets.forEach((file) => {
        const path = getItemPath(file);
        if (path) pathToName.set(path, file.name);
      });
      const { data } = await api.post<BulkResult>('/files/delete-multiple', { paths: [...pathToName.keys()] });
      return {
        total: targets.length,
        failed: data.failed.map((f) => pathToName.get(f.name) ?? f.name),
      };
    },
    onSuccess: ({ total, failed }) => {
      setDeleteTargets(null);
      clearSelection();
      void invalidateFiles();
      const done = total - failed.length;
      const verb = mode === 'trash' ? 'Deleted' : 'Moved';
      const suffix = mode === 'trash' ? ' permanently' : ' to Trash';
      if (failed.length === 0) notify(`${verb} ${pluralize(done, 'item')}${suffix}`);
      else notify(`${verb} ${done} of ${total}. Could not delete: ${failed.join(', ')}`, 'warning');
    },
    onError: (err) => notify(getApiErrorMessage(err, 'Failed to delete'), 'error'),
  });

  const restoreMutation = useMutation({
    mutationFn: async (targets: FileInfo[]) => {
      const { data } = await api.post<BulkResult>('/files/restore-multiple', {
        fileNames: targets.map((f) => f.name),
      });
      return data;
    },
    onSuccess: ({ succeeded, failed }) => {
      clearSelection();
      void invalidateFiles();
      if (failed.length === 0) {
        notify(`Restored ${pluralize(succeeded.length, 'item')} to the original folder`);
      } else {
        notify(
          `Restored ${succeeded.length}, failed ${failed.length}: ${failed[0].name} (${failed[0].reason})`,
          succeeded.length > 0 ? 'warning' : 'error',
        );
      }
    },
    onError: (err) => {
      void invalidateFiles();
      notify(getApiErrorMessage(err, 'Failed to restore'), 'error');
    },
  });
  const restoreFiles = restoreMutation.mutate;

  const handleUploadFinished = React.useCallback(
    (result: UploadResult) => {
      void invalidateFiles();
      if (result.failed.length === 0) {
        notify(`Uploaded ${pluralize(result.uploaded, 'file')}`);
      } else {
        const first = result.failed[0];
        const more = result.failed.length > 1 ? ` and ${result.failed.length - 1} more` : '';
        notify(
          `Uploaded ${result.uploaded}, failed ${result.failed.length}: ${first.name} (${first.reason})${more}`,
          result.uploaded > 0 ? 'warning' : 'error',
        );
      }
    },
    [invalidateFiles, notify],
  );
  const upload = useUploadQueue(handleUploadFinished);

  // ---------- Actions ----------
  const navigate = React.useCallback(
    (path: string) => {
      router.push(path === '/' ? '/' : `/?path=${encodeURIComponent(path)}`);
    },
    [router],
  );

  const download = React.useCallback(
    async (targets: FileInfo[]) => {
      const paths = targets.map(getItemPath).filter((p): p is string => Boolean(p));
      if (paths.length === 0) {
        notify('This item cannot be downloaded from here.', 'error');
        return;
      }
      setIsDownloading(true);
      try {
        if (targets.length === 1 && targets[0].type === 'file') {
          await downloadFile(paths[0]);
        } else {
          await downloadAsZip(paths);
          notify('The ZIP file is being prepared. Your browser will show its progress.', 'info');
        }
      } catch (err) {
        notify(getApiErrorMessage(err, 'Download failed'), 'error');
      } finally {
        setIsDownloading(false);
      }
    },
    [getItemPath, notify],
  );

  const openItem = React.useCallback(
    (file: FileInfo) => {
      if (file.type === 'directory') {
        if (mode === 'files') navigate(joinPath(currentPath, file.name));
        else if (mode === 'trash') notify('Restore this folder to open it.', 'info');
        return;
      }
      void download([file]);
    },
    [mode, currentPath, navigate, notify, download],
  );

  const handleSelect = React.useCallback(
    (file: FileInfo, how: 'single' | 'toggle' | 'range') => {
      const id = getItemId(file);
      setSelection((prev) => {
        const current = prev.scope === scope ? prev : { scope, ids: new Set<string>(), anchorId: null };
        if (how === 'range' && current.anchorId) {
          const ids = visibleFiles.map(getItemId);
          const from = ids.indexOf(current.anchorId);
          const to = ids.indexOf(id);
          if (from !== -1 && to !== -1) {
            const [start, end] = from < to ? [from, to] : [to, from];
            return { scope, ids: new Set(ids.slice(start, end + 1)), anchorId: current.anchorId };
          }
        }
        if (how === 'toggle' || how === 'range') {
          const ids = new Set(current.ids);
          if (ids.has(id)) ids.delete(id);
          else ids.add(id);
          return { scope, ids, anchorId: id };
        }
        return { scope, ids: new Set([id]), anchorId: id };
      });
    },
    [getItemId, scope, visibleFiles],
  );

  // Shift+Arrow on an item extends the selection to the newly focused item.
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const onRangeSelect = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      const file = visibleFiles.find((f) => getItemId(f) === id);
      if (file) handleSelect(file, 'range');
    };
    container.addEventListener('explorer-range-select', onRangeSelect);
    return () => container.removeEventListener('explorer-range-select', onRangeSelect);
  }, [visibleFiles, getItemId, handleSelect]);

  const itemActions = React.useMemo<FileItemActions>(() => {
    const actions: FileItemActions = {
      onSelect: handleSelect,
      onOpen: openItem,
      onDownload: (file) => void download([file]),
    };
    if (mode === 'files' && canWrite) {
      actions.onRename = setRenameTarget;
      actions.onDelete = (file) => setDeleteTargets([file]);
      actions.deleteKind = 'trash';
    }
    if (mode === 'trash' && canWrite) {
      actions.onRestore = (file) => restoreFiles([file]);
      actions.onDelete = (file) => setDeleteTargets([file]);
      actions.deleteKind = 'permanent';
    }
    if (mode === 'recent') {
      actions.onShowInFolder = (file) => {
        if (!file.path) return;
        const parts = file.path.split('/').filter(Boolean);
        parts.pop();
        navigate(parts.length ? `/${parts.join('/')}` : '/');
      };
    }
    return actions;
  }, [handleSelect, openItem, download, mode, canWrite, navigate, restoreFiles]);

  // ---------- Upload / drop ----------
  const canUpload = mode === 'files' && canWrite;
  const enqueueUpload = upload.enqueue;
  const onDrop = React.useCallback(
    (accepted: File[]) => {
      if (canUpload) enqueueUpload(accepted, currentPath);
    },
    [canUpload, enqueueUpload, currentPath],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    noClick: true,
    noKeyboard: true,
    disabled: !canUpload,
  });

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      enqueueUpload(Array.from(e.target.files), currentPath);
    }
    e.target.value = '';
  };

  // ---------- Keyboard shortcuts ----------
  const dialogOpen = createFolderOpen || renameTarget !== null || deleteTargets !== null;
  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (dialogOpen) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]')) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        selectAll();
      } else if (event.key === 'Escape' && selectedIds.size > 0) {
        clearSelection();
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedFiles.length > 0 && itemActions.onDelete) {
        event.preventDefault();
        setDeleteTargets(selectedFiles);
      } else if (event.key === 'F2' && selectedFiles.length === 1 && itemActions.onRename) {
        event.preventDefault();
        setRenameTarget(selectedFiles[0]);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [dialogOpen, selectAll, clearSelection, selectedIds, selectedFiles, itemActions]);

  // ---------- Render helpers ----------
  const rootProps = getRootProps({ onMouseDown: handleDragMouseDown });
  const existingNames = React.useMemo(() => (files ?? []).map((f) => f.name), [files]);
  const selectionCount = selectedFiles.length;
  const allVisibleSelected = visibleFiles.length > 0 && selectionCount === visibleFiles.length;
  const isNotFound =
    mode === 'files' &&
    typeof error === 'object' &&
    error !== null &&
    (error as { response?: { status?: number } }).response?.status === 404;

  const toggleSortFromHeader = (key: SortKey) => {
    setSort({ key, direction: sort.key === key && sort.direction === 'asc' ? 'desc' : 'asc' });
  };

  const header =
    mode === 'files' ? (
      <BreadcrumbsNav currentPath={currentPath} onNavigate={navigate} />
    ) : (
      <Box>
        <Typography variant="h6" component="h1" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {MODE_HEADERS[mode].icon}
          {MODE_HEADERS[mode].title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {MODE_HEADERS[mode].description}
        </Typography>
      </Box>
    );

  const itemSubtitle = (file: FileInfo) => {
    if (mode === 'recent') return parentFolderLabel(file.path);
    if (mode === 'trash') return originalFolderLabel(file.originalPath);
    return undefined;
  };

  const renderEmptyState = () => {
    if (search.trim()) {
      return (
        <EmptyState
          icon={<SearchIcon sx={{ fontSize: 48 }} />}
          title={`No items match "${search.trim()}"`}
          action={<Button onClick={() => setSearch('')}>Clear filter</Button>}
        />
      );
    }
    if (mode === 'trash') {
      return (
        <EmptyState
          icon={<DeleteOutlineIcon sx={{ fontSize: 48 }} />}
          title="Trash is empty"
          description="Items you delete from Files will appear here."
        />
      );
    }
    if (mode === 'recent') {
      return (
        <EmptyState
          icon={<AccessTimeIcon sx={{ fontSize: 48 }} />}
          title="No recent files yet"
          description="Files you upload or change will show up here."
        />
      );
    }
    return (
      <EmptyState
        icon={<FolderOpenIcon sx={{ fontSize: 48 }} />}
        title="This folder is empty"
        description={canUpload ? 'Drag files here, or use the buttons below.' : undefined}
        action={
          canUpload && (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Button variant="contained" startIcon={<CloudUploadIcon />} onClick={() => fileInputRef.current?.click()}>
                Upload files
              </Button>
              <Button variant="outlined" startIcon={<CreateNewFolderIcon />} onClick={() => setCreateFolderOpen(true)}>
                New folder
              </Button>
            </Box>
          )
        }
      />
    );
  };

  const renderContent = () => {
    if (isLoading) {
      return viewMode === 'grid' ? (
        <Grid container spacing={2}>
          {Array.from({ length: 12 }, (_, i) => (
            <Grid size={GRID_ITEM_SIZE} key={i}>
              <Skeleton variant="rounded" height={150} />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Paper variant="outlined">
          {Array.from({ length: 8 }, (_, i) => (
            <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, py: 1.25 }}>
              <Skeleton variant="circular" width={24} height={24} />
              <Skeleton width="40%" />
              <Box sx={{ flexGrow: 1 }} />
              <Skeleton width={80} />
            </Box>
          ))}
        </Paper>
      );
    }

    if (error) {
      return (
        <Alert
          severity="error"
          variant="outlined"
          action={
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              {isNotFound && currentPath !== '/' && (
                <Button color="inherit" size="small" startIcon={<HomeIcon />} onClick={() => navigate('/')}>
                  Home
                </Button>
              )}
              <Button color="inherit" size="small" startIcon={<RefreshIcon />} onClick={() => void refetch()}>
                Retry
              </Button>
            </Box>
          }
        >
          <AlertTitle>{isNotFound ? 'Folder not found' : 'Could not load this view'}</AlertTitle>
          {getApiErrorMessage(error, 'Unknown error')}
        </Alert>
      );
    }

    if (visibleFiles.length === 0) return renderEmptyState();

    if (viewMode === 'grid') {
      return (
        <Grid container spacing={2} role="listbox" aria-multiselectable="true" aria-label="Files" data-explorer-items>
          {visibleFiles.map((file) => {
            const id = getItemId(file);
            return (
              <Grid size={GRID_ITEM_SIZE} key={id}>
                <FileGridItem
                  file={file}
                  itemId={id}
                  selected={selectedIds.has(id)}
                  actions={itemActions}
                  subtitle={itemSubtitle(file)}
                />
              </Grid>
            );
          })}
        </Grid>
      );
    }

    return (
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="Files">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  indeterminate={selectionCount > 0 && !allVisibleSelected}
                  checked={allVisibleSelected}
                  onChange={() => (allVisibleSelected ? clearSelection() : selectAll())}
                  slotProps={{ input: { 'aria-label': 'Select all' } }}
                />
              </TableCell>
              {(['name', 'size', 'updatedAt'] as SortKey[]).map((key) => (
                <TableCell
                  key={key}
                  align={key === 'name' ? 'left' : 'right'}
                  sortDirection={sort.key === key ? sort.direction : false}
                  sx={key === 'name' ? undefined : { display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}
                >
                  <TableSortLabel
                    active={sort.key === key}
                    direction={sort.key === key ? sort.direction : 'asc'}
                    onClick={() => toggleSortFromHeader(key)}
                  >
                    {SORT_LABELS[key]}
                  </TableSortLabel>
                </TableCell>
              ))}
              <TableCell align="right" width={48}>
                <Box component="span" sx={visuallyHidden}>
                  Actions
                </Box>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody data-explorer-items>
            {visibleFiles.map((file) => {
              const id = getItemId(file);
              return (
                <FileListItem
                  key={id}
                  file={file}
                  itemId={id}
                  selected={selectedIds.has(id)}
                  actions={itemActions}
                  subtitle={itemSubtitle(file)}
                />
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  const deletePermanent = mode === 'trash';
  const deleteCount = deleteTargets?.length ?? 0;

  return (
    <Box {...rootProps} ref={containerRef} sx={{ minHeight: 'calc(100vh - 140px)', position: 'relative', outline: 'none' }}>
      <input {...getInputProps()} />
      <input type="file" multiple ref={fileInputRef} hidden onChange={handleFileInputChange} />

      {isSelecting && selectionBox && (
        <Box
          sx={{
            position: 'absolute',
            left: selectionBox.left,
            top: selectionBox.top,
            width: selectionBox.width,
            height: selectionBox.height,
            border: '1px solid',
            borderColor: 'primary.main',
            bgcolor: 'primary.main',
            opacity: 0.12,
            pointerEvents: 'none',
            zIndex: 9999,
          }}
        />
      )}

      {isDragActive && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            bgcolor: 'background.paper',
            opacity: 0.94,
            zIndex: 10,
            border: '2px dashed',
            borderColor: 'primary.main',
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Box sx={{ textAlign: 'center', color: 'primary.main', px: 2 }}>
            <CloudUploadIcon sx={{ fontSize: 64, mb: 1 }} />
            <Typography variant="h6">Drop files to upload</Typography>
            <Typography variant="body2" color="text.secondary">
              They will be saved to {currentPath === '/' ? 'Home' : currentPath}
            </Typography>
          </Box>
        </Box>
      )}

      {/* Header: location + primary actions */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>{header}</Box>
        {canUpload && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="outlined" startIcon={<CreateNewFolderIcon />} onClick={() => setCreateFolderOpen(true)}>
              New folder
            </Button>
            <Button variant="contained" startIcon={<CloudUploadIcon />} onClick={() => fileInputRef.current?.click()}>
              Upload
            </Button>
          </Box>
        )}
      </Box>

      {/* Toolbar: selection actions, or filter / sort / view */}
      <Paper
        variant="outlined"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1,
          py: 0.75,
          mb: 2,
          minHeight: 56,
          flexWrap: 'wrap',
          position: 'sticky',
          top: { xs: 64, sm: 72 },
          zIndex: 5,
          bgcolor: selectionCount > 0 ? 'action.selected' : 'background.paper',
          backdropFilter: 'blur(8px)',
        }}
      >
        {selectionCount > 0 ? (
          <>
            <Tooltip title="Clear selection (Esc)">
              <IconButton onClick={clearSelection} aria-label="Clear selection" size="small">
                <CloseIcon />
              </IconButton>
            </Tooltip>
            <Typography variant="subtitle2" sx={{ mr: 'auto' }} aria-live="polite">
              {selectionCount} selected
            </Typography>
            {!allVisibleSelected && (
              <Button size="small" startIcon={<SelectAllIcon />} onClick={selectAll}>
                Select all
              </Button>
            )}
            {itemActions.onRestore && (
              <Button
                size="small"
                startIcon={<RestoreFromTrashIcon />}
                onClick={() => restoreFiles(selectedFiles)}
                disabled={restoreMutation.isPending}
              >
                Restore
              </Button>
            )}
            <Button size="small" startIcon={<DownloadIcon />} onClick={() => void download(selectedFiles)} disabled={isDownloading}>
              {selectionCount > 1 || selectedFiles[0]?.type === 'directory' ? 'Download ZIP' : 'Download'}
            </Button>
            {itemActions.onDelete && (
              <Button
                size="small"
                color="error"
                startIcon={deletePermanent ? <DeleteForeverIcon /> : <DeleteOutlineIcon />}
                onClick={() => setDeleteTargets(selectedFiles)}
              >
                {deletePermanent ? 'Delete permanently' : 'Move to Trash'}
              </Button>
            )}
          </>
        ) : (
          <>
            <TextField
              size="small"
              placeholder={mode === 'files' ? 'Filter this folder' : 'Filter'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearch('');
              }}
              sx={{ flex: '1 1 200px', maxWidth: 360 }}
              slotProps={{
                htmlInput: { 'aria-label': 'Filter items by name' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: search ? (
                    <InputAdornment position="end">
                      <IconButton size="small" aria-label="Clear filter" onClick={() => setSearch('')}>
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                },
              }}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mr: 'auto', display: { xs: 'none', md: 'block' } }}>
              {files ? pluralize(visibleFiles.length, 'item') : ''}
            </Typography>
            <Tooltip title="Refresh">
              <span>
                <IconButton onClick={() => void refetch()} disabled={isFetching} aria-label="Refresh">
                  <RefreshIcon />
                </IconButton>
              </span>
            </Tooltip>
            <SortMenuButton sort={sort} labels={SORT_LABELS} onChange={setSort} />
            <ToggleButtonGroup
              size="small"
              exclusive
              value={viewMode}
              onChange={(_e, value) => value && setViewMode(value)}
              aria-label="View mode"
            >
              <ToggleButton value="grid" aria-label="Grid view">
                <GridViewIcon fontSize="small" />
              </ToggleButton>
              <ToggleButton value="list" aria-label="List view">
                <ViewListIcon fontSize="small" />
              </ToggleButton>
            </ToggleButtonGroup>
          </>
        )}
      </Paper>

      {upload.progress && (
        <Paper variant="outlined" sx={{ p: 1.5, mb: 2 }} role="status" aria-live="polite">
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 1 }}>
            <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
              Uploading {upload.progress.completed + 1} of {upload.progress.total}: <strong>{upload.progress.currentName}</strong>
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {upload.progress.percent}%
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={((upload.progress.completed + upload.progress.percent / 100) / upload.progress.total) * 100}
          />
        </Paper>
      )}

      {isFetching && !isLoading && <LinearProgress sx={{ mb: 1, height: 2 }} />}

      {renderContent()}

      <NameDialog
        open={createFolderOpen}
        title="New folder"
        label="Folder name"
        confirmLabel="Create"
        initialValue=""
        existingNames={existingNames}
        onClose={() => setCreateFolderOpen(false)}
        onSubmit={(name) => createFolderMutation.mutate(name)}
      />

      <NameDialog
        open={renameTarget !== null}
        title={`Rename ${renameTarget?.type === 'directory' ? 'folder' : 'file'}`}
        label="New name"
        confirmLabel="Rename"
        initialValue={renameTarget?.name ?? ''}
        existingNames={existingNames}
        onClose={() => setRenameTarget(null)}
        onSubmit={(newName) => renameTarget && renameMutation.mutate({ file: renameTarget, newName })}
      />

      <ConfirmDialog
        open={deleteTargets !== null}
        title={
          deletePermanent
            ? `Delete ${deleteCount === 1 ? 'this item' : pluralize(deleteCount, 'item')} permanently?`
            : `Move ${deleteCount === 1 ? 'this item' : pluralize(deleteCount, 'item')} to Trash?`
        }
        content={
          <>
            {deleteCount === 1 ? (
              <strong>{deleteTargets?.[0]?.name}</strong>
            ) : (
              <>
                <strong>
                  {deleteTargets
                    ?.slice(0, 3)
                    .map((f) => f.name)
                    .join(', ')}
                </strong>
                {deleteCount > 3 && ` and ${deleteCount - 3} more`}
              </>
            )}
            {deletePermanent
              ? ' will be deleted for good. This cannot be undone.'
              : ' will be moved to Trash. You can restore from Trash later.'}
          </>
        }
        confirmLabel={deletePermanent ? 'Delete permanently' : 'Move to Trash'}
        confirmColor={deletePermanent ? 'error' : 'warning'}
        loading={deleteMutation.isPending}
        onClose={() => setDeleteTargets(null)}
        onConfirm={() => deleteTargets && deleteMutation.mutate(deleteTargets)}
      />

      <Snackbar
        key={notice?.key}
        open={notice !== null}
        autoHideDuration={notice?.severity === 'error' ? 8000 : 4000}
        onClose={(_e, reason) => {
          if (reason !== 'clickaway') setNotice(null);
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert onClose={() => setNotice(null)} severity={notice?.severity ?? 'info'} variant="filled" sx={{ width: '100%' }}>
          {notice?.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
