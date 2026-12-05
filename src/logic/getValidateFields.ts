import type { Field, FieldRefs } from '../types';

/**
 * Collects the fields that have a `validate` rule, keyed by name. Each entry
 * holds only the field's own `_f`, so a nested field is validated once.
 */
const getValidateFields = (
  fields: FieldRefs,
  result: FieldRefs = {},
): FieldRefs => {
  for (const key in fields) {
    const field = fields[key] as Partial<Field> | undefined;

    if (key === '_f' || !field || typeof field !== 'object') {
      continue;
    }

    if (field._f && field._f.validate) {
      result[field._f.name] = { _f: field._f } as Field;
    }

    getValidateFields(field as FieldRefs, result);
  }

  return result;
};

export default getValidateFields;
