import React from 'react';

import { scopeFormState } from './logic/createSelect';
import getFormStateSnapshot from './logic/getFormStateSnapshot';
import getProxyFormState from './logic/getProxyFormState';
import cloneObject from './utils/cloneObject';
import deepEqual from './utils/deepEqual';
import type {
  FieldValues,
  FormState,
  SelectionLeafControl,
  SelectionLeafFormState,
  UseFormStateProps,
  UseFormStateReturn,
} from './types';
import { useFormControlContext } from './useFormControlContext';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';
import { cloneFormState, useResyncOnReconnect } from './useResyncOnReconnect';
import { useScope } from './useScope';

/** Form state of a leaf selection. */
export function useFormState<T>(props: {
  control: SelectionLeafControl<T>;
  name?: '';
  disabled?: boolean;
  exact?: boolean;
  compute?: undefined;
}): SelectionLeafFormState<T>;
/** Computed form state of a leaf selection. */
export function useFormState<T, TComputeValue>(props: {
  control: SelectionLeafControl<T>;
  name?: '';
  disabled?: boolean;
  exact?: boolean;
  compute: (formState: SelectionLeafFormState<T>) => TComputeValue;
}): TComputeValue;
/** Subscribes to form state and derives a value via `compute`. */
export function useFormState<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
  TComputeValue = unknown,
>(
  props: UseFormStateProps<TFieldValues, TTransformedValues> & {
    compute: (formState: UseFormStateReturn<TFieldValues>) => TComputeValue;
  },
): TComputeValue;
/**
 * Subscribes to form state with re-renders isolated to this hook.
 * Optionally scope to specific field names to minimize re-render surface.
 *
 * @see [API](https://react-hook-form.com/docs/useformstate)
 *
 * @example
 * ```tsx
 * const { errors, isDirty } = useFormState({ control, name: "email" });
 * const canSave = useFormState({ control, compute: (s) => s.isDirty && s.isValid });
 * ```
 */
export function useFormState<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
>(
  props?: UseFormStateProps<TFieldValues, TTransformedValues> & {
    compute?: undefined;
  },
): UseFormStateReturn<TFieldValues>;
export function useFormState<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
>(
  formStateProps?:
    | UseFormStateProps<TFieldValues, TTransformedValues>
    | { control: SelectionLeafControl<any>; name?: '' },
): unknown {
  const props = formStateProps as UseFormStateProps<
    TFieldValues,
    TTransformedValues
  > & { compute?: (formState: UseFormStateReturn<TFieldValues>) => unknown };
  const formControl = useFormControlContext<
    TFieldValues,
    unknown,
    TTransformedValues
  >();
  const {
    control: _control = formControl,
    disabled,
    name: _name,
    exact,
    compute,
  } = props || {};
  const [control, name, scope] = useScope(_control, _name);
  if (!control) {
    throw new Error('Missing control');
  }

  const getCurrentFormState = () => getFormStateSnapshot(control);

  const [formState, updateFormState] =
    React.useState<FormState<TFieldValues>>(getCurrentFormState);
  const _latestFormState = React.useRef(formState);
  const _output = React.useRef<unknown>(undefined);
  const _localProxyFormState = React.useRef({
    isDirty: false,
    isLoading: false,
    dirtyFields: false,
    touchedFields: false,
    validatingFields: false,
    isValidating: false,
    isValid: false,
    errors: false,
  });

  const { resyncIfNeeded, snapshot } = useResyncOnReconnect<
    FormState<TFieldValues>
  >(getCurrentFormState, cloneFormState);

  const getScopedFormState = React.useCallback(
    (formState: FormState<TFieldValues>) =>
      scopeFormState(
        getProxyFormState(
          formState,
          control,
          _localProxyFormState.current,
          false,
        ),
        scope,
        control,
      ),
    [control, scope],
  );
  const getOutput =
    compute &&
    ((formState: FormState<TFieldValues>) =>
      compute(getScopedFormState(formState)));
  const _getOutput = React.useRef(getOutput);
  _getOutput.current = getOutput;

  useIsomorphicLayoutEffect(() => {
    const update = (formState: FormState<TFieldValues>) => {
      _latestFormState.current = formState;

      if (
        !_getOutput.current ||
        !deepEqual(_output.current, _getOutput.current(formState))
      ) {
        updateFormState(formState);
      }
    };

    resyncIfNeeded(!disabled, getCurrentFormState, update);

    const unsubscribe = control._subscribe({
      name,
      formState: _localProxyFormState.current,
      exact,
      callback: (formState) => {
        !disabled && update(getFormStateSnapshot(control, formState));
      },
    });

    return () => {
      unsubscribe();
      snapshot(!disabled, getCurrentFormState);
    };
  }, [control, name, disabled, exact, resyncIfNeeded, snapshot]);

  React.useEffect(() => {
    _localProxyFormState.current.isValid && control._setValid(true);
  }, [control]);

  const scopedFormState = React.useMemo(
    () => getScopedFormState(formState),
    [formState, getScopedFormState],
  );

  if (!getOutput) {
    return scopedFormState;
  }

  const output = getOutput(_latestFormState.current);

  if (!deepEqual(_output.current, output)) {
    _output.current = cloneObject(output);
  }

  return _output.current;
}
