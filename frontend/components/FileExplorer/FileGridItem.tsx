'use client';

import * as React from 'react';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import Checkbox from '@mui/material/Checkbox';
import Tooltip from '@mui/material/Tooltip';
import { FileInfo } from '@/types/file';
import { formatBytes, formatDate } from '@/lib/format';
import FileTypeIcon from './FileTypeIcon';
import FileActionsMenu, { FileItemActions, useItemMenu } from './FileActionsMenu';
import { getSelectionMode, handleItemKeyDown } from './itemInteractions';

interface FileGridItemProps {
  file: FileInfo;
  itemId: string;
  selected: boolean;
  actions: FileItemActions;
  /** Secondary line shown under the name, e.g. the containing folder in Recent. */
  subtitle?: string;
}

function FileGridItem({ file, itemId, selected, actions, subtitle }: FileGridItemProps) {
  const menu = useItemMenu();
  const isFolder = file.type === 'directory';
  const meta = isFolder ? formatDate(file.updatedAt) : `${formatBytes(file.size)} · ${formatDate(file.updatedAt)}`;

  return (
    <Card
      className="selectable-item"
      data-id={itemId}
      role="option"
      aria-selected={selected}
      aria-label={`${isFolder ? 'Folder' : 'File'} ${file.name}`}
      tabIndex={0}
      variant="outlined"
      onClick={(event) => actions.onSelect(file, getSelectionMode(event))}
      onDoubleClick={() => actions.onOpen(file)}
      onContextMenu={menu.openFromContextMenu}
      onKeyDown={(event) => handleItemKeyDown(event, file, actions, menu)}
      sx={{
        cursor: 'pointer',
        userSelect: 'none',
        height: '100%',
        // Lets the browser skip rendering off-screen cards in very large folders.
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 180px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        px: 1.5,
        pt: 3,
        pb: 1.5,
        position: 'relative',
        borderColor: selected ? 'primary.main' : 'divider',
        bgcolor: selected ? 'action.selected' : 'background.paper',
        transition: (theme) => theme.transitions.create(['border-color', 'box-shadow', 'background-color']),
        '&:hover': { borderColor: 'primary.light', boxShadow: 2 },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
        // Reveal the checkbox and menu on hover/focus; always show on touch devices.
        '& .item-control': { opacity: selected ? 1 : 0, transition: 'opacity 120ms' },
        '&:hover .item-control, &:focus-within .item-control': { opacity: 1 },
        '@media (hover: none)': { '& .item-control': { opacity: 1 } },
      }}
    >
      <Checkbox
        className="item-control"
        checked={selected}
        onChange={() => actions.onSelect(file, 'toggle')}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        slotProps={{ input: { 'aria-label': `Select ${file.name}` } }}
        sx={{ position: 'absolute', top: 2, left: 2 }}
        size="small"
      />

      <Tooltip title="More actions">
        <IconButton
          className="item-control"
          aria-label={`More actions for ${file.name}`}
          aria-haspopup="menu"
          onClick={menu.openFromButton}
          onDoubleClick={(e) => e.stopPropagation()}
          sx={{ position: 'absolute', top: 2, right: 2 }}
          size="small"
        >
          <MoreVertIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <FileActionsMenu file={file} anchor={menu.anchor} actions={actions} onClose={menu.close} />

      <FileTypeIcon file={file} sx={{ fontSize: 56, mb: 1 }} />
      <Typography
        variant="body2"
        title={file.name}
        sx={{
          width: '100%',
          textAlign: 'center',
          fontWeight: 500,
          wordBreak: 'break-word',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          minHeight: '2.86em',
        }}
      >
        {file.name}
      </Typography>
      {subtitle && (
        <Typography variant="caption" color="text.secondary" noWrap title={subtitle} sx={{ width: '100%', textAlign: 'center' }}>
          {subtitle}
        </Typography>
      )}
      <Box sx={{ typography: 'caption', color: 'text.secondary', mt: 0.25 }}>{meta}</Box>
    </Card>
  );
}

export default React.memo(FileGridItem);
