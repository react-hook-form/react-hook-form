import type { Field } from '../types';
import isAsyncFunction from '../utils/isAsyncFunction';
import isObject from '../utils/isObject';

export default (fieldReference: Field['_f']) => {
  const validate = fieldReference?.validate;

  if (isObject(validate)) {
    for (const key in validate) {
      if (isAsyncFunction(validate[key])) {
        return true;
      }
    }

    return false;
  }

  return isAsyncFunction(validate);
};
