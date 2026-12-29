import { act, renderHook } from '@testing-library/react';

import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';

describe('invalid index', () => {
  it.each([
    ['update', -1, { value: 'x' }],
    ['swap', -1, 0],
    ['swap', 0, 2],
    ['swap', 2, 0],
    ['move', 0, 2],
    ['move', 2, 0],
  ])('%s(%s, %j) leaves the rows untouched', (method, index, arg) => {
    const { result } = renderHook(() => {
      const { control, getValues } = useForm({
        defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
      });
      return { getValues, ...useFieldArray({ control, name: 'test' }) };
    });
    const { fields } = result.current;

    act(() => (result.current as any)[method](index, arg));

    expect(result.current.getValues('test')).toEqual([
      { value: 'a' },
      { value: 'b' },
    ]);
    expect(result.current.fields).toEqual(fields);
  });
});
