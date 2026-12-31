import React from 'react';

import { mapItems, scopeRules } from './logic/createSelect';
import generateId from './logic/generateId';
import getFocusFieldName from './logic/getFocusFieldName';
import getValidationModes from './logic/getValidationModes';
import isWatched from './logic/isWatched';
import iterateFieldsByAction from './logic/iterateFieldsByAction';
import updateFieldArrayRootError from './logic/updateFieldArrayRootError';
import validateField from './logic/validateField';
import appendAt from './utils/append';
import cloneObject from './utils/cloneObject';
import convertToArrayPayload from './utils/convertToArrayPayload';
import deepEqual from './utils/deepEqual';
import fillEmptyArray from './utils/fillEmptyArray';
import get from './utils/get';
import insertAt from './utils/insert';
import isBoolean from './utils/isBoolean';
import isEmptyObject from './utils/isEmptyObject';
import isFocusable from './utils/isFocusable';
import isObject from './utils/isObject';
import isUndefined from './utils/isUndefined';
import moveArrayAt from './utils/move';
import prependAt from './utils/prepend';
import removeArrayAt from './utils/remove';
import set from './utils/set';
import swapArrayAt from './utils/swap';
import unset from './utils/unset';
import updateAt from './utils/update';
import { ROOT_ERROR_TYPE, VALIDATION_MODE } from './constants';
import type {
  AnyControl,
  Field,
  FieldArray,
  FieldArrayMethodProps,
  FieldArrayPath,
  FieldArrayWithId,
  FieldError,
  FieldPath,
  FieldValues,
  InternalFieldName,
  SelectionLeafFieldArrayProps,
  SelectionLeafFieldArrayReturn,
  UseFieldArrayProps,
  UseFieldArrayReturn,
} from './types';
import { useFormControlContext } from './useFormControlContext';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';
import { useResyncOnReconnect } from './useResyncOnReconnect';
import { useScope } from './useScope';

export function useFieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldArrayPath<TFieldValues> = FieldArrayPath<TFieldValues>,
  TKeyName extends string = 'id',
  TTransformedValues = TFieldValues,
>(
  props: UseFieldArrayProps<TFieldValues, TName, TKeyName, TTransformedValues> &
    AnyControl,
): UseFieldArrayReturn<TFieldValues, TName, TKeyName>;
/** Field array for an array selection, `name` is optional. */
export function useFieldArray<T, TKeyName extends string = 'id'>(
  props: SelectionLeafFieldArrayProps<T, TKeyName>,
): SelectionLeafFieldArrayReturn<T, TKeyName>;
/**
 * Hook for dynamic field arrays. Provides `fields` and mutation methods:
 * `append`, `prepend`, `remove`, `insert`, `swap`, `move`, `update`, `replace`.
 *
 * @see [API](https://react-hook-form.com/docs/usefieldarray)
 *
 * @example
 * ```tsx
 * const { fields, append } = useFieldArray({ control, name: "items" });
 * return fields.map((f, i) => <input key={f.id} {...register(`items.${i}.name`)} />);
 * ```
 */
export function useFieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TFieldArrayName extends FieldArrayPath<TFieldValues> =
    FieldArrayPath<TFieldValues>,
  TKeyName extends string = 'id',
  TTransformedValues = TFieldValues,
>(
  props: UseFieldArrayProps<
    TFieldValues,
    TFieldArrayName,
    TKeyName,
    TTransformedValues
  >,
): UseFieldArrayReturn<TFieldValues, TFieldArrayName, TKeyName>;
export function useFieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TFieldArrayName extends FieldArrayPath<TFieldValues> =
    FieldArrayPath<TFieldValues>,
  TKeyName extends string = 'id',
  TTransformedValues = TFieldValues,
