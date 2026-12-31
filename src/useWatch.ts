import React from 'react';

import { mapEntries, mapItems, scopeDefaultValue } from './logic/createSelect';
import generateWatchOutput from './logic/generateWatchOutput';
import cloneObject from './utils/cloneObject';
import deepEqual from './utils/deepEqual';
import type {
  AnyControl,
  Control,
  DeepPartialSkipArrayKey,
  FieldPath,
  FieldPathValue,
  FieldPathValues,
  FieldValues,
  InternalFieldName,
  SelectionLeafControl,
  UseWatchProps,
} from './types';
import { useFormControlContext } from './useFormControlContext';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';
import { useResyncOnReconnect } from './useResyncOnReconnect';
import { useScope } from './useScope';

export function useWatch<TFieldValues extends FieldValues = FieldValues>(
  props: {
    name?: undefined;
    defaultValue?: DeepPartialSkipArrayKey<TFieldValues>;
    disabled?: boolean;
    exact?: boolean;
    compute?: undefined;
  } & AnyControl,
): DeepPartialSkipArrayKey<TFieldValues>;
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
  TComputeValue = unknown,
>(
  props: {
    name?: undefined;
    defaultValue?: DeepPartialSkipArrayKey<TFieldValues>;
    disabled?: boolean;
    exact?: boolean;
    compute: (formValues: TFieldValues) => TComputeValue;
    control: Control<TFieldValues, any, TTransformedValues>;
  } & AnyControl,
): TComputeValue;
/** Subscribe to the value of a leaf selection. */
export function useWatch<T>(props: {
  control: SelectionLeafControl<T>;
  name?: '';
  defaultValue?: T;
  disabled?: boolean;
  exact?: boolean;
  compute?: undefined;
}): T;
/** Subscribe to the computed value of a leaf selection. */
export function useWatch<T, TComputeValue>(props: {
  control: SelectionLeafControl<T>;
  name?: '';
  defaultValue?: T;
  disabled?: boolean;
  exact?: boolean;
  compute: (value: T) => TComputeValue;
}): TComputeValue;
/** Watches the entire form; re-renders when any value changes. */
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
>(props: {
  name?: undefined;
  defaultValue?: DeepPartialSkipArrayKey<TFieldValues>;
  control?: Control<TFieldValues, unknown, TTransformedValues>;
  disabled?: boolean;
  exact?: boolean;
  compute?: undefined;
}): DeepPartialSkipArrayKey<TFieldValues>;
/** Watches a single field by name. */
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
  TFieldName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
>(props: {
  name: TFieldName;
  defaultValue?: FieldPathValue<TFieldValues, TFieldName>;
  control?: Control<TFieldValues, unknown, TTransformedValues>;
  disabled?: boolean;
  exact?: boolean;
  compute?: undefined;
}): FieldPathValue<TFieldValues, TFieldName>;
/** Watches the entire form and derives a value via `compute`. */
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
  TComputeValue = unknown,
>(props: {
  name?: undefined;
  defaultValue?: DeepPartialSkipArrayKey<TFieldValues>;
  control?: Control<TFieldValues, unknown, TTransformedValues>;
  disabled?: boolean;
  exact?: boolean;
  compute: (formValues: TFieldValues) => TComputeValue;
}): TComputeValue;
/** Watches a single field and derives a value via `compute`. */
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
  TFieldName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
  TComputeValue = unknown,
>(props: {
  name: TFieldName;
  defaultValue?: FieldPathValue<TFieldValues, TFieldName>;
  control?: Control<TFieldValues, unknown, TTransformedValues>;
  disabled?: boolean;
  exact?: boolean;
  compute: (
    fieldValue: FieldPathValue<TFieldValues, TFieldName>,
  ) => TComputeValue;
}): TComputeValue;
/** Watches multiple fields by name array. */
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
  TFieldNames extends readonly FieldPath<TFieldValues>[] =
    readonly FieldPath<TFieldValues>[],
  TTransformedValues = TFieldValues,
>(props: {
  name: readonly [...TFieldNames];
  defaultValue?: DeepPartialSkipArrayKey<TFieldValues>;
  control?: Control<TFieldValues, unknown, TTransformedValues>;
  disabled?: boolean;
  exact?: boolean;
  compute?: undefined;
}): FieldPathValues<TFieldValues, TFieldNames>;
/** Watches multiple fields and derives a value via `compute`. */
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
  TFieldNames extends readonly FieldPath<TFieldValues>[] =
    readonly FieldPath<TFieldValues>[],
  TTransformedValues = TFieldValues,
  TComputeValue = unknown,
>(props: {
  name: readonly [...TFieldNames];
  defaultValue?: DeepPartialSkipArrayKey<TFieldValues>;
  control?: Control<TFieldValues, unknown, TTransformedValues>;
  disabled?: boolean;
  exact?: boolean;
  compute: (
    fieldValue: FieldPathValues<TFieldValues, TFieldNames>,
  ) => TComputeValue;
}): TComputeValue;
/** Watches the entire form; reads `control` from `FormProvider` context. */
export function useWatch<
  TFieldValues extends FieldValues = FieldValues,
