import * as React from 'react';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/errors';

export interface UploadProgress {
  total: number;
  completed: number;
  currentName: string;
  /** Percent of the current file, 0-100. */
  percent: number;
}

export interface UploadResult {
  uploaded: number;
  failed: { name: string; reason: string }[];
}

/**
 * Uploads files one at a time so progress is meaningful and a single failure doesn't hide the others.
 * Files picked while an upload is running are added to the same queue.
 */
export function useUploadQueue(onFinished: (result: UploadResult, targetPath: string) => void) {
  const [progress, setProgress] = React.useState<UploadProgress | null>(null);
  const queueRef = React.useRef<{ file: File; targetPath: string }[]>([]);
  const runningRef = React.useRef(false);
  const onFinishedRef = React.useRef(onFinished);

  React.useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const run = React.useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;

    let completed = 0;
    let total = queueRef.current.length;
    const results = new Map<string, UploadResult>();

    while (queueRef.current.length > 0) {
      const { file, targetPath } = queueRef.current.shift()!;
      total = Math.max(total, completed + queueRef.current.length + 1);
      setProgress({ total, completed, currentName: file.name, percent: 0 });

      const result = results.get(targetPath) ?? { uploaded: 0, failed: [] };
      results.set(targetPath, result);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('path', targetPath);
      try {
        await api.post('/files/upload', formData, {
          onUploadProgress: (event) => {
            if (event.total) {
              const percent = Math.round((event.loaded * 100) / event.total);
              setProgress((prev) => (prev ? { ...prev, percent } : prev));
            }
          },
        });
        result.uploaded += 1;
      } catch (error) {
        result.failed.push({ name: file.name, reason: getApiErrorMessage(error, 'Upload failed') });
      }
      completed += 1;
    }

    runningRef.current = false;
    setProgress(null);
    results.forEach((result, targetPath) => onFinishedRef.current(result, targetPath));
  }, []);

  const enqueue = React.useCallback(
    (files: File[], targetPath: string) => {
      if (files.length === 0) return;
      queueRef.current.push(...files.map((file) => ({ file, targetPath })));
      if (runningRef.current) {
        setProgress((prev) => (prev ? { ...prev, total: prev.total + files.length } : prev));
      } else {
        void run();
      }
    },
    [run],
  );

  return { progress, enqueue, isUploading: progress !== null };
}
