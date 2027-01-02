import type { Field, FieldRefs, InternalNameSet } from '../types';
import deepEqual from '../utils/deepEqual';
import isNullOrUndefined from '../utils/isNullOrUndefined';
import isPrimitive from '../utils/isPrimitive';
import isTraversable from '../utils/isTraversable';
import isUndefined from '../utils/isUndefined';

function isRegisteredLeaf(
  fieldRef: unknown,
  fieldArrayNames?: InternalNameSet,
): boolean {
  return !!(
    fieldRef &&
    '_f' in (fieldRef as object) &&
    !(fieldArrayNames && fieldArrayNames.has((fieldRef as Field)._f.name))
  );
}

type DirtyFieldsTree = Record<string, unknown>;

function isEmptyDirtyContainer(value: unknown): boolean {
  return Array.isArray(value)
    ? !value.some((item) => !isUndefined(item))
    : !Object.keys(value as DirtyFieldsTree).length;
}

function clearDirtyField(container: DirtyFieldsTree, key: string) {
  if (Array.isArray(container)) {
    container[key] = undefined;
  } else {
    delete container[key];
  }
}

function markFieldsDirty<T>(
  data: T,
  fields: DirtyFieldsTree = {},
  fieldRefs?: FieldRefs,
  fieldArrayNames?: InternalNameSet,
): DirtyFieldsTree {
  for (const key in data) {
    const value = data[key];
    const fieldRef = fieldRefs && (fieldRefs[key] as FieldRefs | undefined);

    if (isTraversable(value) && !isRegisteredLeaf(fieldRef, fieldArrayNames)) {
      fields[key] = Array.isArray(value) ? [] : {};
      markFieldsDirty(
        value,
        fields[key] as DirtyFieldsTree,
        fieldRef,
        fieldArrayNames,
      );

      if (isEmptyDirtyContainer(fields[key])) {
        clearDirtyField(fields, key);
      }
    } else if (!isUndefined(value)) {
      fields[key] = true;
    }
  }

  return fields;
}

export default function getDirtyFields<T>(
  data: T,
  formValues: T,
  dirtyFieldsFromValues?: DirtyFieldsTree,
  fieldRefs?: FieldRefs,
  fieldArrayNames?: InternalNameSet,
): DirtyFieldsTree {
  if (!dirtyFieldsFromValues) {
    dirtyFieldsFromValues = markFieldsDirty(
      formValues,
      (Array.isArray(isNullOrUndefined(formValues) ? data : formValues)
        ? []
        : {}) as DirtyFieldsTree,
      fieldRefs,
      fieldArrayNames,
    );
  }

  for (const key in data) {
    const value = data[key];
    const fieldRef = fieldRefs && (fieldRefs[key] as FieldRefs | undefined);

    if (isTraversable(value) && !isRegisteredLeaf(fieldRef, fieldArrayNames)) {
      if (isUndefined(formValues) || isPrimitive(dirtyFieldsFromValues[key])) {
        dirtyFieldsFromValues[key] = markFieldsDirty(
          value,
          (Array.isArray(value) ? [] : {}) as DirtyFieldsTree,
          fieldRef,
          fieldArrayNames,
        );
      } else {
        getDirtyFields(
          value,
          isNullOrUndefined(formValues) ? {} : formValues[key],
          dirtyFieldsFromValues[key] as DirtyFieldsTree,
          fieldRef,
          fieldArrayNames,
        );
      }

      if (isEmptyDirtyContainer(dirtyFieldsFromValues[key])) {
        clearDirtyField(dirtyFieldsFromValues, key);
      }
    } else if (
      deepEqual(
        value,
        isNullOrUndefined(formValues) ? undefined : formValues[key],
        { loose: true },
      )
    ) {
      clearDirtyField(dirtyFieldsFromValues, key);
    } else {
      dirtyFieldsFromValues[key] = true;
    }
  }

  return dirtyFieldsFromValues;
}

/**
 * Dirty state of a value that has no default value to compare with. An empty
 * object or array is a value of its own, so it is dirty as a whole.
 */
export function getDirtyValue(
  value: unknown,
  fieldRef?: FieldRefs,
  fieldArrayNames?: InternalNameSet,
): DirtyFieldsTree | true {
  if (!isTraversable(value) || isRegisteredLeaf(fieldRef, fieldArrayNames)) {
    return true;
  }

  const fields = (Array.isArray(value) ? [] : {}) as DirtyFieldsTree;

  for (const key in value as DirtyFieldsTree) {
    const child = (value as DirtyFieldsTree)[key];

    if (!isUndefined(child)) {
      fields[key] = getDirtyValue(
        child,
        fieldRef && (fieldRef[key] as FieldRefs | undefined),
        fieldArrayNames,
      );
    }
  }

  return isEmptyDirtyContainer(fields) || fields;
}
