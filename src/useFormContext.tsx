import React from 'react';

import shouldRenderFormState from './logic/shouldRenderFormState';
import type {
  Control,
  FieldValues,
  FormProviderProps,
  UseFormReturn,
} from './types';
import { HookFormControlContext } from './useFormControlContext';
import { useFormState } from './useFormState';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

const HookFormContext = React.createContext<UseFormReturn | null>(null);
HookFormContext.displayName = 'HookFormContext';

/**
 * Retrieves all `useForm` methods from the nearest `FormProvider`.
 * Use in deeply nested components to avoid prop-drilling.
 *
 * @see [API](https://react-hook-form.com/docs/useformcontext)
 *
 * @example
 * ```tsx
 * const { register } = useFormContext<FormValues>();
 * ```
 */
export const useFormContext = <
  TFieldValues extends FieldValues,
  TContext = unknown,
  TTransformedValues = TFieldValues,
>(): UseFormReturn<TFieldValues, TContext, TTransformedValues> =>
  React.useContext(HookFormContext) as UseFormReturn<
    TFieldValues,
    TContext,
    TTransformedValues
  >;

/**
 * Provides all `useForm` methods to the component tree via React Context.
 * Pair with `useFormContext` to consume them in any descendant.
 *
 * @see [API](https://react-hook-form.com/docs/useformcontext)
 *
 * @example
 * ```tsx
 * <FormProvider form={methods}>
 *   <form onSubmit={methods.handleSubmit(onSubmit)}>{children}</form>
 * </FormProvider>
 * ```
 */
export const FormProvider = <
  TFieldValues extends FieldValues,
  TContext = unknown,
  TTransformedValues = TFieldValues,
>(
  props: FormProviderProps<TFieldValues, TContext, TTransformedValues>,
) => {
  const { children, ...rest } = props;
  const form = ('form' in rest ? rest.form : rest) as UseFormReturn<
    TFieldValues,
    TContext,
    TTransformedValues
  >;
  const formState = useFormState({ control: form.control });
  const [version, rerender] = React.useReducer((count: number) => count + 1, 0);

  useIsomorphicLayoutEffect(
    () =>
      form.control._subjects.state.subscribe({
        next: (state) =>
          shouldRenderFormState(state, form.control._proxyFormState, true) &&
          rerender(),
      }).unsubscribe,
    [form.control],
  );

  const memoizedValue = React.useMemo(
    () => ({ ...form, formState }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      formState,
      version,
      form.clearErrors,
      form.control,
      form.getErrors,
      form.getFieldState,
      form.getValues,
      form.handleSubmit,
      form.register,
      form.reset,
      form.resetDefaultValues,
      form.resetField,
      form.select,
      form.setError,
      form.setFocus,
      form.setValue,
      form.setValues,
      form.subscribe,
      form.trigger,
      form.unregister,
      form.watch,
    ],
  );

  return (
    <HookFormContext.Provider value={memoizedValue as unknown as UseFormReturn}>
      <HookFormControlContext.Provider value={memoizedValue.control as Control}>
        {children}
      </HookFormControlContext.Provider>
    </HookFormContext.Provider>
  );
};
