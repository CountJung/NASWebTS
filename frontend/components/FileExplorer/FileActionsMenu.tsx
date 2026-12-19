'use client';

import * as React from 'react';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Divider from '@mui/material/Divider';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import DownloadIcon from '@mui/icons-material/Download';
import DriveFileRenameOutlineIcon from '@mui/icons-material/DriveFileRenameOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import RestoreFromTrashIcon from '@mui/icons-material/RestoreFromTrash';
import DriveFolderUploadIcon from '@mui/icons-material/DriveFolderUpload';
import type { FileInfo } from '@/types/file';

/** Actions an item can offer. Undefined handlers are hidden from the menu. */
export interface FileItemActions {
  onSelect: (file: FileInfo, mode: 'single' | 'toggle' | 'range') => void;
  onOpen: (file: FileInfo) => void;
  onDownload?: (file: FileInfo) => void;
  onRename?: (file: FileInfo) => void;
  onDelete?: (file: FileInfo) => void;
  onRestore?: (file: FileInfo) => void;
  onShowInFolder?: (file: FileInfo) => void;
  /** "trash" deletes move items to Trash, "permanent" removes them for good. */
  deleteKind?: 'trash' | 'permanent';
}

export type MenuAnchor = { element: HTMLElement } | { position: { top: number; left: number } } | null;

interface FileActionsMenuProps {
  file: FileInfo;
  anchor: MenuAnchor;
  actions: FileItemActions;
  onClose: () => void;
}

export default function FileActionsMenu({ file, anchor, actions, onClose }: FileActionsMenuProps) {
  const run = (handler?: (file: FileInfo) => void) => (event: React.MouseEvent) => {
    event.stopPropagation();
    onClose();
    handler?.(file);
  };

  const isFolder = file.type === 'directory';
  const items: React.ReactNode[] = [];

  if (isFolder && !actions.onRestore) {
    items.push(
      <MenuItem key="open" onClick={run(actions.onOpen)}>
        <ListItemIcon><FolderOpenIcon fontSize="small" /></ListItemIcon>
        <ListItemText>Open</ListItemText>
      </MenuItem>,
    );
  }
  if (actions.onRestore) {
    items.push(
      <MenuItem key="restore" onClick={run(actions.onRestore)}>
        <ListItemIcon><RestoreFromTrashIcon fontSize="small" /></ListItemIcon>
        <ListItemText>Restore</ListItemText>
      </MenuItem>,
    );
  }
  if (actions.onDownload) {
    items.push(
      <MenuItem key="download" onClick={run(actions.onDownload)}>
        <ListItemIcon><DownloadIcon fontSize="small" /></ListItemIcon>
        <ListItemText>{isFolder ? 'Download as ZIP' : 'Download'}</ListItemText>
      </MenuItem>,
    );
  }
  if (actions.onShowInFolder) {
    items.push(
      <MenuItem key="show" onClick={run(actions.onShowInFolder)}>
        <ListItemIcon><DriveFolderUploadIcon fontSize="small" /></ListItemIcon>
        <ListItemText>Show in folder</ListItemText>
      </MenuItem>,
    );
  }
  if (actions.onRename) {
    items.push(
      <MenuItem key="rename" onClick={run(actions.onRename)}>
        <ListItemIcon><DriveFileRenameOutlineIcon fontSize="small" /></ListItemIcon>
        <ListItemText>Rename</ListItemText>
      </MenuItem>,
    );
  }
  if (actions.onDelete) {
    const permanent = actions.deleteKind === 'permanent';
    items.push(<Divider key="divider" />);
    items.push(
      <MenuItem key="delete" onClick={run(actions.onDelete)} sx={{ color: 'error.main' }}>
        <ListItemIcon sx={{ color: 'inherit' }}>
          {permanent ? <DeleteForeverIcon fontSize="small" /> : <DeleteOutlineIcon fontSize="small" />}
        </ListItemIcon>
        <ListItemText>{permanent ? 'Delete permanently' : 'Move to Trash'}</ListItemText>
      </MenuItem>,
    );
  }

  return (
    <Menu
      open={anchor !== null}
      onClose={onClose}
      anchorEl={anchor && 'element' in anchor ? anchor.element : undefined}
      anchorReference={anchor && 'position' in anchor ? 'anchorPosition' : 'anchorEl'}
      anchorPosition={anchor && 'position' in anchor ? anchor.position : undefined}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      slotProps={{ list: { dense: true, 'aria-label': `Actions for ${file.name}` } }}
    >
      {items}
    </Menu>
  );
}

/** Shared state for the "more" button and right-click menu of one item. */
export function useItemMenu() {
  const [anchor, setAnchor] = React.useState<MenuAnchor>(null);

  const openFromButton = (event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    setAnchor({ element: event.currentTarget });
  };

  const openFromContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setAnchor({ position: { top: event.clientY, left: event.clientX } });
  };

  return { anchor, openFromButton, openFromContextMenu, close: () => setAnchor(null) };
}
