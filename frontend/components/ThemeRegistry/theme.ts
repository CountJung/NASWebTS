'use client';
import { extendTheme } from '@mui/material/styles';
import { Roboto } from 'next/font/google';

const roboto = Roboto({
  weight: ['300', '400', '500', '700'],
  subsets: ['latin'],
  display: 'swap',
});

export const theme = extendTheme({
  colorSchemeSelector: 'class',
  shape: {
    borderRadius: 8,
  },
  typography: {
    // System fallbacks keep Korean file names readable, since Roboto only ships Latin glyphs here.
    fontFamily: `${roboto.style.fontFamily}, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif`,
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
  },
  colorSchemes: {
    light: {
      palette: {
        background: {
          // A slightly tinted page background lets cards and the toolbar stand out.
          default: '#f6f7f9',
          paper: '#ffffff',
        },
      },
    },
    dark: {
      palette: {
        background: {
          default: '#121212',
          paper: '#1e1e1e',
        },
      },
    },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
    },
  },
});
