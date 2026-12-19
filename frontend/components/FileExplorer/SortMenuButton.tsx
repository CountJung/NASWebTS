'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Divider from '@mui/material/Divider';
import SortIcon from '@mui/icons-material/Sort';
import CheckIcon from '@mui/icons-material/Check';
import type { SortKey, SortState } from '@/hooks/useExplorerPreferences';

interface SortMenuButtonProps {
  sort: SortState;
  labels: Record<SortKey, string>;
  onChange: (sort: SortState) => void;
}

export default function SortMenuButton({ sort, labels, onChange }: SortMenuButtonProps) {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const choose = (next: SortState) => {
    onChange(next);
    setAnchor(null);
  };

  return (
    <>
      <Button
        color="inherit"
        startIcon={<SortIcon />}
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-label={`Sort by ${labels[sort.key]}, ${sort.direction === 'asc' ? 'ascending' : 'descending'}`}
        sx={{ minWidth: 0 }}
      >
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
          {labels[sort.key]}
        </Box>
      </Button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {(Object.keys(labels) as SortKey[]).map((key) => (
          <MenuItem key={key} selected={sort.key === key} onClick={() => choose({ key, direction: sort.direction })}>
            <ListItemIcon>{sort.key === key && <CheckIcon fontSize="small" />}</ListItemIcon>
            <ListItemText>{labels[key]}</ListItemText>
          </MenuItem>
        ))}
        <Divider />
        {(['asc', 'desc'] as const).map((direction) => (
          <MenuItem key={direction} selected={sort.direction === direction} onClick={() => choose({ key: sort.key, direction })}>
            <ListItemIcon>{sort.direction === direction && <CheckIcon fontSize="small" />}</ListItemIcon>
            <ListItemText>{direction === 'asc' ? 'Ascending' : 'Descending'}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
