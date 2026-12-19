'use client';

import * as React from 'react';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';

interface NameDialogProps {
  open: boolean;
  title: string;
  label: string;
  confirmLabel: string;
  initialValue?: string;
  /** Names already used in the current folder, to warn before the request is sent. */
  existingNames?: string[];
  onClose: () => void;
  onSubmit: (name: string) => void;
}

// Characters that are invalid on at least one common OS (Windows is the strictest).
const INVALID_CHARS = /[\\/:*?"<>|]/;

export function validateName(name: string, existingNames: string[] = [], initialValue = ''): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a name.';
  if (trimmed === '.' || trimmed === '..') return 'This name is reserved.';
  if (INVALID_CHARS.test(trimmed)) return 'A name cannot contain \\ / : * ? " < > |';
  if (trimmed.length > 255) return 'The name is too long.';
  if (trimmed !== initialValue && existingNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
    return 'An item with this name already exists here.';
  }
  return null;
}

function NameDialogContent({
  title,
  label,
  confirmLabel,
  initialValue = '',
  existingNames,
  onClose,
  onSubmit,
}: Omit<NameDialogProps, 'open'>) {
  const [value, setValue] = React.useState(initialValue);
  const [touched, setTouched] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const error = validateName(value, existingNames, initialValue);
  const unchanged = initialValue !== '' && value.trim() === initialValue;

  // Select the name without its extension, like desktop file managers do.
  React.useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const frame = window.requestAnimationFrame(() => {
      input.focus();
      const dot = initialValue.lastIndexOf('.');
      input.setSelectionRange(0, dot > 0 ? dot : initialValue.length);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialValue]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (error || unchanged) {
      if (unchanged) onClose();
      return;
    }
    onSubmit(value.trim());
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <TextField
          inputRef={inputRef}
          margin="dense"
          label={label}
          type="text"
          fullWidth
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setTouched(true);
          }}
          error={touched && Boolean(error)}
          helperText={touched && error ? error : ' '}
          slotProps={{ htmlInput: { spellCheck: false, autoComplete: 'off' } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={touched && Boolean(error)}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </form>
  );
}

export default function NameDialog({ open, onClose, ...props }: NameDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      {/* Remount on every open so the field starts from the current initial value. */}
      {open && <NameDialogContent key={props.initialValue ?? ''} onClose={onClose} {...props} />}
    </Dialog>
  );
}
