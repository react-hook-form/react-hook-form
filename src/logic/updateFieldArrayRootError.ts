import { ROOT_ERROR_TYPE } from '../constants';
import type {
  FieldError,
  FieldErrors,
  FieldValues,
  InternalFieldName,
} from '../types';
import get from '../utils/get';
import isObject from '../utils/isObject';
import set from '../utils/set';

// A resolver replaces previous row errors. Built-in rules update only the root.
export const getFieldArrayResolverError = (error: FieldError) =>
  isObject(error) && Object.keys(error).every((key) => Number.isNaN(+key))
    ? Object.assign([], {
        [ROOT_ERROR_TYPE]: get(error, ROOT_ERROR_TYPE, error),
      })
    : error;

export default <T extends FieldValues = FieldValues>(
  errors: FieldErrors<T>,
  error: Partial<Record<string, FieldError>>,
  name: InternalFieldName,
): FieldErrors<T> => {
  const existingErrors = get(errors, name);
  const fieldArrayErrors = Array.isArray(existingErrors) ? existingErrors : [];
  set(
    fieldArrayErrors,
    ROOT_ERROR_TYPE,
    get(error[name], ROOT_ERROR_TYPE, error[name]),
  );
  set(errors, name, fieldArrayErrors);
  return errors;
};
