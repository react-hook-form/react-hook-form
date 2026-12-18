import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';

import { useController } from '../useController';
import { useFieldArray } from '../useFieldArray';
import { useForm } from '../useForm';
import { useWatch } from '../useWatch';
import deepEqual, { deepEqualIgnoreUndefined } from '../utils/deepEqual';
import get from '../utils/get';

type FormValues = { a?: string; b?: string };

describe('explicit undefined values', () => {
  it('should fall back to the default when the value is missing or undefined', () => {
    expect(get({}, 'a', 'x')).toBe('x');
    expect(get({ a: undefined }, 'a', 'x')).toBe('x');
    expect(get({ a: { b: undefined } }, 'a.b', 'x')).toBe('x');
    expect(get({ a: {} }, 'a.b', 'x')).toBe('x');
    expect(get({ a: [undefined] }, 'a.0', 'x')).toBe('x');
    expect(get({ a: [, 'y'] }, 'a.0', 'x')).toBe('x');
  });

  it('should keep undefined in defaultValues', () => {
    const { result } = renderHook(() =>
      useForm<{ a?: string; b: { c?: string } }>({
        defaultValues: { a: undefined, b: { c: undefined } },
      }),
    );

    const values = result.current.getValues();

    expect('a' in values).toBe(true);
    expect(values).toEqual({ a: undefined, b: { c: undefined } });
  });

  it('should render undefined in useController after setValue', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Input = () => {
      const { field } = useController({ control: methods.control, name: 'a' });
      return <p>value: {String(field.value)}</p>;
    };

    const Form = () => {
      methods = useForm<FormValues>({ defaultValues: { a: 'init' } });
      return <Input />;
    };

    render(<Form />);

    act(() => methods.setValue('a', undefined));

    expect(methods.getValues('a')).toBeUndefined();
    expect(screen.getByText('value: undefined')).toBeVisible();
  });

  it('should return the useWatch defaultValue for an undefined value', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Form = () => {
      methods = useForm<FormValues>();
      const value = useWatch({
        control: methods.control,
        name: 'b',
        defaultValue: 'fallback',
      });
      return <p>value: {String(value)}</p>;
    };

    render(<Form />);

    act(() => methods.setValue('b', undefined));

    expect(screen.getByText('value: fallback')).toBeVisible();
  });

  it('should return the watch defaultValue for an undefined value', () => {
    const { result } = renderHook(() => useForm<FormValues>());

    act(() => result.current.setValue('a', undefined));

    expect(result.current.watch('a', 'fallback')).toBe('fallback');
  });

  it('should mark the field dirty when set to undefined', () => {
    const { result } = renderHook(() => {
      const methods = useForm<FormValues>({ defaultValues: { a: 'init' } });
      methods.formState.isDirty;
      methods.formState.dirtyFields;
      return methods;
    });

    act(() => result.current.setValue('a', undefined, { shouldDirty: true }));

    expect(result.current.formState.isDirty).toBe(true);
    expect(result.current.formState.dirtyFields).toEqual({ a: true });
  });

  it('should keep undefined after reset', () => {
    const { result } = renderHook(() =>
      useForm<FormValues>({ defaultValues: { a: 'init' } }),
    );

    act(() => result.current.reset({ a: undefined }));

    expect(result.current.getValues()).toEqual({ a: undefined });
    expect('a' in result.current.getValues()).toBe(true);
  });

  it('should treat a missing key and an undefined value as equal only when ignoring undefined', () => {
    expect(deepEqual({ a: undefined }, {})).toBe(false);
    expect(deepEqualIgnoreUndefined({ a: undefined }, {})).toBe(true);
    expect(deepEqualIgnoreUndefined({ a: { b: undefined } }, { a: {} })).toBe(
      true,
    );
    expect(deepEqualIgnoreUndefined({}, { a: undefined })).toBe(true);
    expect(deepEqualIgnoreUndefined({ a: undefined }, { a: null })).toBe(false);
    expect(
      deepEqualIgnoreUndefined({ a: undefined, b: 1 }, { b: 1, c: 2 }),
    ).toBe(false);
    expect(
      deepEqualIgnoreUndefined({ a: undefined, b: 1 }, { b: 1, c: undefined }),
    ).toBe(true);
    expect(deepEqualIgnoreUndefined({ b: 1 }, { b: 1, c: 2 })).toBe(false);
    expect(deepEqualIgnoreUndefined([undefined], [])).toBe(false);
  });

  it('should compare the same in both argument orders when ignoring undefined', () => {
    const values: unknown[] = [
      {},
      [],
      { a: undefined },
      { 0: undefined },
      [undefined],
      { a: undefined, b: 1 },
      { b: 1 },
      { b: 1, c: 2 },
      { b: 1, c: undefined },
      { 0: 'x' },
      ['x'],
      { a: { b: undefined } },
      { a: {} },
      { a: [] },
      null,
    ];

    for (const left of values) {
      for (const right of values) {
        expect(deepEqualIgnoreUndefined(left, right)).toBe(
          deepEqualIgnoreUndefined(right, left),
        );
      }
    }

    expect(deepEqualIgnoreUndefined({ a: undefined }, [])).toBe(false);
    expect(deepEqualIgnoreUndefined({ a: { b: undefined } }, { a: [] })).toBe(
      false,
    );
  });

  it('should not mark the form dirty when a missing field is set to undefined', () => {
    const { result } = renderHook(() => {
      const methods = useForm<FormValues>();
      methods.formState.isDirty;
      methods.formState.dirtyFields;
      return methods;
    });

    act(() => result.current.setValue('a', undefined, { shouldDirty: true }));

    expect(result.current.formState.isDirty).toBe(false);
    expect(result.current.formState.dirtyFields).toEqual({});
  });

  it.each([
    ['missing', {}],
    ['undefined', { a: undefined }],
  ])(
    'should update dirty state when a %s default toggles between values',
    (_, defaultValues: FormValues) => {
      const { result } = renderHook(() => {
        const methods = useForm<FormValues>({ defaultValues });
        methods.formState.isDirty;
        methods.formState.dirtyFields;
        return methods;
      });
      const steps: [string | null | undefined, boolean][] = [
        [undefined, false],
        [null, true],
        ['x', true],
        [undefined, false],
        ['x', true],
        [null, true],
        [undefined, false],
      ];

      for (const [value, isDirty] of steps) {
        act(() =>
          result.current.setValue('a', value as string, { shouldDirty: true }),
        );

        expect(result.current.formState.isDirty).toBe(isDirty);
        expect(result.current.formState.dirtyFields).toEqual(
          isDirty ? { a: true } : {},
        );
      }
    },
  );

  it('should read the input for an undefined default', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Form = () => {
      methods = useForm<FormValues>({ defaultValues: { a: undefined } });
      return <input {...methods.register('a')} />;
    };

    render(<Form />);

    expect(methods.getValues('a')).toBe('');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'x' } });

    expect(methods.getValues('a')).toBe('x');
  });

  it('should read the selected option and HTML defaultValue for undefined defaults', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Form = () => {
      methods = useForm<FormValues>({
        defaultValues: { a: undefined, b: undefined },
      });
      return (
        <>
          <select {...methods.register('a')}>
            <option value="red">red</option>
          </select>
          <input defaultValue="html" {...methods.register('b')} />
        </>
      );
    };

    render(<Form />);

    expect(methods.getValues()).toEqual({ a: 'red', b: 'html' });
  });

  it('should read the input value when the field has no default', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Form = () => {
      methods = useForm<FormValues>();
      return <input {...methods.register('a')} />;
    };

    render(<Form />);

    expect(methods.getValues('a')).toBe('');
  });

  it('should keep the default when resetField gets an undefined defaultValue', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Form = () => {
      methods = useForm<FormValues>({ defaultValues: { a: 'init' } });
      return <input {...methods.register('a')} />;
    };

    render(<Form />);

    act(() => methods.resetField('a', { defaultValue: undefined }));

    expect(methods.getValues('a')).toBe('init');
    expect(methods.formState.defaultValues).toEqual({ a: 'init' });
    expect(screen.getByRole('textbox')).toHaveValue('init');
  });

  it('should keep a dirty undefined value with keepDirtyValues', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Form = () => {
      methods = useForm<FormValues>({ defaultValues: { a: 'init' } });
      methods.formState.dirtyFields;
      return <input {...methods.register('a')} />;
    };

    render(<Form />);

    act(() => methods.setValue('a', undefined, { shouldDirty: true }));
    act(() => methods.reset({ a: 'next' }, { keepDirtyValues: true }));

    expect(methods.getValues('a')).toBeUndefined();
  });

  it('should show the useController defaultValue after setValue to undefined', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Input = () => {
      const { field } = useController({
        control: methods.control,
        name: 'a',
        defaultValue: 'prop',
      });
      return <p>value: {String(field.value)}</p>;
    };

    const Form = () => {
      methods = useForm<FormValues>({ defaultValues: { a: undefined } });
      return <Input />;
    };

    render(<Form />);

    act(() => methods.setValue('a', undefined));

    expect(methods.getValues('a')).toBeUndefined();
    expect(screen.getByText('value: prop')).toBeVisible();
  });

  it('should show undefined after setValue when the form had a value before the useController defaultValue', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Input = () => {
      const { field } = useController({
        control: methods.control,
        name: 'a',
        defaultValue: 'prop',
      });
      return <p>value: {String(field.value)}</p>;
    };

    const Form = () => {
      methods = useForm<FormValues>({ defaultValues: { a: 'init' } });
      return <Input />;
    };

    render(<Form />);

    act(() => methods.setValue('a', undefined));

    expect(methods.getValues('a')).toBeUndefined();
    expect(screen.getByText('value: undefined')).toBeVisible();
  });

  it('should show the default after setValue to undefined with shouldUnregister', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Input = () => {
      const { field } = useController({ control: methods.control, name: 'a' });
      return <p>value: {String(field.value)}</p>;
    };

    const Form = () => {
      methods = useForm<FormValues>({
        shouldUnregister: true,
        defaultValues: { a: 'init' },
      });
      return <Input />;
    };

    render(<Form />);

    act(() => methods.setValue('a', undefined));

    expect(methods.getValues('a')).toBeUndefined();
    expect(screen.getByText('value: init')).toBeVisible();
  });

  it('should fill undefined from the default when a useController mounts', () => {
    const { result: form } = renderHook(() =>
      useForm<FormValues>({ defaultValues: { a: 'init' } }),
    );

    act(() => form.current.setValue('a', undefined));

    const { result } = renderHook(() =>
      useController({ control: form.current.control, name: 'a' }),
    );

    expect(result.current.field.value).toBe('init');
    expect(form.current.getValues('a')).toBe('init');
  });

  it('should fill an undefined value with the useController defaultValue', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Input = () => {
      const { field } = useController({
        control: methods.control,
        name: 'a',
        defaultValue: 'prop',
        shouldUnregister: true,
      });
      return <p>value: {String(field.value)}</p>;
    };

    const Form = () => {
      methods = useForm<FormValues>({ defaultValues: { a: undefined } });
      return <Input />;
    };

    render(<Form />);

    expect(methods.getValues('a')).toBe('prop');
    expect(screen.getByText('value: prop')).toBeVisible();
  });

  it('should add a missing key with setValues', () => {
    const { result } = renderHook(() => useForm<FormValues>());

    act(() => result.current.setValues({ a: undefined }));

    expect('a' in result.current.getValues()).toBe(true);
    expect(result.current.watch('a', 'fallback')).toBe('fallback');
  });

  it('should add a missing nested key with setValues', () => {
    const { result } = renderHook(() =>
      useForm<{ b: { c?: string } }>({ defaultValues: { b: {} } }),
    );

    act(() => result.current.setValues({ b: { c: undefined } }));

    expect('c' in result.current.getValues().b).toBe(true);
  });

  it('should read the input when undefined is set before it registers', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Form = ({ show }: { show: boolean }) => {
      methods = useForm<FormValues>();
      return show ? <input {...methods.register('a')} /> : null;
    };

    const { rerender } = render(<Form show={false} />);

    act(() => methods.setValue('a', undefined));

    rerender(<Form show />);

    expect(methods.getValues('a')).toBe('');
  });

  it('should read the input when undefined is set between register and ref attach', () => {
    const { result } = renderHook(() => useForm<FormValues>());

    const { ref } = result.current.register('a');

    act(() => result.current.setValue('a', undefined));

    const input = document.createElement('input');
    input.value = 'dom';
    document.body.appendChild(input);
    act(() => ref(input));

    expect(result.current.getValues('a')).toBe('dom');
  });

  it('should read the input for an undefined register value option', () => {
    const { result } = renderHook(() => useForm<FormValues>());

    const { ref } = result.current.register('a', { value: undefined });

    const input = document.createElement('input');
    input.value = 'dom';
    document.body.appendChild(input);
    act(() => ref(input));

    expect(result.current.getValues('a')).toBe('dom');
  });

  it('should read the input for an undefined register value after unregister', () => {
    const { result } = renderHook(() => useForm<FormValues>());

    result.current.register('a');
    act(() => result.current.unregister('a'));

    const { ref } = result.current.register('a', { value: undefined });

    const input = document.createElement('input');
    input.value = 'dom';
    document.body.appendChild(input);
    act(() => ref(input));

    expect(result.current.getValues('a')).toBe('dom');
  });

  it('should add a missing nested key with setValue', () => {
    const { result } = renderHook(() =>
      useForm<{ b: { c?: string } }>({ defaultValues: { b: {} } }),
    );

    act(() => result.current.setValue('b', { c: undefined }));

    expect('c' in result.current.getValues().b).toBe(true);
  });

  it('should read the input when a parent sets a child to undefined before ref attach', () => {
    const { result } = renderHook(() => useForm<{ b: { c?: string } }>());

    const { ref } = result.current.register('b.c');

    act(() => result.current.setValue('b', { c: undefined }));

    const input = document.createElement('input');
    input.value = 'dom';
    document.body.appendChild(input);
    act(() => ref(input));

    expect(result.current.getValues('b.c')).toBe('dom');
  });

  it('should not pass rules.value to register from useController', () => {
    let methods: ReturnType<typeof useForm<FormValues>>;

    const Input = () => {
      const { field } = useController({
        control: methods.control,
        name: 'a',
        rules: { value: 'rule' },
      });
      return <p>value: {String(field.value)}</p>;
    };

    const Form = () => {
      methods = useForm<FormValues>();
      return <Input />;
    };

    render(<Form />);

    expect(methods.getValues('a')).toBeUndefined();
  });

  it('should read the input when a field array action writes undefined before ref attach', () => {
    type ArrayValues = { test: { name?: string }[] };

    const { result } = renderHook(() => {
      const methods = useForm<ArrayValues>({
        defaultValues: { test: [{}] },
      });
      const fieldArray = useFieldArray({
        control: methods.control,
        name: 'test',
      });
      return { methods, fieldArray };
    });

    const { ref } = result.current.methods.register('test.0.name');

    act(() => result.current.fieldArray.update(0, { name: undefined }));

    const input = document.createElement('input');
    input.value = 'dom';
    document.body.appendChild(input);
    act(() => ref(input));

    expect(result.current.methods.getValues('test.0.name')).toBe('dom');
  });
});
