import type React from 'react';

import type {
  ControllerFieldState,
  ControllerRenderProps,
  UseControllerProps,
} from './controller';
import type { ErrorOption, FieldError, FieldErrors } from './errors';
import type { EventType } from './events';
import type { UseFieldArrayProps, UseFieldArrayReturn } from './fieldArray';
import type { FieldValues } from './fields';
import type {
  Control,
  FormState,
  ResetFieldConfig,
  SetFocusOptions,
  SetValueConfig,
  TriggerConfig,
  UseFormClearErrors,
  UseFormGetErrors,
  UseFormGetFieldState,
  UseFormGetValues,
  UseFormRegister,
  UseFormRegisterReturn,
  UseFormResetField,
  UseFormSetError,
  UseFormSetFocus,
  UseFormSetValue,
  UseFormSetValues,
  UseFormSubscribe,
  UseFormTrigger,
  UseFormUnregister,
  UseFormWatch,
} from './form';
import type {
  FieldArrayPath,
  FieldPath,
  FieldPathValue,
  Path,
  PathValue,
} from './path';
import type { BrowserNativeObject, IsAny } from './utils';
import type { RegisterOptions } from './validator';

declare const SELECTION_LEAF: unique symbol;

export type IsSelectionLeaf<T> =
  IsAny<T> extends true
    ? false
    : [NonNullable<T>] extends [BrowserNativeObject]
      ? true
      : [NonNullable<T>] extends [ReadonlyArray<any>]
        ? true
        : [NonNullable<T>] extends [FieldValues]
          ? false
          : true;

export type SelectionLeafValues<T> = { '': T };

export type SelectionValues<T> =
  IsSelectionLeaf<T> extends true
    ? SelectionLeafValues<T>
    : Extract<NonNullable<T>, FieldValues>;

declare const ANY_CONTROL: unique symbol;

export type AnyControl = { control: { readonly [ANY_CONTROL]: true } };

export type SelectionLeafName<T> = Extract<
  '',
  FieldPath<SelectionLeafValues<T>>
>;

export type SelectionLeafControl<T, TContext = any> = Control<
  SelectionLeafValues<T>,
  TContext
> & {
  readonly [SELECTION_LEAF]: T;
};

export type SelectionLeafFormState<T> = Omit<
  FormState<SelectionLeafValues<T>>,
  | 'errors'
  | 'dirtyFields'
  | 'touchedFields'
  | 'validatingFields'
  | 'defaultValues'
> & {
  defaultValues?: Readonly<T>;
};

export type SelectionPath<T> = [NonNullable<T>] extends [ReadonlyArray<any>]
  ? Path<NonNullable<T>> | number
  : IsSelectionLeaf<T> extends true
    ? never
    : FieldPath<SelectionValues<T>>;

export type SelectionPathValue<T, P> = P extends number
  ? NonNullable<T> extends ReadonlyArray<infer U>
    ? U
    : never
  : P extends Path<NonNullable<T>>
    ? PathValue<NonNullable<T>, P>
    : never;

export type SelectionFieldState = {
  invalid: boolean;
  isDirty: boolean;
  isTouched: boolean;
  isValidating: boolean;
  error?: FieldError;
};

export type SelectionTemplatePath<T> =
  IsSelectionLeaf<T> extends true
    ? [NonNullable<T>] extends [ReadonlyArray<any>]
      ? Path<NonNullable<T>>
      : never
    : Path<NonNullable<T>>;

export type SelectionTemplate<T> = '' | SelectionTemplatePath<T>;

type SelectionTemplateMap<T> = { [key: string]: SelectionTemplate<T> };

export type SelectionTemplateValue<T, M> = M extends ''
  ? T
  : M extends SelectionTemplatePath<T> & Path<NonNullable<T>>
    ? PathValue<NonNullable<T>, M>
    : { [K in keyof M]: SelectionTemplateValue<T, M[K]> };

type SelectionItem<T> =
  NonNullable<T> extends ReadonlyArray<infer U> ? U : never;

export type SelectionSelect<T, TContext> = {
  <P extends SelectionPath<T>>(
    path: P,
  ): FormSelection<SelectionPathValue<T, P>, TContext>;
  <M extends SelectionTemplateMap<T>>(
    template: M,
  ): FormSelection<SelectionTemplateValue<T, M>, TContext>;
  <
    M extends
      | SelectionTemplate<SelectionItem<T>>
      | SelectionTemplateMap<SelectionItem<T>>,
  >(
    template: [NonNullable<T>] extends [ReadonlyArray<any>] ? [M] : never,
  ): FormSelection<SelectionTemplateValue<SelectionItem<T>, M>[], TContext>;
};

export type SelectionShared<T, TContext> = {
  /** Full path of the selection. */
  readonly name: string;
  /** Select a nested path, or reshape the selection with a map of paths. */
  select: SelectionSelect<T, TContext>;
  narrow: <K extends keyof NonNullable<T>, V extends NonNullable<T>[K]>(
    key: K,
    value: V,
  ) => FormSelection<Extract<NonNullable<T>, Record<K, V>>, TContext>;
  cast: <R>() => FormSelection<R, TContext>;
};

export type SelectionMap<T, TContext> = {
  /** Map field array `fields` to item selections. */
  map: <F, R>(
    fields: readonly F[],
    callback: (
      field: F,
      item: FormSelection<SelectionItem<T>, TContext>,
      index: number,
      fields: readonly F[],
      origin: FormSelection<T, TContext>,
    ) => R,
  ) => R[];
};

