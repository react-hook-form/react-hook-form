import type { Field, FieldRefs, InternalNameSet } from '../types';
import compact from '../utils/compact';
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

export default function getDirtyFields<T>(
  data: T,
  formValues: T,
  dirtyFieldsFromValues?: DirtyFieldsTree,
  fieldRefs?: FieldRefs,
  fieldArrayNames?: InternalNameSet,
  onArrayChange?: () => void,
  markOnly?: boolean,
): DirtyFieldsTree {
  // Mark the current values first, then compare the defaults against those markers.
  if (!dirtyFieldsFromValues) {
    dirtyFieldsFromValues = getDirtyFields(
      formValues,
      data,
      (Array.isArray(isNullOrUndefined(formValues) ? data : formValues)
        ? []
        : {}) as DirtyFieldsTree,
      fieldRefs,
      fieldArrayNames,
      onArrayChange,
      true,
    );

    onArrayChange = undefined;
  }

  // An empty row has no leaf to mark in dirtyFields.
  if (
    onArrayChange &&
    Array.isArray(data) &&
    Array.isArray(formValues) &&
    data.length !== formValues.length &&
    compact(data).length !== compact(formValues).length
  ) {
    onArrayChange();
  }

  for (const key in data) {
    const value = data[key];
    const fieldRef = fieldRefs && (fieldRefs[key] as FieldRefs | undefined);

    if (isTraversable(value) && !isRegisteredLeaf(fieldRef, fieldArrayNames)) {
      if (
        markOnly ||
        isUndefined(formValues) ||
        isPrimitive(dirtyFieldsFromValues[key])
      ) {
        dirtyFieldsFromValues[key] = getDirtyFields(
          value,
          onArrayChange && formValues && formValues[key],
          (Array.isArray(value) ? [] : {}) as DirtyFieldsTree,
          fieldRef,
          fieldArrayNames,
          onArrayChange,
          true,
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
    } else if (markOnly) {
      if (!isUndefined(value)) {
        dirtyFieldsFromValues[key] = true;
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
