import React from 'react';

import { scopeFormState } from './logic/createSelect';
import getFormStateSnapshot from './logic/getFormStateSnapshot';
import getProxyFormState from './logic/getProxyFormState';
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
}): SelectionLeafFormState<T>;
/**
 * Subscribes to form state with re-renders isolated to this hook.
 * Optionally scope to specific field names to minimize re-render surface.
 *
 * @see [API](https://react-hook-form.com/docs/useformstate)
 *
 * @example
 * ```tsx
 * const { errors, isDirty } = useFormState({ control, name: "email" });
 * ```
 */
export function useFormState<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
>(
  props?: UseFormStateProps<TFieldValues, TTransformedValues>,
): UseFormStateReturn<TFieldValues>;
export function useFormState<
  TFieldValues extends FieldValues = FieldValues,
  TTransformedValues = TFieldValues,
>(
  formStateProps?:
    | UseFormStateProps<TFieldValues, TTransformedValues>
    | { control: SelectionLeafControl<any>; name?: '' },
): UseFormStateReturn<TFieldValues> {
  const props = formStateProps as UseFormStateProps<
    TFieldValues,
    TTransformedValues
  >;
  const formControl = useFormControlContext<
    TFieldValues,
    unknown,
    TTransformedValues
  >();
  const {
    control: _control = formControl,
    disabled,
    name: _name,
    exact = false,
  } = props || {};
  const [control, name, scope] = useScope(_control, _name);
  if (!control) {
    throw new Error('Missing control');
  }

  const getCurrentFormState = () => getFormStateSnapshot(control);

  const [formState, updateFormState] =
    React.useState<FormState<TFieldValues>>(getCurrentFormState);
  const _previousFilter = React.useRef({ name, exact });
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

  useIsomorphicLayoutEffect(() => {
    if (
      !disabled &&
      (exact !== _previousFilter.current.exact ||
        !deepEqual(name, _previousFilter.current.name))
    ) {
      _previousFilter.current = { name, exact };
      updateFormState(getCurrentFormState());
    } else {
      resyncIfNeeded(!disabled, getCurrentFormState, updateFormState);
    }

    const unsubscribe = control._subscribe({
      name,
      formState: _localProxyFormState.current,
      exact,
      callback: (formState) => {
        !disabled && updateFormState(getFormStateSnapshot(control, formState));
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

  return React.useMemo(() => {
    const proxyFormState = getProxyFormState(
      formState,
      control,
      _localProxyFormState.current,
      false,
    );

    return scopeFormState(proxyFormState, scope, control);
  }, [formState, control, scope]);
}