export type ObjectSelection<
  TFieldValues extends FieldValues,
  TContext = any,
  TTransformedValues = TFieldValues,
> = SelectionShared<TFieldValues, TContext> & {
  control: Control<TFieldValues, TContext, TTransformedValues>;
  readonly formState: FormState<TFieldValues>;
  register: UseFormRegister<TFieldValues>;
  unregister: UseFormUnregister<TFieldValues>;
  watch: UseFormWatch<TFieldValues>;
  getValues: UseFormGetValues<TFieldValues>;
  getErrors: UseFormGetErrors<TFieldValues>;
  getFieldState: UseFormGetFieldState<TFieldValues>;
  setError: UseFormSetError<TFieldValues>;
  clearErrors: UseFormClearErrors<TFieldValues>;
  setValue: UseFormSetValue<TFieldValues>;
  setValues: UseFormSetValues<TFieldValues>;
  trigger: UseFormTrigger<TFieldValues>;
  resetField: UseFormResetField<TFieldValues>;
  setFocus: UseFormSetFocus<TFieldValues>;
  subscribe: UseFormSubscribe<TFieldValues>;
};

export type LeafSelection<T, TContext = any> = SelectionShared<T, TContext> & {
  control: SelectionLeafControl<T, TContext>;
  readonly formState: SelectionLeafFormState<T>;
  register: (
    options?: RegisterOptions<SelectionLeafValues<T>, SelectionLeafName<T>>,
  ) => UseFormRegisterReturn<string>;
  unregister: (options?: Parameters<UseFormUnregister<FieldValues>>[1]) => void;
  watch: {
    (): T;
    (callback: (value: T, info: { name?: string; type?: EventType }) => void): {
      unsubscribe: () => void;
    };
  };
  getValues: () => T;
  getErrors: () => FieldErrors<SelectionLeafValues<T>>[''];
  getFieldState: () => SelectionFieldState;
  setError: (error: ErrorOption, options?: { shouldFocus: boolean }) => void;
  clearErrors: () => void;
  setValues: (value: T | ((value: T) => T), options?: SetValueConfig) => void;
  trigger: (options?: TriggerConfig) => Promise<boolean>;
  resetField: (
    options?: ResetFieldConfig<SelectionLeafValues<T>, SelectionLeafName<T>>,
  ) => void;
  setFocus: (options?: SetFocusOptions) => void;
} & ([NonNullable<T>] extends [ReadonlyArray<any>]
    ? SelectionMap<T, TContext>
    : unknown);

/** A selection returned by `form.select()`. */
export type FormSelection<
  T,
  TContext = any,
  TTransformedValues = SelectionValues<T>,
> =
  IsSelectionLeaf<T> extends true
    ? LeafSelection<T, TContext>
    : ObjectSelection<SelectionValues<T>, TContext, TTransformedValues>;

export type UseFormSelect<
  TFieldValues extends FieldValues,
  TContext = any,
  TTransformedValues = TFieldValues,
> = {
  (): ObjectSelection<TFieldValues, TContext, TTransformedValues>;
  <TFieldName extends FieldPath<TFieldValues>>(
    name: TFieldName,
  ): FormSelection<FieldPathValue<TFieldValues, TFieldName>, TContext>;
  <M extends SelectionTemplateMap<TFieldValues>>(
    template: M,
  ): FormSelection<SelectionTemplateValue<TFieldValues, M>, TContext>;
};

export type SelectionLeafControllerProps<T> = Omit<
  UseControllerProps<SelectionLeafValues<T>, SelectionLeafName<T>>,
  'name' | 'control'
> & {
  control: SelectionLeafControl<T>;
  name?: '';
};

export type SelectionLeafControllerReturn<T> = {
  field: Omit<
    ControllerRenderProps<SelectionLeafValues<T>, SelectionLeafName<T>>,
    'name'
  > & {
    name: string;
  };
  fieldState: ControllerFieldState;
  formState: SelectionLeafFormState<T>;
};

export type SelectionLeafControllerRenderProps<T> =
  SelectionLeafControllerProps<T> & {
    render: (props: SelectionLeafControllerReturn<T>) => React.ReactElement;
  };

export type SelectionLeafArrayName<T> = Extract<
  '',
  FieldArrayPath<SelectionLeafValues<T>>
>;

export type SelectionLeafFieldArrayProps<
  T,
  TKeyName extends string = 'id',
> = Omit<
  UseFieldArrayProps<
    SelectionLeafValues<T>,
    SelectionLeafArrayName<T>,
    TKeyName
  >,
  'name' | 'control'
> & {
  control: SelectionLeafControl<T>;
  name?: '';
};

export type SelectionLeafFieldArrayReturn<
  T,
  TKeyName extends string = 'id',
> = UseFieldArrayReturn<
  SelectionLeafValues<T>,
  SelectionLeafArrayName<T>,
  TKeyName
>;

export type SelectionLeafFieldArrayRenderProps<
  T,
  TKeyName extends string = 'id',
> = SelectionLeafFieldArrayProps<T, TKeyName> & {
  render: (
    fieldArray: SelectionLeafFieldArrayReturn<T, TKeyName>,
  ) => React.ReactElement;
};