>(
  fieldArrayProps:
    | UseFieldArrayProps<
        TFieldValues,
        TFieldArrayName,
        TKeyName,
        TTransformedValues
      >
    | SelectionLeafFieldArrayProps<any, TKeyName>,
): UseFieldArrayReturn<TFieldValues, TFieldArrayName, TKeyName> {
  const props = fieldArrayProps as UseFieldArrayProps<
    TFieldValues,
    TFieldArrayName,
    TKeyName,
    TTransformedValues
  >;
  const formControl = useFormControlContext<
    TFieldValues,
    unknown,
    TTransformedValues
  >();
  const {
    control: _control = formControl,
    name: _name,
    keyName = 'id',
    disabled,
    shouldUnregister,
    rules,
  } = props;
  const [control, name, scope, relativeName] = useScope(_control, _name);
  if (!control) {
    throw new Error('Missing control');
  }
  const getCurrentFieldArray = () => control._getFieldArray(name);

  const [fields, setFields] = React.useState(getCurrentFieldArray);
  const ids = React.useRef<string[]>(null!);

  if (ids.current === null) {
    ids.current = fields.map(generateId);
  }

  const _actioned = React.useRef(false);
  const _addedIds = React.useRef(new Set<string>());
  const generateAddedId = () => {
    const id = generateId();
    _addedIds.current.add(id);
    return id;
  };

  const { resyncIfNeeded, snapshot } =
    useResyncOnReconnect(getCurrentFieldArray);
  const _prevControl = React.useRef(control);
  const _prevName = React.useRef(name);
  const _owner = React.useRef({});
  const _rules = React.useRef({ control, name, rules });

  if (!disabled) {
    control._names.array.add(name);
  }

  React.useMemo(() => {
    if (!disabled && fields) {
      if (
        rules ||
        (_rules.current.rules &&
          _rules.current.control === control &&
          _rules.current.name === name)
      ) {
        control.register(
          name as FieldPath<TFieldValues>,
          scopeRules(scope, rules, !relativeName),
        );
      }
      _rules.current = { control, name, rules };
    }
  }, [control, name, fields, rules, disabled, scope, relativeName]);

  useIsomorphicLayoutEffect(() => {
    if (disabled) {
      return;
    }

    control._state.fieldArrayOwners.set(name, _owner.current);

    if (_prevControl.current === control && _prevName.current === name) {
      resyncIfNeeded(true, getCurrentFieldArray, (fieldValues) => {
        setFields(fieldValues);
        ids.current = fieldValues.map(generateId);
      });
    } else {
      _prevControl.current = control;
      _prevName.current = name;

      const fieldValues = getCurrentFieldArray();
      if (!deepEqual(fields, fieldValues)) {
        setFields(fieldValues);
        ids.current = fieldValues.map(generateId);
      }
      snapshot(true, getCurrentFieldArray);
    }

    const unsubscribe = control._subjects.array.subscribe({
      next: ({
        values,
        name: fieldArrayName,
      }: {
        values?: FieldValues;
        name?: InternalFieldName;
      }) => {
        if (fieldArrayName === name || !fieldArrayName) {
          const fieldValues = get(values, name);
          if (Array.isArray(fieldValues)) {
            setFields(fieldValues);
            ids.current = fieldValues.map(generateId);
          } else {
            setFields([]);
            ids.current = [];
          }
        }
      },
    }).unsubscribe;

    return () => {
      unsubscribe();
      snapshot(true, getCurrentFieldArray);
    };
  }, [control, name, disabled, resyncIfNeeded, snapshot]);

  const updateValues = React.useCallback(
    <
      T extends Partial<
        FieldArrayWithId<TFieldValues, TFieldArrayName, TKeyName>
      >[],
    >(
      updatedFieldArrayValues: T,
    ) => {
      _actioned.current = true;
      control._setFieldArray(name, updatedFieldArrayValues);
    },
    [control, name],
  );

  const append = (
    value:
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>[],
    options?: FieldArrayMethodProps,
  ) => {
    if (disabled) {
      return;
    }
    value = mapItems(scope, value, true);

    const appendValue = convertToArrayPayload(cloneObject(value));
    const updatedFieldArrayValues = appendAt(
      control._getFieldArray(name),
      appendValue,
    );
    control._names.focus = getFocusFieldName(
      name,
      updatedFieldArrayValues.length - 1,
      options,
    );
    ids.current = appendAt(ids.current, appendValue.map(generateAddedId));
    updateValues(updatedFieldArrayValues);
    setFields(updatedFieldArrayValues);
    control._setFieldArray(name, updatedFieldArrayValues, appendAt, {
      argA: fillEmptyArray(value),
    });
  };

  const prepend = (
    value:
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>[],
    options?: FieldArrayMethodProps,
  ) => {
    if (disabled) {
      return;
    }
    value = mapItems(scope, value, true);

    const prependValue = convertToArrayPayload(cloneObject(value));
    const updatedFieldArrayValues = prependAt(
      control._getFieldArray(name),
      prependValue,
    );
    control._names.focus = getFocusFieldName(name, 0, options);
    ids.current = prependAt(ids.current, prependValue.map(generateAddedId));
    updateValues(updatedFieldArrayValues);
    setFields(updatedFieldArrayValues);
    control._setFieldArray(name, updatedFieldArrayValues, prependAt, {
      argA: fillEmptyArray(value),
    });
  };

  const remove = (index?: number | number[]) => {
    if (disabled) {
      return;
    }

    const values: Partial<
      FieldArrayWithId<TFieldValues, TFieldArrayName, TKeyName>
    >[] = control._getFieldArray(name);
    const indexes = isUndefined(index)
      ? undefined
      : convertToArrayPayload(index).map((i) =>
          i < 0 ? Math.max(0, values.length + i) : i,
        );
    const updatedFieldArrayValues = removeArrayAt(values, indexes);
    ids.current = removeArrayAt(ids.current, indexes);
    updateValues(updatedFieldArrayValues);
    setFields(updatedFieldArrayValues);
    control._setFieldArray(name, updatedFieldArrayValues, removeArrayAt, {
      argA: indexes,
    });
  };

  const insert = (
    index: number,
    value:
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>[],
    options?: FieldArrayMethodProps,
  ) => {
    if (disabled) {
      return;
    }
    value = mapItems(scope, value, true);

    const values = control._getFieldArray(name);
    const insertIndex =
      index < 0
        ? Math.max(0, values.length + index)
        : Math.min(index, values.length);
    const insertValue = convertToArrayPayload(cloneObject(value));
    const updatedFieldArrayValues = insertAt(values, insertIndex, insertValue);
    control._names.focus = getFocusFieldName(name, insertIndex, options);
    ids.current = insertAt(
      ids.current,
      insertIndex,
      insertValue.map(generateAddedId),
    );
    updateValues(updatedFieldArrayValues);
    setFields(updatedFieldArrayValues);
    control._setFieldArray(name, updatedFieldArrayValues, insertAt, {
      argA: insertIndex,
      argB: fillEmptyArray(value),
    });
  };

  const swap = (indexA: number, indexB: number) => {
    const updatedFieldArrayValues = control._getFieldArray(name);
    if (
      disabled ||
      Math.min(indexA, indexB) < 0 ||
      Math.max(indexA, indexB) >= updatedFieldArrayValues.length
    ) {
      return;
    }

    swapArrayAt(updatedFieldArrayValues, indexA, indexB);
    swapArrayAt(ids.current, indexA, indexB);
    updateValues(updatedFieldArrayValues);
    setFields(updatedFieldArrayValues);
    control._setFieldArray(
      name,
      updatedFieldArrayValues,
      swapArrayAt,
      {
        argA: indexA,
        argB: indexB,
      },
      false,
    );
  };

  const move = (from: number, to: number) => {
    if (disabled) {
      return;
    }

    const updatedFieldArrayValues = control._getFieldArray(name);
    const length = updatedFieldArrayValues.length;
    from = from < 0 ? Math.max(0, length + from) : from;
    to = to < 0 ? Math.max(0, length - 1 + to) : to;

    if (Math.max(from, to) >= length) {
      return;
    }

    moveArrayAt(updatedFieldArrayValues, from, to);
    moveArrayAt(ids.current, from, to);
    updateValues(updatedFieldArrayValues);
    setFields(updatedFieldArrayValues);
    control._setFieldArray(
      name,
      updatedFieldArrayValues,
      moveArrayAt,
      {
        argA: from,
        argB: to,
      },
      false,
    );
  };

  const update = (
    index: number,
    value: FieldArray<TFieldValues, TFieldArrayName>,
  ) => {
    if (disabled || index < 0) {
      return;
    }
    value = mapItems(scope, value, true, control._getFieldArray(name)[index]);

    const updateValue = cloneObject(value);
    const updatedFieldArrayValues = updateAt(
      control._getFieldArray<
        FieldArrayWithId<TFieldValues, TFieldArrayName, TKeyName>
      >(name),
      index,
      updateValue as FieldArrayWithId<TFieldValues, TFieldArrayName, TKeyName>,
    );
    ids.current = [...updatedFieldArrayValues].map((item, i) =>
      !item || i === index ? generateId() : ids.current[i],
    );
    updateValues(updatedFieldArrayValues);
    setFields([...updatedFieldArrayValues]);
    control._setFieldArray(name, updatedFieldArrayValues, updateAt, {
      argA: index,
      argB: undefined,
    });
  };

  const replace = (
    value:
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>
      | Partial<FieldArray<TFieldValues, TFieldArrayName>>[],
  ) => {
    if (disabled) {
      return;
    }
    value = mapItems(scope, value, true);

    const updatedFieldArrayValues = convertToArrayPayload(cloneObject(value));
    ids.current = updatedFieldArrayValues.map(generateId);
    updateValues([...updatedFieldArrayValues]);
    setFields([...updatedFieldArrayValues]);
    control._setFieldArray(
      name,
      [...updatedFieldArrayValues],
      (data: unknown) =>
        Array.isArray(data)
          ? data.slice(0, updatedFieldArrayValues.length)
          : data,
      {},
    );
  };

  React.useEffect(() => {
    if (disabled) {
      control._state.actionArrayLengths.delete(name);
      return;
    }

    control._state.action = false;
    control._state.actionArrayLengths.delete(name);

    const addedIds = _addedIds.current;
    _addedIds.current = new Set();

    isWatched(name, control._names) &&
      control._subjects.state.next({
        ...control._formState,
      });

    const validationModes = getValidationModes(control._options.mode);
    const reValidateModes = getValidationModes(control._options.reValidateMode);

    if (
      _actioned.current &&
      (!validationModes.isOnSubmit || control._formState.isSubmitted) &&
      !(control._formState.isSubmitted && reValidateModes.isOnSubmit) &&
      (!validationModes.isOnBlur ||
        (control._formState.isSubmitted && reValidateModes.isOnChange))
    ) {
      const fieldArrayValues = get(control._formValues, name);
      let fieldArrayVersion = control._state.fieldArrayVersion;
      const isCurrentArray = () =>
        fieldArrayValues === get(control._formValues, name) &&
        control._state.fieldArrayOwners.get(name) === _owner.current;
      const isStale = () =>
        !isCurrentArray() ||
        fieldArrayVersion !== control._state.fieldArrayVersion;
      const validateLatest = async <T>(
        validate: () => T,
      ): Promise<Awaited<T>> => {
        let result = await validate();

        // A rule can read other arrays. Recheck once and still guard the new result.
        if (
          result &&
          fieldArrayVersion !== control._state.fieldArrayVersion &&
          isCurrentArray()
        ) {
          fieldArrayVersion = control._state.fieldArrayVersion;
          result = await validate();
        }

        return result;
      };

      if (control._options.resolver) {
        validateLatest(() => control._runSchema([name])).then((result) => {
          control._updateIsValidating([name]);
          if (isStale()) {
            return;
          }
          const existingError: Record<string, unknown> | undefined = get(
            control._formState.errors,
            name,
          );
          const resultError: Record<string, unknown> | undefined = cloneObject(
            get(result.errors, name),
          );
          if (resultError) {
            for (const key of Object.keys(resultError)) {
              if (
                !Number.isNaN(+key) &&
                (addedIds.has(ids.current[+key]) ||
                  (validationModes.isOnTouch &&
                    !control._formState.isSubmitted &&
                    !get(
                      control._formState.touchedFields,
                      `${name}.${key}`,
                    ))) &&
                !(existingError && existingError[key])
              ) {
                delete resultError[key];
              }
            }
          }
          const error: FieldError | undefined =
            resultError && Object.keys(resultError).length
              ? (resultError as FieldError)
              : undefined;
          if (!deepEqual(existingError, error, { noRef: true })) {
            if (error) {
              if (
                isObject(error) &&
                !Object.keys(error).some((key) => !Number.isNaN(+key))
              ) {
                set(control._formState.errors, name, []);
                updateFieldArrayRootError(
                  control._formState.errors,
                  { [name]: error } as Partial<Record<string, FieldError>>,
                  name,
                );
              } else {
                set(control._formState.errors, name, error);
              }
            } else {
              unset(control._formState.errors, name);
            }
            control._formState.errors = { ...control._formState.errors };
            control._subjects.state.next({
              errors: control._formState.errors,
            });
          }
        });
      } else {
        const validate = () => {
          const field: Field = get(control._fields, name);

          if (field && field._f) {
            return validateField(
              field,
              control._names.disabled,
              control._formValues,
              control._options.criteriaMode === VALIDATION_MODE.all,
              control._options.shouldUseNativeValidation,
              true,
            );
          }
          return undefined;
        };
        validateLatest(validate).then((error) => {
          if (!error || isStale()) {
            return;
          }
          if (!isEmptyObject(error)) {
            updateFieldArrayRootError(control._formState.errors, error, name);
            control._formState.errors = { ...control._formState.errors };
            control._subjects.state.next({
              errors: control._formState.errors,
            });
          } else {
            const existingError:
              | (FieldError & { root?: FieldError })
              | undefined = get(control._formState.errors, name);

            if (existingError && existingError[ROOT_ERROR_TYPE]) {
              unset(control._formState.errors, `${name}.${ROOT_ERROR_TYPE}`);
              control._formState.errors = { ...control._formState.errors };
              control._subjects.state.next({
                errors: control._formState.errors,
              });
            }
          }
        });
      }
    }

    // External updates that change `fields` (e.g. reset() or setValue() on
    // the array) already notify subscribers with the up-to-date values
    // themselves, so only re-broadcast here for genuine array method calls.
    _actioned.current &&
      control._subjects.state.next({
        name,
        values: cloneObject(control._formValues) as TFieldValues,
      });

    const focusName = control._names.focus;

    if (focusName) {
      const focusPrefix = focusName.endsWith('.') ? focusName : focusName + '.';

      iterateFieldsByAction(control._fields, (ref, key: string) => {
        if (
          (key === focusName || key.startsWith(focusPrefix)) &&
          !control._names.disabled.has(key) &&
          isFocusable(ref)
        ) {
          ref.focus();
          return 1;
        }
        return;
      });
    }

    control._names.focus = '';

    const validate = control._state.fieldArrayTriggers.get(name);

    if (validate) {
      control._state.fieldArrayTriggers.delete(name);
      validate();
    }

    control._setValid();
    _actioned.current = false;
  }, [fields, name, control, disabled]);

  React.useEffect(() => {
    const owner = _owner.current;
    const updateMounted = (name: InternalFieldName, value: boolean) => {
      const field: Field = get(control._fields, name);
      if (field && field._f) {
        field._f.mount = value;
      }
    };

    if (!disabled) {
      control._state.fieldArrayOwners.set(name, owner);
      updateMounted(name, true);
      isUndefined(get(control._formValues, name)) &&
        control._setFieldArray(name);
    }

    return () => {
      control._state.actionArrayLengths.delete(name);
      control._state.actionArrayLengths.size || (control._state.action = false);

      if (disabled) {
        return;
      }

      const isOwner = control._state.fieldArrayOwners.get(name) === owner;

      if (isOwner) {
        control._state.fieldArrayOwners.delete(name);
        control._state.fieldArrayTriggers.delete(name);
      }

      const shouldKeepFieldArrayValues = !(
        control._options.shouldUnregister || shouldUnregister
      );

      if (_actioned.current && shouldKeepFieldArrayValues) {
        control._subjects.state.next({
          name,
          values: cloneObject(control._formValues) as TFieldValues,
        });
      }

      if (!shouldKeepFieldArrayValues && !isOwner) {
        return;
      }

      if (
        !shouldKeepFieldArrayValues &&
        control._state.action &&
        [...control._state.actionArrayLengths.keys()].some((arrayName) =>
          name.startsWith(arrayName + '.'),
        )
      ) {
        return;
      }

      shouldKeepFieldArrayValues
        ? updateMounted(name, false)
        : control.unregister(name as FieldPath<TFieldValues>);
    };
  }, [name, control, keyName, shouldUnregister, disabled]);

  return {
    swap: React.useCallback(swap, [updateValues, name, control, disabled]),
    move: React.useCallback(move, [updateValues, name, control, disabled]),
    prepend: React.useCallback(prepend, [
      updateValues,
      name,
      control,
      disabled,
      scope,
    ]),
    append: React.useCallback(append, [
      updateValues,
      name,
      control,
      disabled,
      scope,
    ]),
    remove: React.useCallback(remove, [updateValues, name, control, disabled]),
    insert: React.useCallback(insert, [
      updateValues,
      name,
      control,
      disabled,
      scope,
    ]),
    update: React.useCallback(update, [
      updateValues,
      name,
      control,
      disabled,
      scope,
    ]),
    replace: React.useCallback(replace, [
      updateValues,
      name,
      control,
      disabled,
      scope,
    ]),
    fields: React.useMemo(
      () =>
        fields.map((field, index) => ({
          ...mapItems(scope, field),
          ...(isBoolean(disabled) ? { disabled } : {}),
          [keyName]: ids.current[index] || generateId(),
        })) as FieldArrayWithId<TFieldValues, TFieldArrayName, TKeyName>[],
      [fields, keyName, disabled, scope],
    ),
  };
}
