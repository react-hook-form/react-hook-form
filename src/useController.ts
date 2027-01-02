import React from 'react';

import { mapItems, scopeFormState, scopeRules } from './logic/createSelect';
import getEventValue from './logic/getEventValue';
import getFieldArrayItemNames from './logic/getFieldArrayItemNames';
import getNullAncestorValue from './logic/getNullAncestorValue';
import isNameInFieldArray from './logic/isNameInFieldArray';
import cloneObject from './utils/cloneObject';
import get from './utils/get';
import isBoolean from './utils/isBoolean';
import isFocusable from './utils/isFocusable';
import isFunction from './utils/isFunction';
import isUndefined from './utils/isUndefined';
import live from './utils/live';
import set from './utils/set';
import { EVENTS } from './constants';
import type {
  AnyControl,
  ControllerFieldState,
  Field,
  FieldPath,
  FieldPathValue,
  FieldValues,
  FormState,
  InternalFieldName,
  Ref,
  SelectionLeafControllerProps,
  SelectionLeafControllerReturn,
  UseControllerProps,
  UseControllerReturn,
} from './types';
import { useFormControlContext } from './useFormControlContext';
import { useFormState } from './useFormState';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';
import { useScope } from './useScope';
import { useWatch } from './useWatch';

export function useController<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
>(
  props: UseControllerProps<TFieldValues, TName, TTransformedValues> &
    AnyControl,
): UseControllerReturn<TFieldValues, TName>;
/** Controller for a leaf selection, `name` is optional. */
export function useController<T>(
  props: SelectionLeafControllerProps<T>,
): SelectionLeafControllerReturn<T>;
/**
 * Hook for controlled inputs. Returns `field`, `fieldState`, and `formState`.
 * Re-renders are isolated to the hook level.
 *
 * @see [API](https://react-hook-form.com/docs/usecontroller)
 *
 * @example
 * ```tsx
 * const { field, fieldState } = useController({ control, name: "email" });
 * return <input {...field} />;
 * ```
 */
