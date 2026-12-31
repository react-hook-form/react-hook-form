import { act, renderHook } from '@testing-library/react';

import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';

describe('useFieldArray row values', () => {
  it.each([
    { type: 'string', value: '', other: 'ab' },
    { type: 'number', value: 0, other: 1 },
    { type: 'boolean', value: false, other: true },
  ])(
    'should expose $type row values through append, update and replace',
    ({ value, other }) => {
      const { result } = renderHook(() => {
        const form = useForm<{ items: (string | number | boolean)[] }>({
          defaultValues: { items: [value, other] },
        });

        return {
          ...useFieldArray({ control: form.control, name: 'items' }),
          getValues: form.getValues,
        };
      });
      const expectRows = (values: (string | number | boolean)[]) => {
        expect(result.current.fields).toEqual(
          values.map((value) => ({ value, key: expect.any(String) })),
        );
        expect(result.current.fields.map((field) => field.value)).toEqual(
          values,
        );
        expect(result.current.getValues('items')).toEqual(values);
      };

      expectRows([value, other]);

      const key = result.current.fields[0].key;

      act(() => result.current.append(value));
      expectRows([value, other, value]);
      expect(result.current.fields[0].key).toBe(key);

      act(() => result.current.update(1, value));
      expectRows([value, value, value]);
      expect(result.current.fields[0].key).toBe(key);

      act(() => result.current.replace([other, value]));
      expectRows([other, value]);
    },
  );

  it.each([true, false, undefined])(
    'should preserve primitive values when disabled is %s',
    (disabled) => {
      const { result } = renderHook(() => {
        const { control } = useForm({
          defaultValues: { items: ['', 0, false] },
        });

        return useFieldArray({ control, name: 'items', disabled });
      });

      expect(result.current.fields).toEqual(
        ['', 0, false].map((value) => ({
          value,
          key: expect.any(String),
          ...(disabled === undefined ? {} : { disabled }),
        })),
      );
    },
  );

  it('should keep null rows and their keys through update and remove', () => {
    const { result } = renderHook(() => {
      const form = useForm<{ items: (string | null)[] }>({
        defaultValues: { items: [null, 'a', null, 'b'] },
      });

      return {
        ...useFieldArray({ control: form.control, name: 'items' }),
        getValues: form.getValues,
      };
    });

    const keys = result.current.fields.map((field) => field.key);

    act(() => result.current.update(1, 'c'));

    expect(result.current.fields[0].key).toBe(keys[0]);
    expect(result.current.fields[2].key).toBe(keys[2]);

    act(() => result.current.remove([1, 3]));

    expect(result.current.getValues('items')).toEqual([null, null]);
    expect(result.current.fields.map((field) => field.key)).toEqual([
      keys[0],
      keys[2],
    ]);
  });

  it('should keep object rows and their own key, value and disabled under value', () => {
    class Row {
      constructor(public name: string) {}
    }

    const nullPrototypeRow = Object.assign(Object.create(null), {
      name: 'null prototype',
    });
    const items = [
      { name: 'first' },
      { name: 'second', value: 0, key: 'stored', disabled: true },
      new Row('class'),
      nullPrototypeRow,
    ];
    const { result } = renderHook(() => {
      const { control } = useForm({ defaultValues: { items } });

      return useFieldArray({ control, name: 'items', disabled: false });
    });

    expect(result.current.fields).toEqual(
      items.map((item) => ({
        key: expect.any(String),
        value: item,
        disabled: false,
      })),
    );
    expect(result.current.fields[1].key).not.toBe('stored');
  });

  it('should keep an earlier fields snapshot unchanged after setValue on a row', () => {
    const { result } = renderHook(() => {
      const form = useForm<{ items: { name: string }[] }>({
        defaultValues: { items: [{ name: 'a' }] },
      });

      return {
        setValue: form.setValue,
        ...useFieldArray({ control: form.control, name: 'items' }),
      };
    });
    const snapshot = result.current.fields;

    act(() => result.current.setValue('items.0.name', 'b'));

    expect(snapshot[0].value).toEqual({ name: 'a' });
  });

  it('should keep a fields snapshot taken after an action unchanged after setValue on a row', () => {
    const { result } = renderHook(() => {
      const form = useForm<{ items: { name: string }[] }>({
        defaultValues: { items: [{ name: 'a' }] },
      });

      return {
        setValue: form.setValue,
        ...useFieldArray({ control: form.control, name: 'items' }),
      };
    });

    act(() => result.current.append({ name: 'b' }));

    const snapshot = result.current.fields;

    act(() => result.current.setValue('items.0.name', 'c'));
    act(() => result.current.setValue('items.1.name', 'd'));

    expect(snapshot.map((field) => field.value)).toEqual([
      { name: 'a' },
      { name: 'b' },
    ]);
  });

  it('should switch between primitive and object rows through update', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{
        items: (string | { name: string })[];
      }>({ defaultValues: { items: ['initial', { name: 'object' }] } });

      return useFieldArray({ control, name: 'items' });
    });

    expect(result.current.fields).toEqual([
      { value: 'initial', key: expect.any(String) },
      { value: { name: 'object' }, key: expect.any(String) },
    ]);

    act(() => result.current.update(0, { name: 'updated' }));
    expect(result.current.fields[0]).toEqual({
      value: { name: 'updated' },
      key: expect.any(String),
    });

    act(() => result.current.update(0, 'primitive'));
    expect(result.current.fields[0]).toEqual({
      value: 'primitive',
      key: expect.any(String),
    });
  });

  it('should keep function rows under value', () => {
    const row = Object.assign(() => 'result', { label: 'function row' });
    const { result } = renderHook(() => {
      const { control } = useForm({
        defaultValues: { items: [row] },
      });

      return useFieldArray({ control, name: 'items' });
    });

    expect(result.current.fields).toEqual([
      { value: expect.any(Function), key: expect.any(String) },
    ]);
    expect(result.current.fields[0].value).toHaveProperty(
      'label',
      'function row',
    );
  });
});
