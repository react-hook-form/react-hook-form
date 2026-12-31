import type { FieldError, FieldErrors, FieldValues } from '../types';
import get from '../utils/get';
import isObject from '../utils/isObject';

export default function schemaErrorLookup<T extends FieldValues = FieldValues>(
  errors: FieldErrors<T>,
  _fields: FieldValues,
  name: string,
  formValues?: FieldValues,
): {
  error?: FieldError;
  name: string;
} {
  const error: FieldError | undefined = get(errors, name);

  if (
    (error && (error.type || error.message)) ||
    Array.isArray(error) ||
    (isObject(error) && isObject(get(formValues, name)))
  ) {
    return {
      error,
      name,
    };
  }

  const names = name.split('.');

  while (names.length) {
    const fieldName = names.join('.');
    const field = get(_fields, fieldName);
    const foundError: (FieldError & { root?: FieldError }) | undefined = get(
      errors,
      fieldName,
    );

    if (field && !Array.isArray(field) && name !== fieldName) {
      return { name };
    }

    if (foundError && foundError.type) {
      return {
        name: fieldName,
        error: foundError,
      };
    }

    if (foundError && foundError.root && foundError.root.type) {
      return {
        name: `${fieldName}.root`,
        error: foundError.root,
      };
    }

    names.pop();
  }

  return {
    name,
  };
}
