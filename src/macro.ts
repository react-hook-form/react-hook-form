import type {
  FieldPath,
  FieldValues,
  RegisterOptions,
  UseFormRegisterReturn,
  UseFormReturn,
} from './types';

export const field: <
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(
  form: Pick<
    UseFormReturn<TFieldValues>,
    'register' | 'getFieldState' | 'formState'
  >,
  name: TName,
  options?: RegisterOptions<TFieldValues, TName>,
) => UseFormRegisterReturn<TName> = () => {
  throw new Error(
    'Add the react-hook-form/babel plugin to compile field calls.',
  );
};
