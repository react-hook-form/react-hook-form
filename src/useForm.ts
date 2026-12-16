import React from 'react';

import { DEFAULT_FORM_STATE, defaultOptions } from './logic/createFormControl';
import getProxyFormState from './logic/getProxyFormState';
import shouldRenderFormState from './logic/shouldRenderFormState';
import cloneObject from './utils/cloneObject';
import deepEqual from './utils/deepEqual';
import isBoolean from './utils/isBoolean';
import isEmptyObject from './utils/isEmptyObject';
import isFunction from './utils/isFunction';
import { FORM_ERROR_TYPE } from './constants';
import { createFormControl } from './logic';
import type {
  Control,
  FieldValues,
  FormState,
  UseFormProps,
  UseFormReturn,
} from './types';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';
import { cloneFormState, useResyncOnReconnect } from './useResyncOnReconnect';

const RESET_OPTIONS = {
  mode: defaultOptions.mode,
  reValidateMode: defaultOptions.reValidateMode,
  shouldFocusError: defaultOptions.shouldFocusError,
  resolver: undefined,
  criteriaMode: undefined,
  delayError: undefined,
  shouldUnregister: undefined,
  shouldUseNativeValidation: undefined,
  context: undefined,
  progressive: undefined,
  resetOptions: undefined,
  validate: undefined,
} as const;

/**
 * Core hook for managing a form. Returns all methods and state for
 * registration, validation, and submission.
 *
 * @see [API](https://react-hook-form.com/docs/useform)
 *
 * @example
 * ```tsx
 * const { register, handleSubmit, formState: { errors } } = useForm<FormValues>();
 * <form onSubmit={handleSubmit(onSubmit)}>
 *   <input {...register("email", { required: true })} />
 * </form>
 * ```
 */
export function useForm<
  TFieldValues extends FieldValues = FieldValues,
  TContext = any,
  TTransformedValues = TFieldValues,
