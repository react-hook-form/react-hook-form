import type React from 'react';

import type {
  AnyControl,
  FieldArray as FieldArrayType,
  FieldArrayPath,
  FieldArrayProps,
  FieldValues,
  SelectionLeafFieldArrayRenderProps,
} from './types';
import { useFieldArray } from './useFieldArray';

type FieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TFieldArrayName extends FieldArrayPath<TFieldValues> =
    FieldArrayPath<TFieldValues>,
> = FieldArrayType<TFieldValues, TFieldArrayName>;

function FieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldArrayPath<TFieldValues> = FieldArrayPath<TFieldValues>,
  TKeyName extends string = 'id',
  TTransformedValues = TFieldValues,
>(
  props: FieldArrayProps<TFieldValues, TName, TKeyName, TTransformedValues> &
    AnyControl,
): React.ReactElement;
/** Field array for an array selection, `name` is optional. */
function FieldArray<T, TKeyName extends string = 'id'>(
  props: SelectionLeafFieldArrayRenderProps<T, TKeyName>,
): React.ReactElement;
/**
 * Component based on `useFieldArray` hook to work with controlled component.
 *
 * @example
 * ```tsx
 * function App() {
 *   const { control, register } = useForm<FormValues>({
 *     defaultValues: {
 *       test: [
 *         {
 *           value: '',
 *         },
 *       ],
 *     },
 *   });
 *
 *   return (
 *     <form>
 *       <FieldArray
 *         control={control}
 *         name="test"
 *         render={({ fields }) =>
 *           fields.map((field, index) => (
 *             <input key={field.id} {...register(`test.${index}.value`)} />
 *           ))
 *         }
 *       />
 *     </form>
 *   );
 * }
 * ```
 */
function FieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldArrayPath<TFieldValues> = FieldArrayPath<TFieldValues>,
  TKeyName extends string = 'id',
  TTransformedValues = TFieldValues,
>(
  props: FieldArrayProps<TFieldValues, TName, TKeyName, TTransformedValues>,
): React.ReactElement;
function FieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldArrayPath<TFieldValues> = FieldArrayPath<TFieldValues>,
  TKeyName extends string = 'id',
  TTransformedValues = TFieldValues,
>(
  props:
    | FieldArrayProps<TFieldValues, TName, TKeyName, TTransformedValues>
    | SelectionLeafFieldArrayRenderProps<any, TKeyName>,
) {
  return props.render(
    useFieldArray<TFieldValues, TName, TKeyName, TTransformedValues>(
      props as FieldArrayProps<
        TFieldValues,
        TName,
        TKeyName,
        TTransformedValues
      >,
    ) as never,
  );
}

export { FieldArray };
