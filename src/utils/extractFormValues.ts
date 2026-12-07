import isObject from './isObject';

export default function extractFormValues<
  T extends object,
  K extends Record<string, unknown>,
>(fieldsState: T, formValues: K) {
  const values = (Array.isArray(fieldsState) ? [] : {}) as Record<
    string,
    unknown
  >;

  for (const key in fieldsState) {
    if (Object.prototype.hasOwnProperty.call(fieldsState, key)) {
      const fieldState = fieldsState[key];
      const fieldValue = formValues[key];

      if (
        fieldState &&
        (isObject(fieldState) || Array.isArray(fieldState)) &&
        fieldValue
      ) {
        values[key] = extractFormValues(fieldState, fieldValue);
      } else if (fieldsState[key]) {
        values[key] = fieldValue;
      }
    }
  }

  // Rows removed from a field array stay marked in the form state, so drop
  // entries past the end of the current array instead of returning them.
  if (
    Array.isArray(values) &&
    Array.isArray(formValues) &&
    values.length > formValues.length
  ) {
    values.length = formValues.length;
  }

  return values;
}
