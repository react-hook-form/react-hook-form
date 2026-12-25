import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { createFormControl } from '../logic/createFormControl';
import type { FormState, UseFormReturn } from '../types';
import { useForm } from '../useForm';
import { useFormState } from '../useFormState';

type FormValues = { first: string; last: string };

const defaultValues: FormValues = { first: '', last: '' };

describe('useFormState with compute', () => {
  let form: UseFormReturn<FormValues>;
  let outputs: unknown[];

  const setup = (
    compute: (state: FormState<FormValues>) => unknown,
    props: { name?: keyof FormValues; disabled?: boolean } = {},
  ) => {
    outputs = [];

    const Output = ({
      compute,
    }: {
      compute: (state: FormState<FormValues>) => unknown;
    }) => {
      outputs.push(useFormState({ control: form.control, compute, ...props }));
      return null;
    };
    const MemoOutput = React.memo(Output);

    const App = ({ compute }: React.ComponentProps<typeof Output>) => {
      form = useForm<FormValues>({ defaultValues, mode: 'onChange' });

      return (
        <>
          <input
            data-testid="first"
            {...form.register('first', { required: 'first', minLength: 3 })}
          />
          <input data-testid="last" {...form.register('last')} />
          <MemoOutput compute={compute} />
        </>
      );
    };

    const { rerender } = render(<App compute={compute} />);

    return (compute: (state: FormState<FormValues>) => unknown) =>
      rerender(<App compute={compute} />);
  };

  const change = (name: keyof FormValues, value: string) =>
    act(async () => {
      fireEvent.change(screen.getByTestId(name), { target: { value } });
    });

  it('should only render when the computed value changes', async () => {
    setup((state) => Object.keys(state.dirtyFields).length > 1);
    expect(outputs).toEqual([false]);

    await change('first', 'a');
    expect(outputs).toEqual([false]);

    await change('last', 'b');
    expect(outputs).toEqual([false, true]);

    await change('last', 'bc');
    expect(outputs).toEqual([false, true]);
  });

  it('should return the errors as they change', async () => {
    setup((state) => state.errors);

    await change('first', 'a');
    await change('first', '');
    await change('first', 'abc');

    expect(
      outputs.map(
        (errors) => (errors as FormState<FormValues>['errors']).first?.type,
      ),
    ).toEqual([undefined, 'minLength', 'required', undefined]);
  });

  it('should keep the same reference while the computed value is equal', async () => {
    const rerender = setup((state) => ({ dirty: state.isDirty }));

    rerender((state) => ({ dirty: state.isDirty }));

    expect(outputs).toHaveLength(2);
    expect(outputs[1]).toBe(outputs[0]);
  });

  it('should read the latest form state when compute changes', async () => {
    const rerender = setup((state) => state.isDirty && 'dirty');

    await change('first', 'a');
    await change('last', 'b');
    rerender((state) => Object.keys(state.dirtyFields));

    expect(outputs[outputs.length - 1]).toEqual(['first', 'last']);
  });

  it('should compute isValid', async () => {
    setup((state) => state.isValid);
    await act(async () => {});
    expect(outputs[outputs.length - 1]).toBe(false);

    await change('first', 'abc');
    expect(outputs[outputs.length - 1]).toBe(true);
  });

  it('should not update when disabled', async () => {
    setup((state) => state.isDirty, { disabled: true });
    await change('first', 'a');
    expect(outputs).toEqual([false]);
  });

  it('should compute the form state of a selection', async () => {
    const outputs: unknown[] = [];
    const form = createFormControl<{ user: FormValues; other: string }>({
      defaultValues: { user: defaultValues, other: '' },
    });
    const { control } = form.select('user');

    const App = () => {
      outputs.push(
        useFormState({
          control,
          compute: (state) => Object.keys(state.dirtyFields),
        }),
      );
      return null;
    };

    render(<App />);
    await act(async () => form.setValue('other', 'a', { shouldDirty: true }));
    await act(async () =>
      form.setValue('user.first', 'a', { shouldDirty: true }),
    );

    expect(outputs).toEqual([[], ['first']]);
  });
});

describe('subscribe with compute', () => {
  it('should only call the callback when the computed value changes', () => {
    const form = createFormControl<FormValues>({ defaultValues });
    const callback = jest.fn();

    form.subscribe({
      compute: ({ values }) => values.first.length > 2,
      callback,
    });

    form.setValue('first', 'ab');
    expect(callback).not.toHaveBeenCalled();

    form.setValue('first', 'abc');
    form.setValue('first', 'abcd');
    expect(callback.mock.calls).toEqual([[true]]);

    form.setValue('first', '');
    expect(callback.mock.calls).toEqual([[true], [false]]);
  });

  it('should call the callback when errors change', () => {
    const form = createFormControl<FormValues>({ defaultValues });
    const callback = jest.fn();

    form.subscribe({ compute: ({ errors }) => errors, callback });
    form.setError('first', { type: 'custom' });
    form.setError('first', { type: 'other' });

    expect(callback.mock.calls).toEqual([
      [{ first: { type: 'custom', ref: undefined } }],
      [{ first: { type: 'other', ref: undefined } }],
    ]);
  });

  it('should subscribe to state that is read later', () => {
    const form = createFormControl<FormValues>({ defaultValues });
    const callback = jest.fn();

    form.subscribe({
      compute: ({ errors, values }) => (errors.first ? values.first : 'none'),
      callback,
    });

    form.setError('first', { type: 'custom' });
    form.setValue('first', 'a');
    form.setValue('first', 'ab');

    expect(callback.mock.calls).toEqual([[''], ['a'], ['ab']]);
  });

  it('should limit updates to the given name', () => {
    const form = createFormControl<FormValues>({ defaultValues });
    const callback = jest.fn();

    form.subscribe({
      name: 'first',
      compute: ({ values }) => ({ ...values }),
      callback,
    });

    form.setValue('last', 'a');
    expect(callback).not.toHaveBeenCalled();

    form.setValue('first', 'b');
    expect(callback.mock.calls).toEqual([[{ first: 'b', last: 'a' }]]);
  });

  it('should not validate unless isValid is read', async () => {
    const form = createFormControl<FormValues>({ defaultValues });
    const validate = jest.fn(() => true);
    const callback = jest.fn();

    const { onChange } = form.register('first', { validate });
    const change = (value: string) =>
      act(async () => {
        await onChange({ target: { name: 'first', value }, type: 'change' });
      });

    form.subscribe({ compute: ({ isDirty }) => isDirty, callback: jest.fn() });
    await change('a');
    expect(validate).not.toHaveBeenCalled();

    form.subscribe({ compute: ({ isValid }) => isValid, callback });
    await change('b');
    expect(callback.mock.calls).toEqual([[true]]);
  });

  it('should not call the callback after unsubscribe', () => {
    const form = createFormControl<FormValues>({ defaultValues });
    const callback = jest.fn();

    form.subscribe({ compute: ({ values }) => values.first, callback })();
    form.setValue('first', 'a');

    expect(callback).not.toHaveBeenCalled();
  });

  it('should compute the values of a selection', () => {
    const form = createFormControl<{ user: FormValues; other: string }>({
      defaultValues: { user: defaultValues, other: '' },
    });
    const callback = jest.fn();

    form.select('user').subscribe({
      compute: ({ values }) => values.first,
      callback,
    });

    form.setValue('other', 'a');
    form.setValue('user.first', 'b');

    expect(callback.mock.calls).toEqual([['b']]);
  });
});
