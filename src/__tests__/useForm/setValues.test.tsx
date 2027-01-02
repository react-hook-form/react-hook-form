import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import { Controller } from '../../controller';
import type { Control, UseFormReturn } from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { useWatch } from '../../useWatch';

describe('setValues', () => {
  it.each([
    { initial: ['A'], next: { 0: 'A' } },
    { initial: { 0: 'A' }, next: ['A'] },
  ])(
    'should replace $initial with $next when numeric keys match',
    ({ initial, next }) => {
      const { result } = renderHook(() =>
        useForm<{ answer: string[] | Record<string, string> }>({
          defaultValues: { answer: initial },
        }),
      );

      act(() => {
        result.current.setValues({ answer: next });
      });

      expect(result.current.getValues('answer')).toStrictEqual(next);
    },
  );

  it('should update field array entries when only the nested row shape changes', () => {
    const { result } = renderHook(() => {
      const { control, setValues } = useForm<{
        items: { answer: string[] | Record<string, string> }[];
      }>({ defaultValues: { items: [{ answer: ['A'] }] } });
      const { fields } = useFieldArray({ control, name: 'items' });

      return { fields, setValues };
    });

    act(() => {
      result.current.setValues(() => ({ items: [{ answer: { 0: 'A' } }] }));
    });

    expect(result.current.fields[0].answer).toStrictEqual({ 0: 'A' });
  });

  it('validate unchanged values when shouldValidate is enabled', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { email: '' } }),
    );
    result.current.register('email', { required: 'Email is required' });
    expect(result.current.formState.errors).toEqual({});

    await act(async () => {
      result.current.setValues({ email: '' }, { shouldValidate: true });
    });

    expect(result.current.formState.errors.email?.message).toBe(
      'Email is required',
    );
  });

  it('touch unchanged values when shouldTouch is enabled', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { email: '' } }),
    );
    result.current.register('email');
    expect(result.current.formState.touchedFields).toEqual({});

    await act(async () => {
      result.current.setValues({ email: '' }, { shouldTouch: true });
    });

    expect(result.current.formState.touchedFields).toEqual({ email: true });
  });

  it('update dirty state for unchanged values when shouldDirty is enabled', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { email: '' } }),
    );
    result.current.register('email');
    expect(result.current.formState.isDirty).toBe(false);
    expect(result.current.formState.dirtyFields).toEqual({});

    await act(async () => {
      result.current.setValue('email', 'user@example.com');
    });
    expect(result.current.formState.isDirty).toBe(false);

    await act(async () => {
      result.current.setValues(
        { email: 'user@example.com' },
        { shouldDirty: true },
      );
    });

    expect(result.current.formState.isDirty).toBe(true);
    expect(result.current.formState.dirtyFields).toEqual({ email: true });
  });

  it('batch update multiple values', async () => {
    const { result } = renderHook(() =>
      useForm<{ a: string; b: string }>({
        defaultValues: { a: '1', b: '2' },
      }),
    );

    await act(async () => {
      result.current.setValues({
        a: '10',
        b: '20',
      });
    });

    expect(result.current.getValues()).toEqual({
      a: '10',
      b: '20',
    });
  });

  it('support function updater', async () => {
    const { result } = renderHook(() =>
      useForm<{ a: string; b: string }>({
        defaultValues: { a: '1', b: '2' },
      }),
    );

    await act(async () => {
      result.current.setValues((values) => ({
        a: values.a + 'x',
        b: values.b + 'y',
      }));
    });

    expect(result.current.getValues()).toEqual({
      a: '1x',
      b: '2y',
    });
  });

  it('not notify subscribers when batch values are unchanged', async () => {
    const { result } = renderHook(() =>
      useForm<{ a: string; b: string }>({
        defaultValues: { a: '1', b: '2' },
      }),
    );

    const control = result.current.control as any;
    const nextSpy = jest.spyOn(control._subjects.state, 'next');

    await act(async () => {
      result.current.setValues({
        a: '1',
        b: '2',
      });
    });

    const valueNotifications = nextSpy.mock.calls.filter(
      (call) =>
        call[0] != null &&
        typeof call[0] === 'object' &&
        'values' in (call[0] as Record<string, unknown>),
    );

    expect(valueNotifications).toHaveLength(0);
  });

  it('notify subscribers only once for batch update', async () => {
    const { result } = renderHook(() =>
      useForm<{ a: string; b: string }>({
        defaultValues: { a: '1', b: '2' },
      }),
    );

    // Register a watch(fn) subscriber so values are included in notifications.
    const watchSub = result.current.watch(() => {});

    const control = result.current.control as any;
    const nextSpy = jest.spyOn(control._subjects.state, 'next');

    await act(async () => {
      result.current.setValues({
        a: '100',
        b: '200',
      });
    });

    watchSub.unsubscribe();

    const valueNotifications = nextSpy.mock.calls.filter(
      (call) =>
        call[0] != null &&
        typeof call[0] === 'object' &&
        'values' in (call[0] as Record<string, unknown>),
    );

    expect(valueNotifications).toHaveLength(1);
  });

  it('notify the batch update as a whole-form change (no stale name/type)', async () => {
    const { result } = renderHook(() =>
      useForm<{ a: string; b: string }>({
        defaultValues: { a: '1', b: '2' },
      }),
    );

    // Drive a single-field change first so `_formState.name`/`type` are
    // polluted with a stale field label from the prior emit.
    await act(async () => {
      result.current.register('a');
      result.current.setValue('a', 'changed', { shouldValidate: true });
    });

    // Register a watch(fn) subscriber so values are included in notifications.
    const watchSub = result.current.watch(() => {});

    const control = result.current.control as any;
    const nextSpy = jest.spyOn(control._subjects.state, 'next');

    await act(async () => {
      result.current.setValues({
        a: '10',
        b: '20',
      });
    });

    watchSub.unsubscribe();

    const valueNotifications = nextSpy.mock.calls.filter(
      (call) =>
        call[0] != null &&
        typeof call[0] === 'object' &&
        'values' in (call[0] as Record<string, unknown>),
    );

    // The terminal bulk emit must announce a whole-form change. Before the
    // fix it spread the stale `_formState.name`/`type` left over from the
    // prior single-field change, causing name-gated subscribers to skip it.
    const terminal = valueNotifications.at(-1)![0] as Record<string, unknown>;
    expect(terminal.name).toBeUndefined();
    expect(terminal.type).toBeUndefined();
    expect(terminal.values).toEqual({ a: '10', b: '20' });
  });

  it('update controlled input value when setValues is called', async () => {
    const Component = () => {
      const { control, setValues } = useForm({
        defaultValues: {
          firstName: '',
        },
      });

      return (
        <>
          <Controller
            name="firstName"
            control={control}
            render={({ field }) => <input {...field} />}
          />
          <button
            type="button"
            onClick={() =>
              setValues({
                firstName: '111',
              })
            }
          >
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    expect(screen.getByRole('textbox')).toHaveValue('111');
  });

  it('update registered input value when setValues is called', async () => {
    const Component = () => {
      const { register, setValues } = useForm({
        defaultValues: {
          firstName: '',
        },
      });

      return (
        <>
          <input {...register('firstName')} />
          <button
            type="button"
            onClick={() =>
              setValues({
                firstName: '111',
              })
            }
          >
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    expect(screen.getByRole('textbox')).toHaveValue('111');
  });

  it('not leave a stale element behind when setValues shrinks a field array', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: { name: string }[] }>({
        defaultValues: {
          test: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
        },
      }),
    );

    result.current.register('test.0.name');
    result.current.register('test.1.name');
    result.current.register('test.2.name');

    await act(async () => {
      result.current.setValues({
        test: [{ name: 'x' }, { name: 'y' }],
      });
    });

    expect(result.current.getValues()).toEqual({
      test: [{ name: 'x' }, { name: 'y' }],
    });
  });

  it('handle setValues shrinking a field array down to empty', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: { name: string }[] }>({
        defaultValues: {
          test: [{ name: 'a' }, { name: 'b' }],
        },
      }),
    );

    result.current.register('test.0.name');
    result.current.register('test.1.name');

    await act(async () => {
      result.current.setValues({
        test: [],
      });
    });

    expect(result.current.getValues()).toEqual({ test: [] });
  });

  it('still propagate an explicitly set undefined value to a mounted field', async () => {
    const { result } = renderHook(() =>
      useForm<{ a: string | undefined; b: string }>({
        defaultValues: { a: '1', b: '2' },
      }),
    );

    result.current.register('a');
    result.current.register('b');

    await act(async () => {
      result.current.setValues({
        a: undefined,
        b: '2',
      });
    });

    expect(result.current.getValues()).toEqual({ a: undefined, b: '2' });
  });

  it('update deep nested registered input values when setValues is called', async () => {
    const Component = () => {
      const { register, setValues } = useForm({
        defaultValues: {
          user: {
            profile: { firstName: 'Jane', lastName: 'Doe' },
            address: { city: 'Boston' },
          },
        },
      });

      return (
        <>
          <input
            {...register('user.profile.firstName')}
            aria-label="firstName"
          />
          <input {...register('user.profile.lastName')} aria-label="lastName" />
          <input {...register('user.address.city')} aria-label="city" />
          <button
            type="button"
            onClick={() =>
              setValues({
                user: {
                  profile: { firstName: 'John', lastName: 'Smith' },
                  address: { city: 'New York' },
                },
              })
            }
          >
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    expect(screen.getByLabelText('firstName')).toHaveValue('John');
    expect(screen.getByLabelText('lastName')).toHaveValue('Smith');
    expect(screen.getByLabelText('city')).toHaveValue('New York');
  });

  it('not keep a reference to the values passed in', async () => {
    type FormValues = {
      a: { nested: string };
      b: { nested: string };
    };

    const { result } = renderHook(() =>
      useForm<FormValues>({
        defaultValues: {
          a: { nested: '1' },
          b: { nested: '2' },
        },
      }),
    );

    const nextA = { nested: '10' };
    const nextB = { nested: '20' };

    await act(async () => {
      result.current.setValues({ a: nextA, b: nextB });
    });

    const values = result.current.getValues();

    expect(values).toEqual({ a: { nested: '10' }, b: { nested: '20' } });
    expect(values.a).not.toBe(nextA);
    expect(values.b).not.toBe(nextB);
  });

  it('not mutate the values passed in when a nested field changes afterwards', async () => {
    const nextValues = { user: { name: 'John' } };

    const Component = () => {
      const { register, setValues } = useForm({
        defaultValues: { user: { name: '' } },
      });

      return (
        <>
          <input {...register('user.name')} aria-label="name" />
          <button type="button" onClick={() => setValues(nextValues)}>
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: 'Jane' },
    });

    expect(screen.getByLabelText('name')).toHaveValue('Jane');
    expect(nextValues).toEqual({ user: { name: 'John' } });
  });

  it('accept frozen values for a nested registered field', async () => {
    const Component = () => {
      const { register, setValues } = useForm({
        defaultValues: { user: { name: '' } },
      });

      return (
        <>
          <input {...register('user.name')} aria-label="name" />
          <button
            type="button"
            onClick={() =>
              setValues(
                Object.freeze({ user: Object.freeze({ name: 'John' }) }),
              )
            }
          >
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    expect(screen.getByLabelText('name')).toHaveValue('John');
  });

  it('emit exactly one state notification for a setValues batch', async () => {
    const { result } = renderHook(() =>
      useForm<{ a: { nested: string }; b: string }>({
        defaultValues: { a: { nested: '1' }, b: 'x' },
      }),
    );

    const refA = document.createElement('div');
    act(() => {
      result.current.register('a').ref(refA);
      result.current.register('b');
    });

    const deliveredValues: object[] = [];
    const unsubscribe = result.current.subscribe({
      formState: { values: true },
      callback: (data) => deliveredValues.push(data.values),
    });

    await act(async () => {
      result.current.setValues({ a: { nested: '10' }, b: 'y' });
    });
    unsubscribe();

    // All per-field emissions are suppressed; only the single final broadcast fires.
    expect(deliveredValues.length).toBe(1);
    expect(deliveredValues[0]).toEqual({ a: { nested: '10' }, b: 'y' });
  });

  it('propagate shouldValidate option to trigger validation and update isValid', async () => {
    const { result } = renderHook(() =>
      useForm<{ firstName: string }>({
        defaultValues: { firstName: '' },
        mode: 'onChange',
      }),
    );

    // Register the field with required validation
    act(() => {
      result.current.register('firstName', { required: true });
    });

    // Initially form should be invalid (empty required field)
    expect(result.current.formState.isValid).toBe(false);

    // Set value with shouldValidate to trigger validation
    await act(async () => {
      result.current.setValues({ firstName: 'John' }, { shouldValidate: true });
    });

    // Form should now be valid
    expect(result.current.formState.isValid).toBe(true);
    expect(result.current.getValues().firstName).toBe('John');
  });

  it('should reuse the transformed value when updating field state and validating', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { name: 'Alice' } }),
    );
    const setValueAs = jest.fn((value: string) => value.trim());
    const validate = jest.fn(() => true);
    result.current.register('name', { setValueAs, validate });

    await act(async () => {
      result.current.setValues(
        { name: ' Alice ' },
        { shouldDirty: true, shouldTouch: true, shouldValidate: true },
      );
    });

    expect(setValueAs).toHaveBeenCalledTimes(1);
    expect(result.current.getValues('name')).toBe('Alice');
    expect(validate).toHaveBeenCalledWith('Alice', { name: 'Alice' });
    expect(result.current.getFieldState('name')).toMatchObject({
      isDirty: false,
      isTouched: true,
    });
  });

  it('propagate shouldDirty and shouldTouch options', async () => {
    const { result } = renderHook(() =>
      useForm<{ firstName: string; lastName: string }>({
        defaultValues: { firstName: '', lastName: '' },
      }),
    );

    // Register fields
    act(() => {
      result.current.register('firstName');
      result.current.register('lastName');
    });

    // Set values with shouldDirty and shouldTouch
    await act(async () => {
      result.current.setValues(
        { firstName: 'John', lastName: 'Doe' },
        { shouldDirty: true, shouldTouch: true },
      );
    });

    // Check that fields are marked as dirty and touched
    expect(result.current.formState.dirtyFields).toEqual({
      firstName: true,
      lastName: true,
    });
    expect(result.current.formState.touchedFields).toEqual({
      firstName: true,
      lastName: true,
    });
  });

  it('clear errors and update isValid when revalidating with setValues', async () => {
    const { result } = renderHook(() =>
      useForm<{ email: string }>({
        defaultValues: { email: '' },
        mode: 'onChange',
      }),
    );

    // Register the field with required and email validation
    act(() => {
      result.current.register('email', {
        required: 'Email is required',
        pattern: {
          value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
          message: 'Invalid email address',
        },
      });
    });

    // Initially form should be invalid
    expect(result.current.formState.isValid).toBe(false);
    expect(result.current.formState.errors.email).toBeUndefined();

    // Trigger validation by touching the field (should show error)
    await act(async () => {
      result.current.trigger('email');
    });

    // Should have error after validation
    expect(result.current.formState.errors.email).toBeDefined();
    expect(result.current.formState.isValid).toBe(false);

    // Set invalid value with validation - should still be invalid
    await act(async () => {
      result.current.setValues({ email: 'invalid' }, { shouldValidate: true });
    });

    expect(result.current.formState.isValid).toBe(false);
    expect(result.current.formState.errors.email).toBeDefined();

    // Set valid value with validation - should become valid and clear error
    await act(async () => {
      result.current.setValues(
        { email: 'test@example.com' },
        { shouldValidate: true },
      );
    });

    expect(result.current.formState.isValid).toBe(true);
    expect(result.current.formState.errors.email).toBeUndefined();
    expect(result.current.getValues().email).toBe('test@example.com');
  });

  it('validate multiple fields and update isValid correctly', async () => {
    const { result } = renderHook(() =>
      useForm<{ username: string; email: string; age: number }>({
        defaultValues: { username: '', email: '', age: 0 },
        mode: 'onChange',
      }),
    );

    // Register fields with validation
    act(() => {
      result.current.register('username', {
        required: 'Username is required',
        minLength: {
          value: 3,
          message: 'Username must be at least 3 characters',
        },
      });
      result.current.register('email', {
        required: 'Email is required',
        pattern: {
          value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
          message: 'Invalid email',
        },
      });
      result.current.register('age', {
        required: 'Age is required',
        min: { value: 18, message: 'Must be at least 18' },
      });
    });

    // Initially all fields are invalid
    expect(result.current.formState.isValid).toBe(false);

    // Set all values with validation at once
    await act(async () => {
      result.current.setValues(
        {
          username: 'john',
          email: 'john@example.com',
          age: 25,
        },
        { shouldValidate: true },
      );
    });

    // All fields should be valid now
    expect(result.current.formState.isValid).toBe(true);
    expect(result.current.formState.errors).toEqual({});
    expect(result.current.getValues()).toEqual({
      username: 'john',
      email: 'john@example.com',
      age: 25,
    });

    // Now set one invalid value - should become invalid
    await act(async () => {
      result.current.setValues({ username: 'ab' }, { shouldValidate: true });
    });

    expect(result.current.formState.isValid).toBe(false);
    expect(result.current.formState.errors.username).toBeDefined();
  });

  it('update a multiple select registered under an array value', async () => {
    const Component = () => {
      const { register, setValues } = useForm<{ tags: string[] }>({
        defaultValues: { tags: ['a'] },
      });

      return (
        <>
          <select multiple {...register('tags')} aria-label="tags">
            <option value="a">a</option>
            <option value="b">b</option>
            <option value="c">c</option>
          </select>
          <button type="button" onClick={() => setValues({ tags: ['b', 'c'] })}>
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    const select = screen.getByLabelText('tags') as HTMLSelectElement;

    expect(
      Array.from(select.selectedOptions, (option) => option.value),
    ).toEqual(['b', 'c']);
  });

  it('update a checkbox group registered under an array value', async () => {
    const Component = () => {
      const { register, setValues } = useForm<{ choices: string[] }>({
        defaultValues: { choices: ['a'] },
      });

      return (
        <>
          <input
            type="checkbox"
            value="a"
            {...register('choices')}
            aria-label="a"
          />
          <input
            type="checkbox"
            value="b"
            {...register('choices')}
            aria-label="b"
          />
          <button type="button" onClick={() => setValues({ choices: ['b'] })}>
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    expect(screen.getByLabelText('a')).not.toBeChecked();
    expect(screen.getByLabelText('b')).toBeChecked();
  });

  it('clear a multiple select when an empty array is provided', async () => {
    const Component = () => {
      const { register, setValues } = useForm<{ tags: string[] }>({
        defaultValues: { tags: ['a'] },
      });

      return (
        <>
          <select multiple {...register('tags')} aria-label="tags">
            <option value="a">a</option>
            <option value="b">b</option>
          </select>
          <button type="button" onClick={() => setValues({ tags: [] })}>
            set
          </button>
        </>
      );
    };

    render(<Component />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'set' }));
    });

    const select = screen.getByLabelText('tags') as HTMLSelectElement;

    expect(select.selectedOptions).toHaveLength(0);
  });

  it('not validate when shouldValidate is not provided', async () => {
    const { result } = renderHook(() =>
      useForm<{ firstName: string }>({
        defaultValues: { firstName: '' },
        mode: 'onChange',
      }),
    );

    // Register the field with required validation
    act(() => {
      result.current.register('firstName', { required: true });
    });

    // Initially form should be invalid
    expect(result.current.formState.isValid).toBe(false);

    // Set value without shouldValidate - should not trigger validation
    await act(async () => {
      result.current.setValues({ firstName: 'John' });
    });

    // Value is set but validation is not triggered
    expect(result.current.getValues().firstName).toBe('John');
    // isValid might still be false because validation wasn't re-run
    expect(result.current.formState.isValid).toBe(false);
  });

  it('render the rows of a field array grown by setValues', async () => {
    const App = () => {
      const { register, control, setValues } = useForm<{
        items: { name: string }[];
      }>({
        defaultValues: { items: [{ name: 'a' }] },
      });
      const { fields } = useFieldArray({ control, name: 'items' });

      return (
        <form>
          {fields.map((field, index) => (
            <input key={field.id} {...register(`items.${index}.name`)} />
          ))}
          <button
            type="button"
            onClick={() => setValues({ items: [{ name: 'x' }, { name: 'y' }] })}
          >
            load
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findAllByRole('textbox')).toHaveLength(2);
    expect(screen.getAllByRole('textbox')[1]).toHaveValue('y');
  });

  it('keep the field array ids when setValues leaves the array unchanged (#14102)', () => {
    const { result } = renderHook(() => {
      const { setValues, control } = useForm({
        defaultValues: { note: '', items: [{ name: 'a' }, { name: 'b' }] },
      });
      const { fields } = useFieldArray({ control, name: 'items' });

      return { setValues, fields };
    });
    const ids = result.current.fields.map((field) => field.id);

    act(() => {
      result.current.setValues((values) => ({ ...values, note: 'x' }));
    });

    expect(result.current.fields.map((field) => field.id)).toEqual(ids);
  });

  it('validate the rules of an unchanged field array with shouldValidate', async () => {
    const { result } = renderHook(() => {
      const methods = useForm({
        defaultValues: { note: '', items: [{ name: 'a' }, { name: 'b' }] },
      });
      const { fields } = useFieldArray({
        control: methods.control,
        name: 'items',
        rules: { minLength: { value: 3, message: 'at least 3 items' } },
      });

      return { methods, fields, errors: methods.formState.errors };
    });

    const ids = result.current.fields.map((field) => field.id);

    await act(async () => {
      result.current.methods.setValues((values) => ({ ...values, note: 'x' }), {
        shouldValidate: true,
      });
    });

    expect(result.current.fields.map((field) => field.id)).toEqual(ids);
    expect(result.current.errors.items?.root?.message).toBe('at least 3 items');
  });

  it('remove the rows of a field array shrunk by setValues', async () => {
    const onSubmit = jest.fn();
    const App = () => {
      const { register, control, setValues, handleSubmit } = useForm<{
        items: { name: string }[];
      }>({
        defaultValues: { items: [{ name: 'a' }, { name: 'b' }] },
      });
      const { fields } = useFieldArray({ control, name: 'items' });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          {fields.map((field, index) => (
            <input key={field.id} {...register(`items.${index}.name`)} />
          ))}
          <button
            type="button"
            onClick={() => setValues({ items: [{ name: 'x' }] })}
          >
            load
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'load' }));

    expect(screen.getAllByRole('textbox')).toHaveLength(1);

    fireEvent.input(screen.getByRole('textbox'), {
      target: { value: 'typed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        { items: [{ name: 'typed' }] },
        expect.anything(),
      ),
    );
  });

  it('validate a field array with rules once when setValues resizes it', async () => {
    const validate = jest.fn(() => true);
    const App = () => {
      const { register, control, setValues } = useForm<{
        items: { name: string }[];
      }>({
        defaultValues: { items: [{ name: 'a' }] },
      });
      const { fields } = useFieldArray({
        control,
        name: 'items',
        rules: { validate },
      });

      return (
        <form>
          {fields.map((field, index) => (
            <input key={field.id} {...register(`items.${index}.name`)} />
          ))}
          <button
            type="button"
            onClick={() =>
              setValues(
                { items: [{ name: 'x' }, { name: 'y' }] },
                { shouldValidate: true },
              )
            }
          >
            load
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findAllByRole('textbox')).toHaveLength(2);
    await waitFor(() => expect(validate).toHaveBeenCalledTimes(1));
  });

  it('mark the form dirty when shouldDirty fills an empty field array', async () => {
    const { result } = renderHook(() => {
      const methods = useForm<{ items: { name: string }[] }>({
        defaultValues: { items: [] },
      });
      useFieldArray({ control: methods.control, name: 'items' });
      methods.formState.isDirty;
      methods.formState.dirtyFields;
      return methods;
    });

    await act(async () => {
      result.current.setValues(
        { items: [{ name: 'x' }] },
        { shouldDirty: true },
      );
    });

    expect(result.current.formState.dirtyFields).toEqual({
      items: [{ name: true }],
    });
    expect(result.current.formState.isDirty).toBe(true);
  });

  it.each([false, true])(
    'track unregistered values when shouldDirty is set (mounted sibling: %s)',
    async (mountedSibling) => {
      const { result } = renderHook(() => {
        const methods = useForm({
          defaultValues: { firstStep: 'before', nextStep: 'before' },
        });
        if (mountedSibling) methods.register('firstStep');
        methods.formState.isDirty;
        methods.formState.dirtyFields;
        return methods;
      });

      await act(async () => {
        result.current.setValues(
          { firstStep: 'before', nextStep: 'after' },
          { shouldDirty: true },
        );
      });

      expect(result.current.getValues('nextStep')).toBe('after');
      expect(result.current.formState.isDirty).toBe(true);
      expect(result.current.formState.dirtyFields).toEqual({ nextStep: true });

      await act(async () => {
        result.current.setValues(
          { firstStep: 'before', nextStep: 'before' },
          { shouldDirty: true },
        );
      });

      expect(result.current.formState.isDirty).toBe(false);
      expect(result.current.formState.dirtyFields).toEqual({});
    },
  );

  it.each([undefined, false])(
    'keep dirty state unchanged with shouldDirty=%s for unregistered values',
    async (shouldDirty) => {
      const { result } = renderHook(() => {
        const methods = useForm({ defaultValues: { draft: 'before' } });
        methods.formState.isDirty;
        methods.formState.dirtyFields;
        return methods;
      });

      await act(async () => {
        result.current.setValues({ draft: 'after' }, { shouldDirty });
      });

      expect(result.current.getValues('draft')).toBe('after');
      expect(result.current.formState.isDirty).toBe(false);
      expect(result.current.formState.dirtyFields).toEqual({});
    },
  );
  it.each(['isDirty', 'dirtyFields'] as const)(
    'updates an unregistered value with only %s subscribed',
    async (subscription) => {
      const { result } = renderHook(() => {
        const methods = useForm({
          defaultValues: { draft: 'before', other: '' },
        });
        methods.formState[subscription];
        return methods;
      });
      await act(async () => {
        result.current.setValues({ draft: 'after' }, { shouldDirty: true });
      });
      expect(result.current.formState[subscription]).toEqual(
        subscription === 'isDirty' ? true : { draft: true },
      );
      await act(async () => {
        result.current.setValues({ draft: 'before' }, { shouldDirty: true });
      });
      expect(result.current.formState[subscription]).toEqual(
        subscription === 'isDirty' ? false : {},
      );
    },
  );

  it('updates only the supplied subtree and preserves unrelated dirty fields', async () => {
    const { result } = renderHook(() => {
      const methods = useForm({
        defaultValues: { profile: { city: 'before', name: 'same' }, other: '' },
      });
      methods.formState.isDirty;
      methods.formState.dirtyFields;
      return methods;
    });
    await act(async () => {
      result.current.setValues({ other: 'dirty' }, { shouldDirty: true });
      result.current.setValues(
        { profile: { city: 'after', name: 'same' } },
        { shouldDirty: true },
      );
    });
    expect(result.current.formState.dirtyFields).toEqual({
      profile: { city: true },
      other: true,
    });
    await act(async () => {
      result.current.setValues(
        { profile: { city: 'before', name: 'same' } },
        { shouldDirty: true },
      );
    });
    expect(result.current.formState.dirtyFields).toEqual({ other: true });
    expect(result.current.formState.isDirty).toBe(true);
    await act(async () => {
      result.current.setValues({ other: '' }, { shouldDirty: true });
    });
    expect(result.current.formState.dirtyFields).toEqual({});
    expect(result.current.formState.isDirty).toBe(false);
  });

  it('tracks nested unregistered arrays and clears removed values', async () => {
    const { result } = renderHook(() => {
      const methods = useForm({
        defaultValues: {
          items: [{ value: 'before' }],
          optional: 'before' as string | undefined,
        },
      });
      methods.formState.isDirty;
      methods.formState.dirtyFields;
      return methods;
    });
    await act(async () => {
      result.current.setValues(
        { items: [{ value: 'after' }], optional: undefined },
        { shouldDirty: true },
      );
    });
    expect(result.current.formState.dirtyFields).toEqual({
      items: [{ value: true }],
      optional: true,
    });
    await act(async () => {
      result.current.setValues(
        { items: [{ value: 'before' }], optional: 'before' },
        { shouldDirty: true },
      );
    });
    expect(result.current.formState.dirtyFields).toEqual({});
    expect(result.current.formState.isDirty).toBe(false);
  });

  it('notify dirty-state subscribers once for a batch of unregistered values', () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { first: '', second: '' } }),
    );
    const callback = jest.fn();
    const unsubscribe = result.current.subscribe({
      formState: { values: true, isDirty: true, dirtyFields: true },
      callback,
    });

    act(() => {
      result.current.setValues(
        { first: 'one', second: 'two' },
        { shouldDirty: true },
      );
    });

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toMatchObject({
      isDirty: true,
      dirtyFields: { first: true, second: true },
      values: { first: 'one', second: 'two' },
    });
    unsubscribe();
  });

  it('keep a computed watch up to date when a nested field changes afterwards', () => {
    type FormValues = { user: { name: string } };

    let methods: UseFormReturn<FormValues>;

    const Name = ({ control }: { control: Control<FormValues> }) => {
      const user = useWatch({
        control,
        compute: (values: FormValues) => values.user,
      });

      return <p>{user.name}</p>;
    };

    const Component = () => {
      methods = useForm<FormValues>({
        defaultValues: { user: { name: 'a' } },
      });

      return (
        <>
          <input {...methods.register('user.name')} />
          <Name control={methods.control} />
        </>
      );
    };

    render(<Component />);

    act(() => {
      methods.setValues({ user: { name: 'b' } });
    });

    fireEvent.input(screen.getByRole('textbox'), { target: { value: 'c' } });

    expect(screen.getByText('c')).toBeVisible();
  });
});
