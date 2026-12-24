import React from 'react';

import isObject from './utils/isObject';
import isString from './utils/isString';
import type {
  Control,
  FieldError,
  FieldPath,
  FieldValues,
  Message,
  MultipleFieldErrors,
} from './types';
import { useFormControlContext } from './useFormControlContext';
import { useFormState } from './useFormState';
import { useScope } from './useScope';
import { get } from './utils';

export type ErrorMessageProps<TFieldValues extends FieldValues = FieldValues> =
  {
    as?: React.ElementType;
    control?: Control<TFieldValues>;
    name: FieldPath<TFieldValues> | `root.${string}` | 'root';
    render?: (data: {
      message: Message;
      messages?: MultipleFieldErrors;
    }) => React.ReactNode;
  };

const hasOwnError = (error: FieldError) =>
  isString(error.type) ||
  typeof error.type === 'number' ||
  isString(error.message) ||
  (isObject(error.types) && !Object.values(error.types).some(isObject));

/**
 * Displays the validation error for a single field.
 * Reads from `control` when provided, otherwise from the nearest `FormProvider`.
 *
 * @see [API](https://react-hook-form.com/docs/useformstate/errormessage)
 *
 * @example
 * ```tsx
 * <ErrorMessage control={control} name="email" as="p" />
 * <ErrorMessage name="email" as="span" />
 * <ErrorMessage control={control} name="email"
 *   render={({ message }) => <Alert>{message}</Alert>} />
 * ```
 */
export const ErrorMessage = <TFieldValues extends FieldValues = FieldValues>({
  as,
  control,
  name,
  render,
}: ErrorMessageProps<TFieldValues>) => {
  const { errors } = useFormState<TFieldValues>({
    control,
    name: name as FieldPath<TFieldValues>,
  });

  const formControl = useFormControlContext<TFieldValues>();
  const [scopedControl, scopedName] = useScope(control || formControl, name);

  const isFieldArray =
    scopedControl._names.array.has(scopedName) ||
    Array.isArray(get(scopedControl._formValues, scopedName));

  const fieldError: FieldError | undefined = name
    ? get(errors, name)
    : (errors as FieldError);
  const error =
    isFieldArray && fieldError && !hasOwnError(fieldError)
      ? fieldError.root
      : fieldError;

  if (!error || !hasOwnError(error)) {
    return null;
  }

  const message =
    isString(error.type) || isString(error.message) ? error.message || '' : '';

  if (render) {
    return render({ message, messages: error.types }) as React.ReactElement;
  }

  return React.createElement(as || React.Fragment, null, message);
};
