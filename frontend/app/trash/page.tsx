import { Suspense } from 'react';
import FileExplorer from '@/components/FileExplorer/FileExplorer';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';

export default function TrashPage() {
  return (
    <Suspense
      fallback={
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      }
    >
      <FileExplorer mode="trash" />
    </Suspense>
  );
}
