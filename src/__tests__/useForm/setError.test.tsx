import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import type {
  DeepMap,
  ErrorOption,
  FieldError,
  FieldErrors,
  GlobalError,
  UseFormSetError,
} from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { FormProvider, useFormContext } from '../../useFormContext';

describe('setError', () => {
  it.each(['radio', 'checkbox'] as const)(
    'should focus enabled %s options only when requested',
    (type) => {
      const App = () => {
        const { register, setError } = useForm<{ choice: string }>();
        return (
          <>
            <input
              aria-label="disabled"
              type={type}
              value="first"
              disabled
              {...register('choice')}
            />
            <input
              aria-label="enabled"
              type={type}
              value="second"
              {...register('choice')}
            />
            <button onClick={() => setError('choice', { type: 'manual' })}>
              no focus
            </button>
            <button
              onClick={() =>
                setError('choice', { type: 'manual' }, { shouldFocus: true })
              }
            >
              focus
            </button>
          </>
        );
      };
      render(<App />);
      const enabled = screen.getByLabelText('enabled');
      fireEvent.click(screen.getByRole('button', { name: 'no focus' }));
      expect(enabled).not.toHaveFocus();
      fireEvent.click(screen.getByRole('button', { name: 'focus' }));
      expect(enabled).toHaveFocus();
    },
  );

  it.each(['radio', 'checkbox'] as const)(
    'should not focus an entirely disabled %s group',
    (type) => {
      const App = () => {
        const { register, setError } = useForm<{ choice: string }>();
        return (
          <>
            <input
              aria-label="disabled"
              type={type}
              disabled
              {...register('choice')}
            />
            <button
              onClick={() =>
                setError('choice', { type: 'manual' }, { shouldFocus: true })
              }
            >
              focus
            </button>
          </>
        );
      };
      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(screen.getByLabelText('disabled')).not.toHaveFocus();
    },
  );

  const tests: [string, ErrorOption, DeepMap<any, FieldError>][] = [
    [
      'should only set an error when it is not existed',
      { type: 'test' },
      {
        input: {
          type: 'test',
          message: undefined,
          ref: undefined,
        },
      },
    ],
    [
      'should set error message',
      { type: 'test', message: 'test' },
      {
        input: {
          type: 'test',
          message: 'test',
          ref: undefined,
          types: undefined,
        },
      },
    ],
    [
      'should set multiple error type',
      {
        types: { test1: 'test1', test2: 'test2' },
      },
      {
        input: {
          types: {
            test1: 'test1',
            test2: 'test2',
          },
          ref: undefined,
        },
      },
    ],
  ];

  it.each(tests)('%s', (_, input, output) => {
    const { result } = renderHook(() => useForm<{ input: string }>());

    result.current.formState.errors;

    act(() => {
      result.current.setError('input', input);
    });
    expect(result.current.formState.errors).toEqual(output);
    expect(result.current.formState.isValid).toBeFalsy();
  });

  it('update isValid with setError', async () => {
    const App = () => {
      const {
        formState: { isValid },
        setError,
      } = useForm({
        mode: 'onChange',
      });

      return (
        <div>
          <button
            type={'button'}
            onClick={() => {
              setError('test', { type: 'test' });
            }}
          >
            setError
          </button>
          {isValid ? 'yes' : 'no'}
        </div>
      );
    };

    render(<App />);

    expect(await screen.findByText('yes')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('no')).toBeVisible();
  });

  it('allow setting global error', async () => {
    const onSubmit = jest.fn();

    type Errors = {
      root: {
        customError: GlobalError;
        serverError: GlobalError;
      };
    };

    type FormValues = {
      test: string;
    };

    const App = () => {
      const {
        formState: { errors },
        handleSubmit,
        setError,
      } = useForm<FormValues & Errors>({
        mode: 'onChange',
      });

      return (
        <form
          onSubmit={handleSubmit(() => {
            onSubmit();
            setError('root.serverError', {
              type: '404',
              message: 'not found',
            });
          })}
        >
          <button
            type={'button'}
            onClick={() => {
              setError('root.customError', {
                type: 'custom',
                message: 'custom error',
              });
            }}
          >
            setError
          </button>

          <p>{errors?.root?.customError?.message}</p>
          <p>{errors?.root?.serverError?.message}</p>

          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'setError' }));

    await waitFor(() => {
      screen.findByText('custom error');
    });

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
      expect(screen.queryByText('custom error')).not.toBeInTheDocument();
    });

    await waitFor(() => {
      screen.findByText('not found');
    });
  });

  it('set the root error of a field array', () => {
    type FormValues = { items: { name: string }[] };
    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { items: [{ name: 'a' }] },
      });
      form.formState.errors;
      return form;
    });

    act(() => {
      result.current.setError('items.root', {
        type: 'custom',
        message: 'add another item',
      });
    });

    expect(result.current.formState.errors.items?.root).toEqual({
      type: 'custom',
      message: 'add another item',
    });
    expect(result.current.getErrors('items.root')).toEqual({
      type: 'custom',
      message: 'add another item',
    });
  });

  it('should reindex row errors when the field array root error is set first', () => {
    const { result } = renderHook(() => {
      const form = useForm<{ items: { name: string }[] }>({
        defaultValues: { items: [{ name: 'a' }, { name: 'b' }] },
      });
      const { remove } = useFieldArray({
        control: form.control,
        name: 'items',
      });
      return { ...form, remove };
    });

    act(() => {
      result.current.setError('items.root', {
        type: 'manual',
        message: 'Array error',
      });
      result.current.setError('items.1.name', {
        type: 'required',
        message: 'Name is required',
      });
    });

    act(() => {
      result.current.remove(0);
    });

    expect(result.current.getErrors('items.0.name')?.message).toBe(
      'Name is required',
    );
    expect(result.current.getErrors('items.1.name')).toBeUndefined();
    expect(result.current.getErrors('items.root')?.message).toBe('Array error');
  });

  it('allow sequential calls to set with child after ancestor', async () => {
    const { result } = renderHook(() =>
      useForm<{ input: { first: string; last: string } }>(),
    );
    result.current.formState.errors;

    act(() => {
      result.current.setError('input', {
        type: 'test',
        message: 'Some error that depends on both fields',
      });
    });

    expect(result.current.formState.errors).toEqual({
      input: {
        type: 'test',
        message: 'Some error that depends on both fields',
        ref: undefined,
      },
    });

    act(() => {
      result.current.setError('input.first', {
        type: 'test',
        message: 'Name must be capitalized',
      });
    });

    expect(result.current.formState.errors).toEqual({
      input: {
        type: 'test',
        message: 'Some error that depends on both fields',
        ref: undefined,
        first: {
          type: 'test',
          message: 'Name must be capitalized',
          ref: undefined,
        },
      },
    });
  });

  it('allow sequential calls to set with ancestor after child', async () => {
    const { result } = renderHook(() =>
      useForm<{ input: { first: string; last: string } }>(),
    );

    result.current.formState.errors;

    act(() => {
      result.current.setError('input.first', {
        type: 'test',
        message: 'Name must be capitalized',
      });
    });

    expect(result.current.formState.errors).toEqual({
      input: {
        first: {
          type: 'test',
          message: 'Name must be capitalized',
          ref: undefined,
        },
      },
    });

    act(() => {
      result.current.setError('input', {
        type: 'test',
        message: 'Some error that depends on both fields',
      });
    });

    expect(result.current.formState.errors).toEqual({
      input: {
        type: 'test',
        message: 'Some error that depends on both fields',
        ref: undefined,
        first: {
          type: 'test',
          message: 'Name must be capitalized',
          ref: undefined,
        },
      },
    });
  });

  it('cancel pending delayError timers for nested fields when setError is called on the parent', async () => {
    jest.useFakeTimers();

    const App = () => {
      const {
        register,
        setError,
        formState: { errors },
      } = useForm<{ parent: { child: string } }>({
        delayError: 500,
        mode: 'onChange',
      });

      return (
        <div>
          <input
            {...register('parent.child', {
              maxLength: { value: 3, message: 'too long' },
            })}
          />
          <button
            type="button"
            onClick={() =>
              setError('parent', { type: 'server', message: 'server error' })
            }
          >
            setError
          </button>
          {errors.parent?.child && <p>child error</p>}
          {errors.parent?.message && <p>{errors.parent.message}</p>}
        </div>
      );
    };

    render(<App />);

    // Schedule a delayed child error, then call setError on the parent
    // before the delay elapses.
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'toolong' },
      });
    });

    fireEvent.click(screen.getByRole('button'));

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    expect(screen.queryByText('child error')).not.toBeInTheDocument();
    expect(screen.getByText('server error')).toBeVisible();

    jest.useRealTimers();
  });

  it('replace types from a previous validation when overwriting an error', async () => {
    type FormValues = { password: string };

    let currentErrors: FieldErrors<FormValues> = {};
    let setError: UseFormSetError<FormValues>;

    const App = () => {
      const form = useForm<FormValues>({
        criteriaMode: 'all',
        mode: 'onChange',
      });

      currentErrors = form.formState.errors;
      setError = form.setError;

      return (
        <input
          {...form.register('password', {
            minLength: { value: 8, message: 'too short' },
            pattern: { value: /[0-9]/, message: 'needs a digit' },
          })}
        />
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'abc' },
      });
    });

    expect(currentErrors.password?.types).toEqual({
      minLength: 'too short',
      pattern: 'needs a digit',
    });

    await act(async () => {
      setError('password', { type: 'server', message: 'breached password' });
    });

    // criteriaMode: 'all' consumers render from `types`, so keeping the previous
    // validation's entries there shows resolved rules and hides the new error.
    expect(currentErrors.password?.types).toBeUndefined();
    expect(currentErrors.password?.type).toBe('server');
    expect(currentErrors.password?.message).toBe('breached password');
  });
});

it('update error state in FormProvider when setError is called in useEffect', async () => {
  type FormValues = {
    firstname: string;
    lastname: string;
  };

  const MyForm = () => {
    const {
      register,
      setError,
      formState: { errors },
    } = useFormContext<FormValues>();

    React.useEffect(() => {
      setError('firstname', { type: 'manual', message: 'This is an error' });
    }, [setError]);

    return (
      <form>
        <div>
          <input {...register('firstname')} placeholder="firstname" />
          {errors.firstname && <p>{errors.firstname.message}</p>}
        </div>
        <div>
          <input {...register('lastname')} placeholder="lastname" />
        </div>
      </form>
    );
  };

  const App = () => {
    const methods = useForm<FormValues>();
    return (
      <FormProvider {...methods}>
        <MyForm />
      </FormProvider>
    );
  };

  render(<App />);

  await waitFor(() => {
    expect(screen.getByText('This is an error')).toBeInTheDocument();
  });
});
