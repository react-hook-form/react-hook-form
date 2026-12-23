import type { Field } from '../types';
import isAsyncFunction from '../utils/isAsyncFunction';
import isFunction from '../utils/isFunction';
import isObject from '../utils/isObject';

export default (fieldReference: Field['_f']) => {
  if (!fieldReference || !fieldReference.validate) return false;

  if (isFunction(fieldReference.validate)) {
    return isAsyncFunction(fieldReference.validate);
  }

  if (isObject(fieldReference.validate)) {
    for (const key in fieldReference.validate) {
      if (isAsyncFunction(fieldReference.validate[key])) {
        return true;
      }
    }
  }

  return false;
};
