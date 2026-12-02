import type { Field, FieldRefs, InternalFieldName } from '../types';

/**
 * A field array action moves fields to another index. A mounted field takes
 * its new name when it registers again, but an unmounted field never does, so
 * its name has to follow its position here.
 */
const updateUnmountedFieldNames = (
  fields: FieldRefs,
  name: InternalFieldName,
) => {
  for (const key of Object.keys(fields)) {
    if (key === '_f') {
      continue;
    }

    const field = fields[key] as Partial<Field> | undefined;

    if (field) {
      const fieldName = `${name}.${key}`;

      if (field._f && !field._f.mount) {
        field._f.name = fieldName;
      }

      updateUnmountedFieldNames(field as FieldRefs, fieldName);
    }
  }
};

export default updateUnmountedFieldNames;
