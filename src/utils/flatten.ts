import type { FieldValues } from '../types';

import isDateObject from './isDateObject';
import isFileList from './isFileList';
import { isObjectType } from './isObject';

// Web IDL getters accept genuine instances from other windows.
const acceptsReceiver = (prototype: object, key: string, value: object) => {
  // Plain records can have the same keys. Avoid throwing for each one.
  if (Object.getPrototypeOf(value) === Object.prototype) {
    return false;
  }

  try {
    return (
      Object.getOwnPropertyDescriptor(prototype, key)?.get?.call(value) !==
      undefined
    );
  } catch {
    return false;
  }
};

export const isFormDataFileList = (value: unknown): value is FileList =>
  isFileList(value) ||
  (typeof FileList !== 'undefined' &&
    typeof value === 'object' &&
    value !== null &&
    'item' in value &&
    'length' in value &&
    acceptsReceiver(FileList.prototype, 'length', value));

const isFileLike = (value: object) =>
  (typeof Blob !== 'undefined' && value instanceof Blob) ||
  (typeof File !== 'undefined' && value instanceof File) ||
  (typeof Blob !== 'undefined' &&
    'size' in value &&
    'slice' in value &&
    acceptsReceiver(Blob.prototype, 'size', value));

export const flatten = (obj: FieldValues) => {
  const output: FieldValues = {};

  for (const key of Object.keys(obj)) {
    if (
      isObjectType(obj[key]) &&
      obj[key] !== null &&
      !isDateObject(obj[key]) &&
      !isFileLike(obj[key]) &&
      !isFormDataFileList(obj[key])
    ) {
      const nested = flatten(obj[key]);

      for (const nestedKey of Object.keys(nested)) {
        output[`${key}.${nestedKey}`] = nested[nestedKey];
      }
    } else {
      output[key] = obj[key];
    }
  }

  return output;
};
