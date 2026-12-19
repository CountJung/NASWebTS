'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import { FileInfo } from '@/types/file';
import { formatBytes, formatDateTime } from '@/lib/format';
import FileTypeIcon from './FileTypeIcon';
import FileActionsMenu, { FileItemActions, useItemMenu } from './FileActionsMenu';
import { getSelectionMode, handleItemKeyDown } from './itemInteractions';

interface FileListItemProps {
  file: FileInfo;
  itemId: string;
  selected: boolean;
  actions: FileItemActions;
  subtitle?: string;
}

function FileListItem({ file, itemId, selected, actions, subtitle }: FileListItemProps) {
  const menu = useItemMenu();
  const isFolder = file.type === 'directory';

  return (
    <TableRow
      className="selectable-item"
      data-id={itemId}
      hover
      tabIndex={0}
      aria-selected={selected}
      selected={selected}
      onClick={(event) => actions.onSelect(file, getSelectionMode(event))}
      onDoubleClick={() => actions.onOpen(file)}
      onContextMenu={menu.openFromContextMenu}
      onKeyDown={(event) => handleItemKeyDown(event, file, actions, menu)}
      sx={{
        cursor: 'pointer',
        userSelect: 'none',
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
        '& td': { borderBottomColor: 'divider' },
      }}
    >
      <TableCell padding="checkbox">
        <Checkbox
          color="primary"
          checked={selected}
          onChange={() => actions.onSelect(file, 'toggle')}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          slotProps={{ input: { 'aria-label': `Select ${file.name}` } }}
        />
      </TableCell>
      <TableCell sx={{ maxWidth: 0, width: '100%' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
          <FileTypeIcon file={file} sx={{ flexShrink: 0 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap title={file.name} sx={{ fontWeight: isFolder ? 500 : 400 }}>
              {file.name}
            </Typography>
            {subtitle && (
              <Typography variant="caption" color="text.secondary" noWrap display="block" title={subtitle}>
                {subtitle}
              </Typography>
            )}
            {/* On phones the size/date columns are hidden, so show them under the name. */}
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: { xs: 'block', sm: 'none' } }}>
              {isFolder ? formatDateTime(file.updatedAt) : `${formatBytes(file.size)} · ${formatDateTime(file.updatedAt)}`}
            </Typography>
          </Box>
        </Box>
      </TableCell>
      <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap', color: 'text.secondary' }}>
        {isFolder ? '—' : formatBytes(file.size)}
      </TableCell>
      <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap', color: 'text.secondary' }}>
        {formatDateTime(file.updatedAt)}
      </TableCell>
      <TableCell align="right" padding="none" sx={{ pr: 1 }}>
        <IconButton
          aria-label={`More actions for ${file.name}`}
          aria-haspopup="menu"
          onClick={menu.openFromButton}
          onDoubleClick={(e) => e.stopPropagation()}
          size="small"
        >
          <MoreVertIcon fontSize="small" />
        </IconButton>
        <FileActionsMenu file={file} anchor={menu.anchor} actions={actions} onClose={menu.close} />
      </TableCell>
    </TableRow>
  );
}

export default React.memo(FileListItem);
