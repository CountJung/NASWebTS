'use client';

import * as React from 'react';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import HomeIcon from '@mui/icons-material/Home';

interface BreadcrumbsNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const crumbSx = {
  display: 'inline-flex',
  alignItems: 'center',
  maxWidth: { xs: 120, sm: 220 },
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  font: 'inherit',
  verticalAlign: 'bottom',
} as const;

export default function BreadcrumbsNav({ currentPath, onNavigate }: BreadcrumbsNavProps) {
  const pathParts = currentPath.split('/').filter(Boolean);

  return (
    <Breadcrumbs
      separator={<NavigateNextIcon fontSize="small" />}
      aria-label="Current folder"
      maxItems={5}
      itemsBeforeCollapse={1}
      itemsAfterCollapse={3}
      sx={{ typography: 'h6', fontWeight: 500, minWidth: 0 }}
    >
      {pathParts.length === 0 ? (
        <Typography variant="h6" component="span" color="text.primary" sx={{ display: 'flex', alignItems: 'center' }} aria-current="page">
          <HomeIcon sx={{ mr: 0.75 }} fontSize="inherit" />
          Home
        </Typography>
      ) : (
        <Link
          component="button"
          type="button"
          underline="hover"
          color="inherit"
          sx={crumbSx}
          onClick={() => onNavigate('/')}
        >
          <HomeIcon sx={{ mr: 0.75 }} fontSize="inherit" />
          Home
        </Link>
      )}
      {pathParts.map((part, index) => {
        const path = '/' + pathParts.slice(0, index + 1).join('/');
        const isLast = index === pathParts.length - 1;

        return isLast ? (
          <Typography key={path} variant="h6" component="span" color="text.primary" sx={crumbSx} title={part} aria-current="page">
            {part}
          </Typography>
        ) : (
          <Link
            key={path}
            component="button"
            type="button"
            underline="hover"
            color="inherit"
            sx={crumbSx}
            title={part}
            onClick={() => onNavigate(path)}
          >
            {part}
          </Link>
        );
      })}
    </Breadcrumbs>
  );
}