>(
  props: UseFormProps<TFieldValues, TContext, TTransformedValues> = {},
): UseFormReturn<TFieldValues, TContext, TTransformedValues> {
  const { formControl, defaultValues } = props;
  const _formControl = React.useRef<
    UseFormReturn<TFieldValues, TContext, TTransformedValues> | undefined
  >(undefined);
  const _values = React.useRef<typeof props.values>(undefined);
  const _committedControl = React.useRef<
    Control<TFieldValues, TContext, TTransformedValues> | undefined
  >(undefined);
  const _clearExternalLoading = React.useRef(false);
  const _previousProps = React.useRef(props);
  const _hadDisabled = React.useRef(false);
  const _hadValidate = React.useRef(!!props.validate);
  const _hadErrors = React.useRef(!!props.errors);
  const _isMounted = React.useRef(false);
  const isExternalSyncDefaultValues =
    !!formControl && 'defaultValues' in props && !isFunction(defaultValues);

  if (
    !_formControl.current ||
    (formControl && _formControl.current.control !== formControl.control)
  ) {
    const isNewControl =
      !formControl || _committedControl.current !== formControl.control;
    _formControl.current = {
      ...(formControl || createFormControl(props).formControl),
      formState: {} as FormState<TFieldValues>,
    };

    if (isNewControl) {
      _previousProps.current = props;
      _hadDisabled.current = false;
      if (isExternalSyncDefaultValues && defaultValues) {
        formControl.reset(defaultValues, props.resetOptions);
      }
    }
  }

  const control = _formControl.current.control;
  const getInitialFormState = (): FormState<TFieldValues> => {
    if (formControl) {
      const state = control._formState;
      const isLoading =
        'defaultValues' in props ? isFunction(defaultValues) : state.isLoading;

      return {
        ...state,
        isReady: false,
        isLoading,
        errors: props.errors || state.errors,
        disabled: isBoolean(props.disabled) ? props.disabled : state.disabled,
        defaultValues: (isLoading && isEmptyObject(control._defaultValues)
          ? undefined
          : control._defaultValues) as FormState<TFieldValues>['defaultValues'],
      };
    }

    return {
      ...cloneObject(DEFAULT_FORM_STATE),
      isLoading: isFunction(defaultValues),
      errors: props.errors || {},
      disabled: props.disabled || false,
      defaultValues: isFunction(defaultValues) ? undefined : defaultValues,
    };
  };

  // A suspended render can update the ref before React commits the new state.
  const [prevControl, setPrevControl] = React.useState(control);
  const [storedFormState, updateFormState] =
    React.useState(getInitialFormState);
  let formState = storedFormState;

  if (prevControl !== control) {
    formState = getInitialFormState();
    setPrevControl(control);
    updateFormState(formState);
  }

  const removedOptions: Record<string, unknown> = {};

  for (const key in RESET_OPTIONS) {
    if (key in _previousProps.current && !(key in props)) {
      removedOptions[key] = RESET_OPTIONS[key as keyof typeof RESET_OPTIONS];
    }
  }

  if (_hadDisabled.current && !props.disabled) {
    removedOptions.disabled = false;
  }

  control._options = {
    ...removedOptions,
    ...props,
    ...(props.disabled === undefined &&
    !_hadDisabled.current &&
    isBoolean(control._options.disabled)
      ? { disabled: control._options.disabled }
      : {}),
  };
  _previousProps.current = props;

  const getCurrentFormState = () => ({
    ...control._formState,
    defaultValues:
      control._defaultValues as FormState<TFieldValues>['defaultValues'],
  });

  const { resyncIfNeeded, snapshot } = useResyncOnReconnect<
    FormState<TFieldValues>
  >(getCurrentFormState, cloneFormState);

  useIsomorphicLayoutEffect(() => {
    _committedControl.current = control;
    if (isExternalSyncDefaultValues && control._formState.isLoading) {
      control._formState.isLoading = false;
      _clearExternalLoading.current = true;
    }

    resyncIfNeeded(true, getCurrentFormState, updateFormState);

    const { unsubscribe } = control._subjects.state.subscribe({
      next: (formState) =>
        shouldRenderFormState(formState, control._proxyFormState, true) &&
        updateFormState({
          ...control._formState,
          defaultValues:
            control._defaultValues as FormState<TFieldValues>['defaultValues'],
        }),
    });

    updateFormState((data) => ({
      ...data,
      isReady: true,
    }));

    control._formState.isReady = true;
    control._subjects.state.next({ isReady: true });

    return () => {
      unsubscribe();
      snapshot(true, getCurrentFormState);
    };
  }, [control, isExternalSyncDefaultValues, resyncIfNeeded, snapshot]);

  React.useEffect(() => {
    control._disableForm(
      _hadDisabled.current && !props.disabled ? false : props.disabled,
    );
    _hadDisabled.current = !!props.disabled;
  }, [control, props.disabled]);

  React.useEffect(() => {
    if (props.mode) {
      control._options.mode = props.mode;
    }
    if (props.reValidateMode) {
      control._options.reValidateMode = props.reValidateMode;
    }
  }, [control, props.mode, props.reValidateMode]);

  React.useEffect(() => {
    if (props.errors) {
      control._setErrors(props.errors);
      control._focusError();
    } else if (_hadErrors.current) {
      control._setErrors({});
    }
    _hadErrors.current = !!props.errors;
  }, [control, props.errors]);

  React.useEffect(() => {
    if (_hadValidate.current && !props.validate) {
      _formControl.current && _formControl.current.clearErrors(FORM_ERROR_TYPE);
    }
    _hadValidate.current = !!props.validate;
  }, [props.validate]);

  React.useEffect(() => {
    props.shouldUnregister &&
      control._subjects.state.next({
        values: control._getWatch(),
      });
  }, [control, props.shouldUnregister]);

  React.useEffect(() => {
    if (control._proxyFormState.isDirty) {
      const isDirty = control._getDirty();
      if (isDirty !== formState.isDirty) {
        control._subjects.state.next({
          isDirty,
        });
      }
    }
  }, [control, formState.isDirty]);

  React.useEffect(() => {
    if (props.values && !deepEqual(props.values, _values.current)) {
      control._reset(props.values, {
        keepFieldsRef: true,
        ...control._options.resetOptions,
      });
      if (
        !(
          control._options.resetOptions &&
          control._options.resetOptions.keepIsValid
        )
      ) {
        control._setValid();
      }
      _values.current = props.values;
      updateFormState((state) => ({ ...state }));
    } else {
      control._resetDefaultValues();
    }
  }, [control, props.values]);

  React.useEffect(() => {
    if (_clearExternalLoading.current) {
      // All useFormState layout subscriptions are now connected.
      _clearExternalLoading.current = false;
      control._subjects.state.next({ isLoading: false });
    }

    if (!control._state.mount || (!_isMounted.current && !props.values)) {
      control._setValid();
      control._state.mount = true;
    }
    _isMounted.current = true;

    if (control._state.watch) {
      control._state.watch = false;
      control._subjects.state.next({ ...control._formState });
    }

    control._removeUnmounted();
  });

  _formControl.current.formState = React.useMemo(
    () => getProxyFormState(formState, control),
    [control, formState],
  );

  return _formControl.current;
}
