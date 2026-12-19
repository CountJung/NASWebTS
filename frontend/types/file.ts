export interface FileInfo {
  name: string;
  type: 'file' | 'directory';
  size: number;
  createdAt: string;
  updatedAt: string;
  /** Path relative to the storage root. Only returned for views that mix folders, such as Recent. */
  path?: string;
  /** For items in Trash: where Restore puts the item back, relative to the storage root. */
  originalPath?: string;
}
