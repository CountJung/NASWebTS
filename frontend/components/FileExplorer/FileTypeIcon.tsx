'use client';

import * as React from 'react';
import FolderIcon from '@mui/icons-material/Folder';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import ImageIcon from '@mui/icons-material/Image';
import MovieIcon from '@mui/icons-material/Movie';
import AudioFileIcon from '@mui/icons-material/AudioFile';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import FolderZipIcon from '@mui/icons-material/FolderZip';
import DescriptionIcon from '@mui/icons-material/Description';
import CodeIcon from '@mui/icons-material/Code';
import TableChartIcon from '@mui/icons-material/TableChart';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import type { FileInfo } from '@/types/file';

type FileKind = 'folder' | 'image' | 'video' | 'audio' | 'pdf' | 'archive' | 'document' | 'sheet' | 'code' | 'other';

const EXTENSION_KINDS: Record<string, FileKind> = {};
const register = (kind: FileKind, extensions: string[]) => {
  extensions.forEach((ext) => {
    EXTENSION_KINDS[ext] = kind;
  });
};
register('image', ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'heic', 'heif', 'tif', 'tiff', 'raw']);
register('video', ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', 'wmv']);
register('audio', ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg']);
register('pdf', ['pdf']);
register('archive', ['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'bz2', 'xz']);
register('document', ['txt', 'md', 'doc', 'docx', 'hwp', 'hwpx', 'rtf', 'ppt', 'pptx', 'key', 'pages']);
register('sheet', ['xls', 'xlsx', 'csv', 'numbers', 'tsv']);
register('code', ['js', 'ts', 'tsx', 'jsx', 'json', 'html', 'css', 'py', 'cs', 'cpp', 'c', 'h', 'rs', 'go', 'java', 'sh', 'yml', 'yaml', 'xml']);

export function getFileKind(file: Pick<FileInfo, 'name' | 'type'>): FileKind {
  if (file.type === 'directory') return 'folder';
  const dot = file.name.lastIndexOf('.');
  if (dot <= 0) return 'other';
  return EXTENSION_KINDS[file.name.slice(dot + 1).toLowerCase()] ?? 'other';
}

const KIND_STYLE: Record<FileKind, { Icon: React.ElementType<SvgIconProps>; color: string }> = {
  folder: { Icon: FolderIcon, color: 'primary.main' },
  image: { Icon: ImageIcon, color: 'success.main' },
  video: { Icon: MovieIcon, color: 'secondary.main' },
  audio: { Icon: AudioFileIcon, color: 'warning.main' },
  pdf: { Icon: PictureAsPdfIcon, color: 'error.main' },
  archive: { Icon: FolderZipIcon, color: 'warning.dark' },
  document: { Icon: DescriptionIcon, color: 'info.main' },
  sheet: { Icon: TableChartIcon, color: 'success.dark' },
  code: { Icon: CodeIcon, color: 'text.secondary' },
  other: { Icon: InsertDriveFileIcon, color: 'text.secondary' },
};

export default function FileTypeIcon({ file, ...props }: { file: Pick<FileInfo, 'name' | 'type'> } & SvgIconProps) {
  const { Icon, color } = KIND_STYLE[getFileKind(file)];
  return <Icon {...props} sx={{ color, ...props.sx }} />;
}
