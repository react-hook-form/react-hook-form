import React from 'react';

import isEmptyObject from './utils/isEmptyObject';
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
    : isString(errors.type) || (isFieldArray && !isEmptyObject(errors))
      ? (errors as FieldError)
      : undefined;
  // Check the shape, not the truthiness: a child field named `type`,
  // `message` or `types` puts an error object under that key.
  const hasError = (error?: FieldError) =>
    !!error &&
    (isString(error.type) ||
      isString(error.message) ||
      (isObject(error.types) &&
        Object.values(error.types).every((value) => !isObject(value))));
  const error =
    (isFieldArray && !hasError(fieldError) && fieldError && fieldError.root) ||
    fieldError;

  // A name whose errors are all on its children (`user` when only
  // `user.firstName` failed, or `root` when only `root.server` was set) has no
  // message of its own, so render nothing instead of an empty `as` element.
  if (!error || !hasError(error)) {
    return null;
  }

  const message =
    isString(error.type) || isString(error.message) ? error.message || '' : '';

  if (render) {
    return render({ message, messages: error.types }) as React.ReactElement;
  }

  return React.createElement(as || React.Fragment, null, message);
};