export function useController<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
>(
  props: UseControllerProps<TFieldValues, TName, TTransformedValues>,
): UseControllerReturn<TFieldValues, TName>;
export function useController<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
>(
  controllerProps:
    | UseControllerProps<TFieldValues, TName, TTransformedValues>
    | SelectionLeafControllerProps<any>,
): UseControllerReturn<TFieldValues, TName> {
  const props = controllerProps as UseControllerProps<
    TFieldValues,
    TName,
    TTransformedValues
  >;
  const formControl = useFormControlContext<
    TFieldValues,
    unknown,
    TTransformedValues
  >();
  const {
    name: _name,
    disabled,
    control: _control = formControl,
    shouldUnregister,
    defaultValue: _defaultValue,
    exact = true,
  } = props;
  const [control, name, scope, relativeName] = useScope(_control, _name);
  if (!control) {
    throw new Error('Missing control');
  }
  const isArrayField = isNameInFieldArray(control._names.array, name);
  const rules = scopeRules(scope, props.rules, !relativeName);
  const defaultValue = relativeName
    ? _defaultValue
    : mapItems(scope, _defaultValue, true);

  const defaultValueMemo = React.useMemo(() => {
    const resolved = get(
      control._formValues,
      name,
      get(control._defaultValues, name, defaultValue),
    );

    return (
      isUndefined(resolved) ? getNullAncestorValue(control, name) : resolved
    ) as FieldPathValue<TFieldValues, TName>;
  }, [control, name, defaultValue]);

  const watchedValue = useWatch({
    control,
    name,
    defaultValue: defaultValueMemo,
    exact,
  });
  const value = React.useMemo(
    () => (relativeName ? watchedValue : mapItems(scope, watchedValue)),
    [watchedValue, scope, relativeName],
  );

  const formState = useFormState({
    control,
    name,
    exact,
  });

  const _props = React.useRef(props);
  const _shouldUnregister = React.useRef(shouldUnregister);
  const _proxyRef = React.useRef<Ref | null>(null);
  const _elementRef = React.useRef<unknown>(null);

  const _registeredName = React.useRef<string | undefined>(undefined);
  const _registerProps = React.useRef(
    control.register(name, {
      ...rules,
      value:
        _registeredName.current === name && !get(control._fields, name)
          ? undefined
          : watchedValue,
      ...(isBoolean(props.disabled) ? { disabled: props.disabled } : {}),
    }),
  );

  _registeredName.current = name;
  _props.current = { ...props, control, rules, defaultValue };

  const fieldState = React.useMemo(
    () =>
      Object.defineProperties(
        {},
        {
          invalid: {
            enumerable: true,
            get: () => !!get(formState.errors, name),
          },
          isDirty: {
            enumerable: true,
            get: () => !!get(formState.dirtyFields, name),
          },
          isTouched: {
            enumerable: true,
            get: () => !!get(formState.touchedFields, name),
          },
          isValidating: {
            enumerable: true,
            get: () => !!get(formState.validatingFields, name),
          },
          error: {
            enumerable: true,
            get: () => get(formState.errors, name),
          },
        },
      ) as ControllerFieldState,
    [formState, name],
  );

  const onChange = React.useCallback(
    (event: unknown) => {
      const value = (
        relativeName
          ? getEventValue(event)
          : mapItems(
              scope,
              getEventValue(event),
              true,
              get(control._formValues, name),
            )
      ) as FieldPathValue<TFieldValues, TName>;

      if (!get(control._fields, name)) {
        _registerProps.current = control.register(name, {
          ..._props.current.rules,
          value,
        });
      }

      return _registerProps.current.onChange({
        target: {
          value,
          name,
        },
        type: EVENTS.CHANGE,
      });
    },
    [name, control, scope, relativeName],
  );

  const onBlur = React.useCallback(() => {
    const value: FieldPathValue<TFieldValues, TName> = get(
      control._formValues,
      name,
    );

    if (!get(control._fields, name)) {
      _registerProps.current = control.register(name, {
        ..._props.current.rules,
        value,
      });
    }

    return _registerProps.current.onBlur({
      target: {
        value,
        name,
      },
      type: EVENTS.BLUR,
    });
  }, [name, control]);

  const ref = React.useCallback(
    (elm: Partial<HTMLInputElement> | null) => {
      if (elm) {
        _elementRef.current = elm;
        const focus = () => isFunction(elm.focus) && elm.focus();
        _proxyRef.current = {
          get focus() {
            return isFocusable(elm as Ref) ? focus : undefined;
          },
          select: () => isFunction(elm.select) && elm.select(),
          get validationMessage() {
            return elm.validationMessage;
          },
          setCustomValidity: (message: string) =>
            isFunction(elm.setCustomValidity) && elm.setCustomValidity(message),
          reportValidity: () =>
            isFunction(elm.reportValidity) && elm.reportValidity(),
        } as Ref;
      }

      const field: Field | undefined = get(control._fields, name);

      if (field && field._f && elm) {
        field._f.ref = _proxyRef.current as Ref;
        field._f._c = true;
      }
    },
    [control._fields, name],
  );

  const field = React.useMemo(
    () => ({
      name,
      value,
      ...(isBoolean(disabled) || formState.disabled
        ? { disabled: formState.disabled || disabled }
        : {}),
      onChange,
      onBlur,
      ref,
    }),
    [name, disabled, formState.disabled, onChange, onBlur, ref, value],
  );

  React.useEffect(() => {
    _shouldUnregister.current = shouldUnregister;

    if (control._options.shouldUnregister || shouldUnregister) {
      const value = cloneObject(
        get(
          control._defaultValues,
          name,
          get(
            control._options.defaultValues,
            name,
            _props.current.defaultValue,
          ),
        ),
      );
      const isAddedRow = getFieldArrayItemNames(
        control._names.array,
        name,
      ).some((rowName) => isUndefined(get(control._defaultValues, rowName)));

      if (!isAddedRow) {
        set(control._defaultValues, name, value);
      }
      if (isUndefined(get(control._formValues, name))) {
        set(control._formValues, name, value);
        control._subjects.state.next({ isDirty: control._getDirty() });
      }
    } else if (
      !isArrayField &&
      !isUndefined(_props.current.defaultValue) &&
      isUndefined(get(control._defaultValues, name))
    ) {
      set(
        control._defaultValues,
        name,
        cloneObject(_props.current.defaultValue),
      );
      control._subjects.state.next({
        defaultValues:
          control._defaultValues as FormState<TFieldValues>['defaultValues'],
      });
    }
  }, [control, name, isArrayField, shouldUnregister]);

  useIsomorphicLayoutEffect(() => {
    const field: Field | undefined = get(control._fields, name);

    if (isArrayField && field && field._f) {
      field._f._owner = _registerProps;
    }
  }, [name, control, isArrayField]);

  React.useEffect(() => {
    _registerProps.current = control.register(name, {
      ..._props.current.rules,
      ...(isBoolean(_props.current.disabled)
        ? { disabled: _props.current.disabled }
        : {}),
    });

    const updateMounted = (name: InternalFieldName, value: boolean) => {
      const field: Field = get(control._fields, name);

      if (field && field._f) {
        field._f.mount = value;
        field._f._c = value;
      }
    };

    updateMounted(name, true);

    !isArrayField &&
      control.register(name, {
        ..._props.current.rules,
        ...(isBoolean(_props.current.disabled)
          ? { disabled: _props.current.disabled }
          : {}),
      });

    if (_proxyRef.current) {
      const field: Field = get(control._fields, name);
      if (field && field._f) {
        field._f.ref = _proxyRef.current;
      }
    }

    return () => {
      const field: Field | undefined = get(control._fields, name);
      const owner = isArrayField && field && field._f && field._f._owner;

      if (owner && owner !== _registerProps) {
        return;
      }

      const shouldUnregisterField =
        (control._options.shouldUnregister || _shouldUnregister.current) &&
        !(
          _props.current.control === control &&
          _registeredName.current === name &&
          live(_elementRef.current as Ref)
        );

      (
        isArrayField
          ? shouldUnregisterField && !control._state.action
          : shouldUnregisterField
      )
        ? control.unregister(name)
        : updateMounted(name, false);
    };
  }, [name, control, isArrayField]);

  React.useEffect(() => {
    control._setDisabledField({
      disabled,
      name,
    });
  }, [disabled, name, control]);

  return React.useMemo(
    () => ({
      field,
      formState: scopeFormState(formState, scope, control),
      fieldState,
    }),
    [field, formState, fieldState, scope, control],
  );
}
