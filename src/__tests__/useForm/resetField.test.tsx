import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import type { Control, UseFormResetField } from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { useFormState } from '../../useFormState';

const createGate = () => {
  const resolvers: Array<() => void> = [];

  return {
    wait: () => new Promise<void>((resolve) => resolvers.push(resolve)),
    release: (index = resolvers.length - 1) => resolvers[index](),
  };
};

describe('resetField', () => {
  it('reset input value', () => {
    const App = () => {
      const { register, resetField } = useForm({
        defaultValues: {
          test: 'test',
        },
      });

      return (
        <form>
          <input {...register('test')} />
          <button
            type={'button'}
            onClick={() => {
              resetField('test');
            }}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '1234',
      },
    });

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      '1234',
    );

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'test',
    );
  });

  it('reset input touched field state', async () => {
    const App = () => {
      const {
        register,
        resetField,
        formState: { touchedFields },
      } = useForm({
        defaultValues: {
          test: 'test',
        },
      });

      return (
        <form>
          <input {...register('test')} />
          <p>{touchedFields.test ? 'touched' : 'noTouched'}</p>
          <button
            type={'button'}
            onClick={() => {
              resetField('test');
            }}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.focus(screen.getByRole('textbox'));

    fireEvent.blur(screen.getByRole('textbox'));

    expect(await screen.findByText('touched')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('noTouched')).toBeVisible();
  });

  it('reset input dirty field and dirty state', async () => {
    const App = () => {
      const {
        register,
        resetField,
        formState: { dirtyFields, isDirty },
      } = useForm({
        defaultValues: {
          test: 'test',
        },
      });

      return (
        <form>
          <input {...register('test')} />
          <p>{dirtyFields.test ? 'dirty' : 'notDirty'}</p>
          <p>{isDirty ? 'formDirty' : 'formNotDirty'}</p>
          <button
            type={'button'}
            onClick={() => {
              resetField('test');
            }}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '1234',
      },
    });

    expect(await screen.findByText('dirty')).toBeVisible();
    expect(screen.getByText('formDirty')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('notDirty')).toBeVisible();
    expect(screen.getByText('formNotDirty')).toBeVisible();
  });

  it('reset input error field and isValid state', async () => {
    const App = () => {
      const {
        register,
        resetField,
        formState: { errors, isValid },
      } = useForm({
        defaultValues: {
          test: 'test',
        },
        mode: 'onChange',
      });

      return (
        <form>
          <input {...register('test', { maxLength: 4 })} />
          <p>{errors.test ? 'error' : 'noError'}</p>
          <p>{isValid ? 'valid' : 'NotValid'}</p>
          <button
            type={'button'}
            onClick={() => {
              resetField('test');
            }}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    expect(await screen.findByText('valid')).toBeVisible();
    expect(screen.getByText('noError')).toBeVisible();

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test12345',
      },
    });

    expect(await screen.findByText('NotValid')).toBeVisible();
    expect(screen.getByText('error')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('valid')).toBeVisible();
    expect(screen.getByText('noError')).toBeVisible();
  });

  it('reset input file to empty string only', () => {
    const getValuesFn = jest.fn();

    const App = () => {
      const { register, resetField, getValues } = useForm({
        defaultValues: {
          test: '',
        },
      });

      return (
        <form>
          <input type={'file'} {...register('test')} />
          <button
            type={'button'}
            onClick={() => {
              resetField('test', { defaultValue: '' });
            }}
          >
            reset
          </button>
          <button
            type={'button'}
            onClick={() => {
              getValuesFn(getValues());
            }}
          >
            getValues
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'getValues' }));

    expect(getValuesFn).toHaveBeenCalledWith({ test: '' });

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    expect(getValuesFn).toHaveBeenCalledWith({ test: '' });
  });

  it('notify a memoized field-scoped subscriber after an unrelated field validated via onChange', async () => {
    const BWatcher = React.memo(function TouchedField({
      control,
    }: {
      control: any;
    }) {
      const { touchedFields } = useFormState({
        control,
        name: 'b',
        exact: true,
      });
      return <p>b-touched:{String(!!touchedFields.b)}</p>;
    });

    const App = () => {
      const { register, control, resetField } = useForm({
        mode: 'onChange',
        defaultValues: { a: '', b: '' },
      });

      return (
        <div>
          <input {...register('a', { required: true })} />
          <input {...register('b')} />
          <BWatcher control={control} />
          <button
            type={'button'}
            onClick={() => resetField('b', { keepTouched: false })}
          >
            resetB
          </button>
        </div>
      );
    };

    render(<App />);

    // Touch field 'b' so there is a real touched:true -> false transition
    // to observe.
    await act(async () => {
      fireEvent.blur(screen.getAllByRole('textbox')[1]);
    });
    expect(await screen.findByText('b-touched:true')).toBeVisible();

    // Drive an unrelated field 'a' through onChange validation. Before the
    // fix, this permanently leaked `name: 'a'` into `_formState`, which
    // caused later notifications that don't set their own `name` (like
    // resetField's) to inherit it and get gated out for any other
    // field-scoped subscriber.
    await act(async () => {
      fireEvent.input(screen.getAllByRole('textbox')[0], {
        target: { value: 'x' },
      });
    });
    await act(async () => {
      fireEvent.input(screen.getAllByRole('textbox')[0], {
        target: { value: '' },
      });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'resetB' }));
    });

    expect(await screen.findByText('b-touched:false')).toBeVisible();
  });

  describe('when provided with options', () => {
    it('update input value and its defaultValue', () => {
      const App = () => {
        const { register, resetField } = useForm({
          defaultValues: {
            test: 'test',
          },
        });

        return (
          <form>
            <input {...register('test')} />
            <button
              type={'button'}
              onClick={() => {
                resetField('test', {
                  defaultValue: 'test1234',
                });
              }}
            >
              reset
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: '1234',
        },
      });

      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        '1234',
      );

      fireEvent.click(screen.getByRole('button'));

      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        'test1234',
      );
    });

    it('keep touched field state', async () => {
      const App = () => {
        const {
          register,
          resetField,
          formState: { touchedFields },
        } = useForm({
          defaultValues: {
            test: 'test',
          },
        });

        return (
          <form>
            <input {...register('test')} />
            <p>{touchedFields.test ? 'touched' : 'noTouched'}</p>
            <button
              type={'button'}
              onClick={() => {
                resetField('test', { keepTouched: true });
              }}
            >
              reset
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.focus(screen.getByRole('textbox'));

      fireEvent.blur(screen.getByRole('textbox'));

      expect(await screen.findByText('touched')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('touched')).toBeVisible();
    });

    it('keep dirty field and isDirty state', async () => {
      const App = () => {
        const {
          register,
          resetField,
          formState: { dirtyFields, isDirty },
        } = useForm({
          defaultValues: {
            test: 'test',
          },
        });

        return (
          <form>
            <input {...register('test')} />
            <p>{dirtyFields.test ? 'dirty' : 'notDirty'}</p>
            <p>{isDirty ? 'formDirty' : 'formNotDirty'}</p>
            <button
              type={'button'}
              onClick={() => {
                resetField('test', { keepDirty: true });
              }}
            >
              reset
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: '1234',
        },
      });

      expect(await screen.findByText('dirty')).toBeVisible();
      expect(screen.getByText('formDirty')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('dirty')).toBeVisible();
      expect(screen.getByText('formDirty')).toBeVisible();
    });

    it('skip reset error field and isValid state', async () => {
      const App = () => {
        const {
          register,
          resetField,
          formState: { errors, isValid },
        } = useForm({
          defaultValues: {
            test: 'test',
          },
          mode: 'onChange',
        });

        return (
          <form>
            <input {...register('test', { maxLength: 4 })} />
            <p>{errors.test ? 'error' : 'noError'}</p>
            <p>{isValid ? 'valid' : 'NotValid'}</p>
            <button
              type={'button'}
              onClick={() => {
                resetField('test', { keepError: true });
              }}
            >
              reset
            </button>
          </form>
        );
      };

      render(<App />);

      expect(await screen.findByText('valid')).toBeVisible();
      expect(screen.getByText('noError')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: 'test12345',
        },
      });

      expect(await screen.findByText('NotValid')).toBeVisible();
      expect(screen.getByText('error')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('NotValid')).toBeVisible();
      expect(screen.getByText('error')).toBeVisible();
    });

    it('work with objects as defaultValue', async () => {
      const App = () => {
        const {
          register,
          resetField,
          formState: { isDirty },
        } = useForm({
          defaultValues: {
            nestedObjectTest: {
              test: 'test',
            },
          },
          mode: 'onChange',
        });

        return (
          <form>
            <input {...register('nestedObjectTest.test', { maxLength: 4 })} />
            <p>{isDirty ? 'isDirty' : 'isNotDirty'}</p>
            <button
              type={'button'}
              onClick={() => {
                resetField('nestedObjectTest', {
                  defaultValue: { test: 'test2' },
                });
              }}
            >
              reset
            </button>
          </form>
        );
      };

      render(<App />);

      expect(await screen.findByText('isNotDirty')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: 'abcd',
        },
      });

      expect(await screen.findByText('isDirty')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: '1234',
        },
      });

      expect(await screen.findByText('isDirty')).toBeVisible();
    });
  });

  it('update isValid state for a subscribe only consumer', async () => {
    const App = () => {
      const { register, resetField, subscribe } = useForm({
        defaultValues: {
          test: 'test',
        },
        mode: 'onChange',
      });
      const [isValid, setIsValid] = React.useState(false);

      React.useEffect(() => {
        return subscribe({
          formState: {
            isValid: true,
          },
          callback: (formState) => setIsValid(formState.isValid),
        });
      }, [subscribe]);

      return (
        <form>
          <input {...register('test', { required: true })} />
          <p>{isValid ? 'valid' : 'NotValid'}</p>
          <button
            type={'button'}
            onClick={() => {
              resetField('test');
            }}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '',
      },
    });

    expect(await screen.findByText('NotValid')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('valid')).toBeVisible();
  });

  it('clear stale validating state when reset does not revalidate', async () => {
    let resolveValidate: (value: boolean) => void;

    const App = () => {
      const {
        register,
        trigger,
        resetField,
        getFieldState,
        formState: { isValidating, validatingFields },
      } = useForm<{ test: string }>();

      return (
        <div>
          <input
            {...register('test', {
              validate: async () =>
                new Promise<boolean>((resolve) => {
                  resolveValidate = resolve;
                }),
            })}
          />
          <p>status:{isValidating ? 'validating' : 'idle'}</p>
          <p>validatingFields:{Object.keys(validatingFields).join(',')}</p>
          <p>
            fieldValidating:
            {getFieldState('test').isValidating ? 'yes' : 'no'}
          </p>
          <button type="button" onClick={() => resetField('test')}>
            resetField
          </button>
          <button type="button" onClick={() => trigger('test')}>
            trigger
          </button>
        </div>
      );
    };

    render(<App />);

    // default mode: resetField's internal setValue does not start a new
    // validation pass, so the trigger-started entry would leak without a fix
    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

    expect(await screen.findByText('status:validating')).toBeVisible();
    expect(screen.getByText('validatingFields:test')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'resetField' }));

    expect(await screen.findByText('status:idle')).toBeVisible();
    expect(screen.getByText('validatingFields:')).toBeInTheDocument();
    expect(screen.getByText('fieldValidating:no')).toBeInTheDocument();

    // the stale in-flight validator from before resetField finally settles
    await act(async () => {
      resolveValidate(true);
    });

    expect(screen.getByText('status:idle')).toBeInTheDocument();
    expect(screen.getByText('validatingFields:')).toBeInTheDocument();
  });

  it('discard the result of a validation that was pending when the field was reset', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string }>({ defaultValues: { username: '' } }),
    );

    result.current.formState.errors;

    render(
      <input
        {...result.current.register('username', {
          validate: async (value) => {
            await gate.wait();
            return value === 'bob' ? 'username taken' : true;
          },
        })}
      />,
    );

    let pending!: Promise<boolean>;

    act(() => {
      result.current.setValue('username', 'bob');
      pending = result.current.trigger('username');
      result.current.resetField('username');
    });

    await act(async () => {
      gate.release();
      await pending;
    });

    expect(result.current.getValues('username')).toBe('');
    expect(result.current.formState.errors).toEqual({});
  });

  it('keep the validating state of a validation that starts right after the field was reset', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string }>({ defaultValues: { username: '' } }),
    );

    result.current.formState.errors;
    result.current.formState.isValidating;
    result.current.formState.validatingFields;

    render(
      <input
        {...result.current.register('username', {
          validate: async (value) => {
            await gate.wait();
            return value ? 'username taken' : true;
          },
        })}
      />,
    );

    let stale!: Promise<boolean>;
    let current!: Promise<boolean>;

    act(() => {
      result.current.setValue('username', 'bob');
      stale = result.current.trigger('username');
      result.current.resetField('username');
      result.current.setValue('username', 'alice');
      current = result.current.trigger('username');
    });

    await act(async () => {
      gate.release(0);
      await stale;
    });

    expect(result.current.formState.validatingFields).toEqual({
      username: true,
    });
    expect(result.current.formState.isValidating).toBe(true);
    expect(result.current.formState.errors).toEqual({});

    await act(async () => {
      gate.release(1);
      await current;
    });

    expect(result.current.formState.validatingFields).toEqual({});
    expect(result.current.formState.isValidating).toBe(false);
    expect(result.current.formState.errors.username?.message).toBe(
      'username taken',
    );
  });

  it('keep the validating state of a resolver run that starts right after the field was reset', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string }>({
        defaultValues: { username: '' },
        resolver: async (values) => {
          await gate.wait();

          return values.username
            ? {
                values: {},
                errors: {
                  username: { type: 'taken', message: 'username taken' },
                },
              }
            : { values, errors: {} };
        },
      }),
    );

    result.current.formState.errors;
    result.current.formState.isValidating;
    result.current.formState.validatingFields;

    render(<input {...result.current.register('username')} />);

    let stale!: Promise<boolean>;
    let current!: Promise<boolean>;

    act(() => {
      result.current.setValue('username', 'bob');
      stale = result.current.trigger('username');
      result.current.resetField('username');
      result.current.setValue('username', 'alice');
      current = result.current.trigger('username');
    });

    await act(async () => {
      gate.release(0);
      await stale;
    });

    expect(result.current.formState.validatingFields).toEqual({
      username: true,
    });
    expect(result.current.formState.isValidating).toBe(true);
    expect(result.current.formState.errors).toEqual({});

    await act(async () => {
      gate.release(1);
      await current;
    });

    expect(result.current.formState.validatingFields).toEqual({});
    expect(result.current.formState.isValidating).toBe(false);
    expect(result.current.formState.errors.username?.message).toBe(
      'username taken',
    );
  });

  it('discard a pending resolver result for the reset field', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string }>({
        defaultValues: { username: '' },
        resolver: async (values) => {
          const { username } = values;

          await gate.wait();

          return username === 'bob'
            ? {
                values: {},
                errors: {
                  username: { type: 'taken', message: 'username taken' },
                },
              }
            : { values, errors: {} };
        },
      }),
    );

    result.current.formState.errors;

    render(<input {...result.current.register('username')} />);

    let pending!: Promise<boolean>;

    act(() => {
      result.current.setValue('username', 'bob');
      pending = result.current.trigger('username');
      result.current.resetField('username');
    });

    let isValid!: boolean;

    await act(async () => {
      gate.release();
      isValid = await pending;
    });

    expect(isValid).toBe(true);
    expect(result.current.formState.errors).toEqual({});
  });

  it('keep the results and validating state of the other fields when one field is reset during a form-wide resolver run', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string; email: string }>({
        defaultValues: { username: '', email: '' },
        resolver: async (values) => {
          const { username, email } = values;

          await gate.wait();

          return {
            values: {},
            errors: {
              ...(username === 'bob' && {
                username: { type: 'taken', message: 'username taken' },
              }),
              ...(!email && {
                email: { type: 'required', message: 'email required' },
              }),
            },
          };
        },
      }),
    );

    result.current.formState.errors;
    result.current.formState.isValidating;
    result.current.formState.validatingFields;

    render(
      <>
        <input {...result.current.register('username')} />
        <input {...result.current.register('email')} />
      </>,
    );

    let pending!: Promise<boolean>;

    act(() => {
      result.current.setValue('username', 'bob');
      pending = result.current.trigger();
      result.current.resetField('username');
    });

    expect(result.current.formState.validatingFields).toEqual({
      email: true,
    });
    expect(result.current.formState.isValidating).toBe(true);

    let isValid!: boolean;

    await act(async () => {
      gate.release();
      isValid = await pending;
    });

    expect(isValid).toBe(false);
    expect(result.current.formState.errors.username).toBeUndefined();
    expect(result.current.formState.errors.email?.message).toBe(
      'email required',
    );
    expect(result.current.formState.validatingFields).toEqual({});
    expect(result.current.formState.isValidating).toBe(false);
  });

  it('keep the error of a field reset with keepError during a form-wide resolver run', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string }>({
        defaultValues: { username: '' },
        resolver: async () => {
          await gate.wait();

          return { values: {}, errors: {} };
        },
      }),
    );

    result.current.formState.errors;

    render(<input {...result.current.register('username')} />);

    let pending!: Promise<boolean>;

    act(() => {
      result.current.setError('username', { type: 'req', message: 'req' });
      pending = result.current.trigger();
      result.current.resetField('username', { keepError: true });
    });

    expect(result.current.formState.errors.username?.message).toBe('req');

    await act(async () => {
      gate.release();
      await pending;
    });

    expect(result.current.formState.errors.username?.message).toBe('req');
  });

  it('return the validity of the other triggered fields when one of them is reset during a resolver run', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string; email: string }>({
        defaultValues: { username: '', email: '' },
        resolver: async (values) => {
          const { username, email } = values;

          await gate.wait();

          return {
            values: {},
            errors: {
              ...(username === 'bob' && {
                username: { type: 'taken', message: 'username taken' },
              }),
              ...(!email && {
                email: { type: 'required', message: 'email required' },
              }),
            },
          };
        },
      }),
    );

    result.current.formState.errors;

    render(
      <>
        <input {...result.current.register('username')} />
        <input {...result.current.register('email')} />
      </>,
    );

    let pending!: Promise<boolean>;

    act(() => {
      result.current.setValue('username', 'bob');
      pending = result.current.trigger(['username', 'email']);
      result.current.resetField('username');
    });

    let isValid!: boolean;

    await act(async () => {
      gate.release();
      isValid = await pending;
    });

    expect(isValid).toBe(false);
    expect(result.current.formState.errors.username).toBeUndefined();
    expect(result.current.formState.errors.email?.message).toBe(
      'email required',
    );
  });

  it('keep the results and validating state of the other fields when a parent field is reset during a form-wide resolver run', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ user: { name: string }; email: string }>({
        defaultValues: { user: { name: '' }, email: '' },
        resolver: async (values) => {
          const { user, email } = values;

          await gate.wait();

          return {
            values: {},
            errors: {
              ...(user.name === 'bob' && {
                user: { name: { type: 'taken', message: 'name taken' } },
              }),
              ...(!email && {
                email: { type: 'required', message: 'email required' },
              }),
            },
          };
        },
      }),
    );

    result.current.formState.errors;
    result.current.formState.isValidating;
    result.current.formState.validatingFields;

    render(
      <>
        <input {...result.current.register('user.name')} />
        <input {...result.current.register('email')} />
      </>,
    );

    let pending!: Promise<boolean>;

    act(() => {
      result.current.setValue('user.name', 'bob');
      pending = result.current.trigger();
      result.current.resetField('user');
    });

    expect(result.current.formState.validatingFields).toEqual({
      email: true,
    });
    expect(result.current.formState.isValidating).toBe(true);

    let isValid!: boolean;

    await act(async () => {
      gate.release();
      isValid = await pending;
    });

    expect(isValid).toBe(false);
    expect(result.current.getValues('user.name')).toBe('');
    expect(result.current.formState.errors.user).toBeUndefined();
    expect(result.current.formState.errors.email?.message).toBe(
      'email required',
    );
    expect(result.current.formState.validatingFields).toEqual({});
    expect(result.current.formState.isValidating).toBe(false);
  });

  it('keep the validating state and error of an onChange validation that starts right after the field was reset', async () => {
    const gate = createGate();

    const { result } = renderHook(() =>
      useForm<{ username: string }>({
        defaultValues: { username: '' },
        mode: 'onChange',
      }),
    );

    result.current.formState.errors;
    result.current.formState.isValidating;
    result.current.formState.validatingFields;

    render(
      <input
        {...result.current.register('username', {
          validate: async (value) => {
            await gate.wait();
            return value ? 'username taken' : true;
          },
        })}
      />,
    );

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'bob' },
      });
    });

    act(() => {
      result.current.resetField('username');
    });

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'alice' },
      });
    });

    await act(async () => {
      gate.release(0);
    });

    expect(result.current.formState.validatingFields).toEqual({
      username: true,
    });
    expect(result.current.formState.isValidating).toBe(true);
    expect(result.current.formState.errors).toEqual({});

    await act(async () => {
      gate.release(1);
    });

    expect(result.current.formState.validatingFields).toEqual({});
    expect(result.current.formState.isValidating).toBe(false);
    expect(result.current.formState.errors.username?.message).toBe(
      'username taken',
    );
  });

  it('cancel pending delayError timers for nested fields when their parent is reset', async () => {
    jest.useFakeTimers();

    const message = 'too long.';

    const App = () => {
      const {
        register,
        resetField,
        formState: { errors },
      } = useForm<{ parent: { child: string } }>({
        delayError: 500,
        mode: 'onChange',
      });

      return (
        <div>
          <input {...register('parent.child', { maxLength: 4 })} />
          <button type="button" onClick={() => resetField('parent')}>
            reset
          </button>
          {errors.parent?.child && <p>{message}</p>}
        </div>
      );
    };

    render(<App />);

    // Schedule a delayed error, then reset the parent before the delay elapses.
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '123456' },
      });
    });

    fireEvent.click(screen.getByRole('button'));

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    expect(screen.queryByText(message)).not.toBeInTheDocument();

    jest.useRealTimers();
  });

  it('not cancel a pending delayError timer for a field that only shares a name prefix with the reset field', async () => {
    jest.useFakeTimers();

    const message = 'too long.';

    const App = () => {
      const {
        register,
        resetField,
        formState: { errors },
      } = useForm<{ test: string; test1: string }>({
        delayError: 500,
        mode: 'onChange',
      });

      return (
        <div>
          <input {...register('test', { maxLength: 4 })} />
          <input {...register('test1', { maxLength: 4 })} />
          <button type="button" onClick={() => resetField('test')}>
            reset
          </button>
          {errors.test1 && <p>{message}</p>}
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: { value: '123456' },
      });
    });

    fireEvent.click(screen.getByRole('button'));

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    expect(screen.getByText(message)).toBeVisible();

    jest.useRealTimers();
  });
  it.each([
    ['number', 0, 10],
    ['boolean', false, true],
    ['string', '', 'hello'],
  ])(
    'correctly update isDirty when resetting a field with falsy defaultValue (%s)',
    (_, falsyDefault, initialDefault) => {
      const { result } = renderHook(() =>
        useForm<{ test: unknown }>({
          defaultValues: { test: initialDefault },
        }),
      );

      result.current.register('test');
      result.current.formState.isDirty;

      act(() => {
        result.current.setValue('test', 'dirty-value', { shouldDirty: true });
      });

      expect(result.current.formState.isDirty).toBe(true);

      act(() => {
        result.current.resetField('test', { defaultValue: falsyDefault });
      });

      expect(result.current.getValues('test')).toBe(falsyDefault);
      expect(result.current.formState.isDirty).toBe(false);
    },
  );

  it('clear the native validation message', async () => {
    const App = () => {
      const { register, handleSubmit, resetField } = useForm({
        shouldUseNativeValidation: true,
        defaultValues: {
          test: 'test',
        },
      });

      return (
        <form onSubmit={handleSubmit(() => {})}>
          <input {...register('test', { required: 'required' })} />
          <button>submit</button>
          <button type="button" onClick={() => resetField('test')}>
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    const input = screen.getByRole<HTMLInputElement>('textbox');

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(input.validationMessage).toBe('required'));

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    expect(input.validationMessage).toBe('');
  });
  it('clear the native validation messages of a registered parent and its nested fields', async () => {
    const App = () => {
      const { register, trigger, resetField } = useForm({
        shouldUseNativeValidation: true,
      });

      return (
        <form>
          <input {...register('test', { validate: () => 'parent' })} />
          <input {...register('test.first', { required: 'first' })} />
          <input {...register('test.last', { required: 'last' })} />
          <button
            type="button"
            onClick={async () => {
              await trigger('test.first');
              await trigger('test.last');
              await trigger('test');
            }}
          >
            validate
          </button>
          <button type="button" onClick={() => resetField('test')}>
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

    fireEvent.click(screen.getByRole('button', { name: 'validate' }));

    await waitFor(() =>
      expect(inputs.map((input) => input.validationMessage)).toEqual([
        'parent',
        'first',
        'last',
      ]),
    );

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    expect(inputs.map((input) => input.validationMessage)).toEqual([
      '',
      '',
      '',
    ]);
  });

  it('clear the error of an empty field array', async () => {
    const { result } = renderHook(() => {
      const form = useForm<{ test: { value: string }[] }>({
        defaultValues: { test: [] },
      });
      useFieldArray({ control: form.control, name: 'test' });
      form.formState.errors;

      return form;
    });

    act(() => result.current.setError('test', { message: 'add an item' }));

    expect(result.current.formState.errors.test?.message).toBe('add an item');

    act(() => result.current.resetField('test'));

    expect(result.current.formState.errors.test).toBeUndefined();
  });

  it('update the rows of an empty field array with the provided defaultValue', async () => {
    const { result } = renderHook(() => {
      const form = useForm<{ test: { value: string }[] }>({
        defaultValues: { test: [] },
      });
      const { fields } = useFieldArray({ control: form.control, name: 'test' });

      return { ...form, fields, isDirty: form.formState.isDirty };
    });

    act(() =>
      result.current.resetField('test', { defaultValue: [{ value: 'new' }] }),
    );

    expect(result.current.fields).toEqual([
      { key: expect.any(String), value: { value: 'new' } },
    ]);
    expect(result.current.getValues()).toEqual({ test: [{ value: 'new' }] });
    expect(result.current.isDirty).toBe(false);
  });

  it('restore the rows of a field array emptied by setValue with shouldUnregister', async () => {
    const App = () => {
      const { control, register, resetField, setValue } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: { test: [{ value: 'default' }] },
        shouldUnregister: true,
      });
      const { fields } = useFieldArray({ control, name: 'test' });

      return (
        <form>
          {fields.map((field, index) => (
            <input key={field.key} {...register(`test.${index}.value`)} />
          ))}
          <button type="button" onClick={() => setValue('test', [])}>
            empty
          </button>
          <button type="button" onClick={() => resetField('test')}>
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'empty' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    expect(await screen.findByRole('textbox')).toHaveValue('default');
  });

  it('should notify a useFormState that only reads defaultValues', () => {
    let resetField: UseFormResetField<{ test: string }>;

    const DefaultValue = ({
      control,
    }: {
      control: Control<{ test: string }>;
    }) => {
      const { defaultValues } = useFormState({ control });

      return <p>{defaultValues?.test}</p>;
    };

    const App = () => {
      const form = useForm({ defaultValues: { test: 'old' } });
      resetField = form.resetField;

      return (
        <form>
          <input {...form.register('test')} />
          <DefaultValue control={form.control} />
        </form>
      );
    };

    render(<App />);

    act(() => resetField('test', { defaultValue: 'new' }));

    expect(screen.getByText('new')).toBeInTheDocument();
  });
});
