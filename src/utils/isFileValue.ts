import isFileLike from './isFileLike';
import isFileList from './isFileList';

export default (value: unknown): value is FileList | Blob | Blob[] =>
  isFileList(value) ||
  isFileLike(value) ||
  (Array.isArray(value) && value.every(isFileLike));
