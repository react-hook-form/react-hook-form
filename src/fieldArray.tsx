import type React from 'react';

import type {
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

/** Field array for an array selection, `name` is optional. */
function FieldArray<T>(
  props: SelectionLeafFieldArrayRenderProps<T>,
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
>(props: FieldArrayProps<TFieldValues, TName>): React.ReactElement;
function FieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldArrayPath<TFieldValues> = FieldArrayPath<TFieldValues>,
>(
  props:
    | FieldArrayProps<TFieldValues, TName>
    | SelectionLeafFieldArrayRenderProps<any>,
) {
  return props.render(
    useFieldArray<TFieldValues, TName>(
      props as FieldArrayProps<TFieldValues, TName>,
    ) as never,
  );
}

export { FieldArray };
