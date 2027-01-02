import type { FieldError } from '../types';
import isObject from '../utils/isObject';
import isString from '../utils/isString';

export default (error: Partial<FieldError>) =>
  isString(error.type) ||
  typeof error.type === 'number' ||
  isString(error.message) ||
  (isObject(error.types) && !Object.values(error.types).some(isObject));