>(): DeepPartialSkipArrayKey<TFieldValues>;
/**
 * Subscribes to field value changes and isolates re-renders to the hook level.
 *
 * @see [API](https://react-hook-form.com/docs/usewatch)
 *
 * @example
 * ```tsx
 * const email = useWatch({ control, name: "email" });
 * const all   = useWatch({ control });
 * const adult = useWatch({ control, name: "age", compute: (v) => v >= 18 });
 * ```
 */
export function useWatch<TFieldValues extends FieldValues>(
  watchProps?:
    | UseWatchProps<TFieldValues>
    | { control: SelectionLeafControl<any>; name?: '' }
    | AnyControl,
) {
  const props = watchProps as UseWatchProps<TFieldValues> | undefined;
  const formControl = useFormControlContext<TFieldValues>();
  const {
    control: _control = formControl,
    name: _name,
    defaultValue: _defaultValueProp,
    disabled,
    exact,
    compute,
  } = props || {};
  const [control, name, scope, relativeName] = useScope(_control, _name);
  if (!control) {
    throw new Error('Missing control');
  }
  const defaultValue = scopeDefaultValue(
    scope,
    relativeName,
    _defaultValueProp,
  );
  const _defaultValue = React.useRef(defaultValue);
  const _compute = React.useRef<((value: any) => unknown) | undefined>(compute);

  const _prevControl = React.useRef(control);
  const _prevName = React.useRef(name);
  const _prevScope = React.useRef(scope);

  _compute.current =
    scope &&
    (Array.isArray(relativeName)
      ? relativeName.some(scope.sub!)
      : scope.entries && !relativeName)
      ? (value: any) => {
          const output = Array.isArray(relativeName)
            ? scope.getValues!(relativeName)
            : scope.isItem
              ? mapItems(scope, value)
              : mapEntries(scope, value);
          return compute ? compute(output) : output;
        }
      : compute;

  const getInitialOutput = () => {
    const defaultValue = control._getWatch(
      name as InternalFieldName,
      _defaultValue.current as DeepPartialSkipArrayKey<TFieldValues>,
    );

    return _compute.current ? _compute.current(defaultValue) : defaultValue;
  };

  const [value, updateValue] = React.useState(getInitialOutput);
  const _computeFormValues = React.useRef<unknown>(value);

  const getCurrentOutput = React.useCallback(
    (values?: TFieldValues) => {
      const formValues = generateWatchOutput(
        name as InternalFieldName | InternalFieldName[],
        control._names,
        values || control._formValues,
        false,
        _defaultValue.current,
      );

      return _compute.current
        ? _compute.current(formValues as TFieldValues)
        : formValues;
    },
    [control._formValues, control._names, name],
  );

  const refreshValue = React.useCallback(
    (values?: TFieldValues) => {
      if (!disabled) {
        const formValues = generateWatchOutput(
          name as InternalFieldName | InternalFieldName[],
          control._names,
          values || control._formValues,
          false,
          _defaultValue.current,
        );

        if (_compute.current) {
          const computedFormValues = _compute.current(
            formValues as TFieldValues,
          );

          if (!deepEqual(computedFormValues, _computeFormValues.current)) {
            updateValue(() => computedFormValues);
            _computeFormValues.current = computedFormValues;
          }
        } else {
          updateValue(() => formValues);
          _computeFormValues.current = formValues;
        }
      }
    },
    [control._formValues, control._names, disabled, name],
  );

  const { resyncIfNeeded, snapshot } =
    useResyncOnReconnect<unknown>(getInitialOutput);

  const _refreshValue = React.useRef(refreshValue);
  _refreshValue.current = refreshValue;
  const _getCurrentOutput = React.useRef(getCurrentOutput);
  _getCurrentOutput.current = disabled ? () => value : getCurrentOutput;

  useIsomorphicLayoutEffect(() => {
    if (
      _prevControl.current !== control ||
      _prevScope.current !== scope ||
      !deepEqual(_prevName.current, name)
    ) {
      _prevControl.current = control;
      _prevName.current = name;
      _prevScope.current = scope;
      _refreshValue.current();
    } else {
      resyncIfNeeded(
        !disabled,
        () => _getCurrentOutput.current(),
        (currentValue) => {
          const nextValue = cloneObject(currentValue);
          updateValue(() => nextValue);
          _computeFormValues.current = nextValue;
        },
      );
    }

    const unsubscribe = control._subscribe({
      name,
      formState: {
        values: true,
      },
      exact,
      callback: (formState) => {
        _refreshValue.current(formState.values);
      },
    });

    return () => {
      unsubscribe();
      snapshot(!disabled, () =>
        _compute.current
          ? _computeFormValues.current
          : _getCurrentOutput.current(),
      );
    };
  }, [control, exact, name, disabled, scope, resyncIfNeeded, snapshot]);

  React.useEffect(() => control._removeUnmounted());

  // If name or control changed for this render, synchronously reflect the
  // latest value so callers (like useController) see the correct value
  // immediately on the same render.

  // Optimize: Check control reference first before expensive deepEqual
  const controlChanged =
    _prevControl.current !== control || _prevScope.current !== scope;
  const prevName = _prevName.current;
  const nameChanged = React.useMemo(
    () => !controlChanged && !deepEqual(prevName, name),
    [controlChanged, name, prevName],
  );

  if (controlChanged || nameChanged) {
    _defaultValue.current = defaultValue;
  }

  const shouldReturnImmediate = !disabled && (controlChanged || nameChanged);

  return shouldReturnImmediate ? getCurrentOutput() : value;
}
