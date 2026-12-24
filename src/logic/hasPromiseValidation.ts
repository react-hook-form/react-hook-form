import type { Field } from '../types';
import isAsyncFunction from '../utils/isAsyncFunction';

export default (fieldReference: Field['_f']) => {
  const validate = fieldReference && fieldReference.validate;

  if (validate && typeof validate === 'object') {
    for (const key in validate) {
      if (isAsyncFunction(validate[key])) {
        return true;
      }
    }

    return false;
  }

  return isAsyncFunction(validate);
};
