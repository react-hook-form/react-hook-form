import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import type { Resolver, UseFormSubscribe } from '../../types';
import { useForm } from '../../useForm';
import { useFormState } from '../../useFormState';

describe('subscribe', () => {
  it('properly handle multiple subscriptions', async () => {
    const callbackFn1 = jest.fn();
    const callbackFn2 = jest.fn();

    function ChildComp({
      subscribe,
    }: {
      subscribe: UseFormSubscribe<{
        first: string;
        sec: string;
      }>;
    }) {
      React.useEffect(() => {
        return subscribe({
          formState: {
            dirtyFields: true,
          },
          name: 'first',
          callback: callbackFn2,
        });
      }, [subscribe]);
      return null;
    }
    const App = () => {
      const { register, subscribe } = useForm({
        defaultValues: {
          first: '',
          sec: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
          },
          name: 'sec',
          callback: callbackFn1,
        });
      }, [subscribe]);
      return (
        <form>
          <input {...register('first')} />
          <input {...register('sec')} />
          <ChildComp subscribe={subscribe} />
        </form>
      );
    };
    render(<App />);

    fireEvent.input(screen.getAllByRole('textbox')[0], {
      target: { name: 'first', value: 'test' },
    });

    expect(callbackFn2).toHaveBeenCalledTimes(1);
    expect(callbackFn1).toHaveBeenCalledTimes(0);

    fireEvent.input(screen.getAllByRole('textbox')[1], {
      target: { name: 'sec', value: 'test' },
    });

    expect(callbackFn2).toHaveBeenCalledTimes(1);
    expect(callbackFn1).toHaveBeenCalledTimes(1);
  });

  it('only react to formState changes it subscribes to', async () => {
    const callbackFn = jest.fn();

    const App = () => {
      const { register, subscribe, control } = useForm({
        defaultValues: {
          first: '',
          sec: '',
        },
      });

      const fieldFormState = useFormState({
        name: 'first',
        control,
      });

      fieldFormState.touchedFields;

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
          },
          name: 'sec',
          callback: callbackFn,
        });
      }, [subscribe]);

      return (
        <form>
          <input {...register('first')} />
          <input {...register('sec')} />
        </form>
      );
    };
    render(<App />);

    fireEvent.blur(screen.getAllByRole('textbox')[1]);

    fireEvent.input(screen.getAllByRole('textbox')[1], {
      target: { value: 'test' },
    });

    fireEvent.input(screen.getAllByRole('textbox')[1], {
      target: { value: 'test2' },
    });

    expect(callbackFn).toHaveBeenCalledTimes(2);
  });

  it('allow subscribing to submit state updates', async () => {
    const callbackFn = jest.fn();

    const App = () => {
      const { handleSubmit, subscribe } = useForm();

      React.useEffect(() => {
        return subscribe({
          formState: {
            isSubmitted: true,
            submitCount: true,
          },
          callback: callbackFn,
        });
      }, [subscribe]);

      return (
        <form onSubmit={handleSubmit(() => undefined)}>
          <button type="submit">Submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(callbackFn).toHaveBeenCalledWith(
        expect.objectContaining({
          isSubmitted: true,
          submitCount: 1,
        }),
      ),
    );
  });

  it('should report a change event type on change and a blur event type on blur', async () => {
    const events: (string | undefined)[] = [];

    const App = () => {
      const { register, subscribe } = useForm({
        defaultValues: {
          name: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            touchedFields: true,
            values: true,
          },
          callback: ({ type }) => {
            events.push(type);
          },
        });
      }, [subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name')} />
        </form>
      );
    };

    render(<App />);

    const input = screen.getByLabelText('name');

    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.blur(input);

    await waitFor(() => expect(events).toEqual(['change', 'blur']));
  });

  it('should not notify a values only subscriber on blur', async () => {
    const events: (string | undefined)[] = [];

    const App = () => {
      const { register, subscribe } = useForm({
        defaultValues: {
          name: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
          },
          callback: ({ type }) => {
            events.push(type);
          },
        });
      }, [subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name')} />
        </form>
      );
    };

    render(<App />);

    const input = screen.getByLabelText('name');

    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.blur(input);
    fireEvent.blur(input);

    await waitFor(() => expect(events).toEqual(['change']));
  });

  it('should report a blur event type when validation runs on blur', async () => {
    const events: (string | undefined)[] = [];

    const App = () => {
      const { register, subscribe } = useForm({
        mode: 'onBlur',
        defaultValues: {
          name: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            errors: true,
            isValid: true,
          },
          callback: ({ type }) => {
            events.push(type);
          },
        });
      }, [subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name', { required: true })} />
        </form>
      );
    };

    render(<App />);

    fireEvent.blur(screen.getByLabelText('name'));

    await waitFor(() => expect(events).toEqual(['blur']));
  });

  it('should report blur once when delayError is set', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick'] });

    const calls: { type?: string; hasError: boolean }[] = [];

    const App = () => {
      const { register, subscribe } = useForm({
        mode: 'onBlur',
        delayError: 500,
        defaultValues: {
          name: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            errors: true,
          },
          callback: ({ type, errors }) => {
            calls.push({ type, hasError: !!errors?.name });
          },
        });
      }, [subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name', { required: true })} />
        </form>
      );
    };

    render(<App />);

    // the blur handler is async (it awaits field validation before the
    // delayed-error path schedules its debounce), so the act() needs to be
    // async too to let that microtask chain settle before we advance timers.
    await act(async () => {
      fireEvent.blur(screen.getByLabelText('name'));
    });

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    expect(calls).toStrictEqual([
      { type: 'blur', hasError: false },
      { type: undefined, hasError: true },
    ]);

    jest.useRealTimers();
  });

  it('should report a submit event type when the form is submitted', async () => {
    const events: (string | undefined)[] = [];

    const App = () => {
      const { handleSubmit, subscribe } = useForm();

      React.useEffect(() => {
        return subscribe({
          formState: {
            isSubmitted: true,
          },
          callback: ({ type }) => {
            events.push(type);
          },
        });
      }, [subscribe]);

      return (
        <form onSubmit={handleSubmit(() => undefined)}>
          <button type="submit">Submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(events).toEqual(['submit']));
  });

  it('should report a submit event type even when submission fails validation', async () => {
    const calls: { type?: string; isSubmitted?: boolean }[] = [];

    const App = () => {
      const { register, handleSubmit, subscribe } = useForm({
        defaultValues: { name: '' },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            isSubmitted: true,
            errors: true,
          },
          callback: ({ type, isSubmitted }) => {
            calls.push({ type, isSubmitted });
          },
        });
      }, [subscribe]);

      return (
        <form onSubmit={handleSubmit(() => undefined)}>
          <input aria-label="name" {...register('name', { required: true })} />
          <button type="submit">Submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(calls).toEqual([{ type: 'submit', isSubmitted: true }]),
    );
  });

  it('should report the submit event type only after an async onValid resolves', async () => {
    const calls: { type?: string; isSubmitted?: boolean }[] = [];
    let resolveOnValid: () => void;
    const onValidPromise = new Promise<void>((resolve) => {
      resolveOnValid = resolve;
    });

    const App = () => {
      const { handleSubmit, subscribe } = useForm();

      React.useEffect(() => {
        return subscribe({
          formState: {
            isSubmitted: true,
          },
          callback: ({ type, isSubmitted }) => {
            calls.push({ type, isSubmitted });
          },
        });
      }, [subscribe]);

      return (
        <form onSubmit={handleSubmit(() => onValidPromise)}>
          <button type="submit">Submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    // the async onValid hasn't resolved yet, so the submit-tagged
    // notification (which fires after handleSubmit awaits onValid) must
    // not have been sent yet.
    expect(calls).toEqual([]);

    resolveOnValid!();

    await waitFor(() =>
      expect(calls).toEqual([{ type: 'submit', isSubmitted: true }]),
    );
  });

  it('should notify a subscriber tracking isReady once the form mounts', async () => {
    const seen: { isReady?: boolean; type?: string }[] = [];

    const Child = ({
      subscribe,
    }: {
      subscribe: UseFormSubscribe<{ name: string }>;
    }) => {
      React.useLayoutEffect(() => {
        return subscribe({
          formState: { isReady: true },
          callback: ({ isReady, type }) => {
            seen.push({ isReady, type });
          },
        });
      }, [subscribe]);
      return null;
    };

    const App = () => {
      const { subscribe } = useForm({ defaultValues: { name: '' } });
      return <Child subscribe={subscribe} />;
    };

    render(<App />);

    await waitFor(() =>
      expect(seen).toEqual([{ isReady: true, type: 'mount' }]),
    );
  });

  it('should still notify a late subscriber that mounts after the form is already ready', async () => {
    const seen: { isReady?: boolean; type?: string }[] = [];

    const LateChild = ({
      subscribe,
    }: {
      subscribe: UseFormSubscribe<{ name: string }>;
    }) => {
      // Deliberately a plain (passive) useEffect, and this component
      // mounts only after the form's own mount effect has already fired —
      // the subject stream keeps no history, so this only works because
      // subscribing while already-ready replays the mount notification.
      React.useEffect(() => {
        return subscribe({
          formState: { isReady: true },
          callback: ({ isReady, type }) => {
            seen.push({ isReady, type });
          },
        });
      }, [subscribe]);
      return null;
    };

    const App = () => {
      const { subscribe } = useForm({ defaultValues: { name: '' } });
      const [showLate, setShowLate] = React.useState(false);

      React.useEffect(() => {
        setShowLate(true);
      }, []);

      return showLate ? <LateChild subscribe={subscribe} /> : null;
    };

    render(<App />);

    await waitFor(() =>
      expect(seen).toEqual([{ isReady: true, type: 'mount' }]),
    );
  });

  it('should send mount once per subscription in strict mode', async () => {
    const mounts: number[] = [];

    const Child = ({
      subscribe,
    }: {
      subscribe: UseFormSubscribe<{ name: string }>;
    }) => {
      React.useLayoutEffect(() => {
        const index = mounts.push(0) - 1;
        return subscribe({
          formState: { isReady: true },
          callback: ({ type }) => {
            type === 'mount' && mounts[index]++;
          },
        });
      }, [subscribe]);
      return null;
    };

    const App = () => {
      const { subscribe } = useForm({ defaultValues: { name: '' } });
      return <Child subscribe={subscribe} />;
    };

    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    await act(async () => {});

    expect(mounts).toStrictEqual([1, 1]);
  });

  it('should allow a late subscriber to unsubscribe inside the mount callback', async () => {
    const callback = jest.fn();
    let methods: ReturnType<typeof useForm<{ name: string }>>;

    const App = () => {
      methods = useForm({ defaultValues: { name: '' } });
      return null;
    };

    render(<App />);

    await waitFor(() => expect(methods.control._formState.isReady).toBe(true));

    const unsubscribe = methods.subscribe({
      formState: { isReady: true, values: true },
      callback: (state) => {
        callback(state.type);
        unsubscribe();
      },
    });

    await waitFor(() => expect(callback).toHaveBeenCalledWith('mount'));

    act(() => methods.setValue('name', 'a'));

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('should not send mount to a late subscriber that unsubscribes first', async () => {
    const callback = jest.fn();
    let methods: ReturnType<typeof useForm<{ name: string }>>;

    const App = () => {
      methods = useForm({ defaultValues: { name: '' } });
      return null;
    };

    render(<App />);

    await waitFor(() => expect(methods.control._formState.isReady).toBe(true));

    methods.subscribe({ formState: { isReady: true }, callback })();

    await act(async () => {});

    expect(callback).not.toHaveBeenCalled();
  });

  it('should not send mount to a subscriber without isReady', async () => {
    const types: (string | undefined)[] = [];

    const App = () => {
      const { subscribe } = useForm({ defaultValues: { name: '' } });

      React.useEffect(
        () => subscribe({ callback: ({ type }) => types.push(type) }),
        [subscribe],
      );

      return null;
    };

    render(<App />);

    await act(async () => {});

    expect(types).not.toContain('mount');
  });

  it('should report one change event when a change also updates errors', async () => {
    const events: (string | undefined)[] = [];

    const App = () => {
      const { register, subscribe } = useForm({
        mode: 'onChange',
        defaultValues: {
          name: 'a',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
            errors: true,
          },
          callback: ({ type }) => {
            events.push(type);
          },
        });
      }, [subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name', { required: true })} />
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: '' },
    });

    await waitFor(() => expect(events).toStrictEqual(['change', undefined]));
  });

  it('not call subscribe callback when setValue is called with the same value and shouldDirty option', async () => {
    const callbackFn = jest.fn();

    const App = () => {
      const { register, setValue, subscribe } = useForm({
        defaultValues: {
          test: 'initial',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
          },
          callback: callbackFn,
        });
      }, [subscribe]);

      return (
        <form>
          <input {...register('test')} />
          <button
            type="button"
            onClick={() => setValue('test', 'initial', { shouldDirty: true })}
          >
            Set same
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Set same' }));

    expect(callbackFn).not.toHaveBeenCalled();
  });

  it('not call subscribe callback when setValue is called with the same value and shouldTouch/shouldValidate options', async () => {
    const callbackFn = jest.fn();

    const App = () => {
      const { register, setValue, subscribe } = useForm({
        defaultValues: {
          test: 'initial',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
          },
          callback: callbackFn,
        });
      }, [subscribe]);

      return (
        <form>
          <input {...register('test')} />
          <button
            type="button"
            onClick={() =>
              setValue('test', 'initial', {
                shouldTouch: true,
                shouldValidate: true,
              })
            }
          >
            Set same
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Set same' }));

    expect(callbackFn).not.toHaveBeenCalled();
  });

  it('call subscribe callback with a values snapshot', async () => {
    const callbackFn = jest.fn();
    let capturedValues: Record<string, unknown> | undefined;

    const App = () => {
      const { register, setValue, subscribe } = useForm({
        defaultValues: {
          test: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
          },
          callback: (data) => {
            capturedValues = data.values as Record<string, unknown>;
            callbackFn(data);
          },
        });
      }, [subscribe]);

      return (
        <form>
          <input {...register('test')} />
          <button type="button" onClick={() => setValue('test', 'hello')}>
            Update
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(callbackFn).toHaveBeenCalledTimes(1);
    expect(capturedValues).toEqual({ test: 'hello' });
  });

  it('not leak the last changed field name into a reset triggered callback', async () => {
    const names: (string | undefined)[] = [];

    const App = () => {
      const { register, subscribe, reset } = useForm({
        defaultValues: {
          firstName: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            values: true,
          },
          callback: ({ name }) => {
            names.push(name);
          },
        });
      }, [subscribe]);

      return (
        <form>
          <input {...register('firstName')} />
          <button type="button" onClick={() => reset({ firstName: '' })}>
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'a' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    expect(names).toEqual([undefined, 'firstName', undefined]);
  });

  it('not leak a clearErrors field name into a later unrelated callback', async () => {
    const names: (string | undefined)[] = [];

    const App = () => {
      const { register, handleSubmit, subscribe, clearErrors } = useForm({
        defaultValues: {
          firstName: '',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            isSubmitted: true,
          },
          callback: ({ name }) => {
            names.push(name);
          },
        });
      }, [subscribe]);

      return (
        <form onSubmit={handleSubmit(() => {})}>
          <input {...register('firstName')} />
          <button type="button" onClick={() => clearErrors('firstName')}>
            clear
          </button>
          <input type="submit" />
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'clear' }));

    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });

    expect(names.at(-1)).toBeUndefined();
  });

  it('keep isDirty true when reset keeps values and updates defaultValues', async () => {
    const callbackFn = jest.fn();

    const App = () => {
      const { register, reset, subscribe } = useForm({
        defaultValues: {
          name: 'name',
          description: 'a',
        },
      });

      React.useEffect(() => {
        return subscribe({
          formState: {
            isDirty: true,
            values: true,
          },
          callback: callbackFn,
        });
      }, [subscribe]);

      return (
        <form>
          <input {...register('name')} />
          <input {...register('description')} />
          <button
            type="button"
            onClick={() =>
              reset(
                {
                  name: 'server-name',
                  description: 'a',
                },
                {
                  keepValues: true,
                },
              )
            }
          >
            sync defaults
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.input(screen.getAllByRole('textbox')[0], {
      target: { value: 'client-name' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'sync defaults' }));

    await waitFor(() =>
      expect(callbackFn).toHaveBeenLastCalledWith(
        expect.objectContaining({
          isDirty: true,
          defaultValues: {
            name: 'server-name',
            description: 'a',
          },
          values: {
            name: 'client-name',
            description: 'a',
          },
        }),
      ),
    );
  });

  describe('when a child subscribes in an effect', () => {
    type FormValues = { name: string };

    const callbackFn = jest.fn();

    function ChildComp({
      subscribe,
    }: {
      subscribe: UseFormSubscribe<FormValues>;
    }) {
      React.useEffect(() => {
        return subscribe({
          formState: { isValid: true },
          callback: callbackFn,
        });
      }, [subscribe]);
      return null;
    }

    const resolver: Resolver<FormValues> = async (values) => ({
      values,
      errors: {},
    });

    it('keep the initial isValid of valid default values', async () => {
      const App = () => {
        const { register, subscribe, formState } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { name: 'filled' },
        });
        return (
          <form>
            <input {...register('name', { required: true })} />
            <ChildComp subscribe={subscribe} />
            <button disabled={!formState.isValid}>submit</button>
          </form>
        );
      };

      render(<App />);

      await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
      expect(callbackFn).toHaveBeenCalledWith(
        expect.objectContaining({ isValid: true }),
      );
    });

    it('keep the initial isValid with a resolver', async () => {
      const App = () => {
        const { register, subscribe, formState } = useForm<FormValues>({
          resolver,
          defaultValues: { name: 'filled' },
        });
        return (
          <form>
            <input {...register('name')} />
            <ChildComp subscribe={subscribe} />
            <button disabled={!formState.isValid}>submit</button>
          </form>
        );
      };

      render(<App />);

      await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
    });

    it('run the resolver once on mount with the values prop', async () => {
      const resolverFn = jest.fn(resolver);

      const App = () => {
        const { register, subscribe, formState } = useForm<FormValues>({
          resolver: resolverFn,
          values: { name: 'filled' },
        });
        return (
          <form>
            <input {...register('name')} />
            <ChildComp subscribe={subscribe} />
            <button disabled={!formState.isValid}>submit</button>
          </form>
        );
      };

      render(<App />);

      await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
      expect(resolverFn).toHaveBeenCalledTimes(1);
    });

    it('run the resolver once on mount in StrictMode', async () => {
      const resolverFn = jest.fn(resolver);

      const App = () => {
        const { register, subscribe, formState } = useForm<FormValues>({
          resolver: resolverFn,
          defaultValues: { name: 'filled' },
        });
        return (
          <form>
            <input {...register('name')} />
            <ChildComp subscribe={subscribe} />
            <button disabled={!formState.isValid}>submit</button>
          </form>
        );
      };

      render(
        <React.StrictMode>
          <App />
        </React.StrictMode>,
      );

      await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
      expect(resolverFn).toHaveBeenCalledTimes(1);
    });
  });
});

describe('call setValue within subscribe', () => {
  it('update a dependent field when subscribed field changes', () => {
    const callbackSpy = jest.fn();

    function App() {
      const { register, setValue, subscribe } = useForm<{
        name: string;
        nameLength: number;
      }>({
        defaultValues: {
          name: '',
          nameLength: 0,
        },
      });

      React.useEffect(() => {
        return subscribe({
          name: 'name',
          exact: true,
          formState: {
            values: true,
          },
          callback: ({ values }) => {
            callbackSpy(values);
            setValue('nameLength', values.name.length);
          },
        });
      }, [setValue, subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name')} />
          <input aria-label="nameLength" {...register('nameLength')} />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: '1' },
    });

    expect(screen.getByLabelText('nameLength')).toHaveValue('1');
    expect(callbackSpy).toHaveBeenCalledTimes(1);
    expect(callbackSpy).toHaveBeenLastCalledWith({
      name: '1',
      nameLength: 0,
    });

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: '12' },
    });

    expect(screen.getByLabelText('nameLength')).toHaveValue('2');
    expect(callbackSpy).toHaveBeenCalledTimes(2);
    expect(callbackSpy).toHaveBeenLastCalledWith({
      name: '12',
      nameLength: 1,
    });
  });

  it('does not infinitely recurse when setValue call is conditional', () => {
    const callbackSpy = jest.fn();
    let counter = 0;

    function App() {
      const { register, setValue, subscribe } = useForm<{
        name: string;
        nameLength: number;
      }>({
        defaultValues: {
          name: '',
          nameLength: 0,
        },
      });

      React.useEffect(() => {
        return subscribe({
          // Subscribe to entire form
          formState: {
            values: true,
          },
          callback: ({ name, values }) => {
            // Should be called twice: once from user typing and one from setValue
            callbackSpy(values);

            if (name === 'name') {
              // Only called once due to if statement
              setValue('nameLength', ++counter);
            }
          },
        });
      }, [setValue, subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name')} />
          <input aria-label="nameLength" {...register('nameLength')} />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: '1' },
    });

    expect(screen.getByLabelText('nameLength')).toHaveValue('1');
    expect(callbackSpy).toHaveBeenCalledTimes(2);
    expect(callbackSpy).toHaveBeenLastCalledWith({
      name: '1',
      nameLength: 1,
    });
  });

  it('does not infinitely recurse when setValue call is conditional', () => {
    const callbackSpy = jest.fn();

    function App() {
      const { register, setValue, subscribe } = useForm<{
        name: string;
        nameLength: number;
      }>({
        defaultValues: {
          name: '',
          nameLength: 0,
        },
      });

      React.useEffect(() => {
        return subscribe({
          // Subscribe to entire form
          formState: {
            values: true,
          },
          callback: ({ values }) => {
            callbackSpy(values);

            // No if-statement, but the second call sets the value to the current value {nameLength: 1}
            // and should not trigger the subscribe callback again
            setValue('nameLength', values.name.length);
          },
        });
      }, [setValue, subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name')} />
          <input aria-label="nameLength" {...register('nameLength')} />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: '1' },
    });

    expect(screen.getByLabelText('nameLength')).toHaveValue('1');
    expect(callbackSpy).toHaveBeenCalledTimes(2);
    expect(callbackSpy).toHaveBeenLastCalledWith({
      name: '1',
      nameLength: 1,
    });
  });

  it('works when calling reset within subscribe', () => {
    const callbackSpy = jest.fn();

    function App() {
      const { register, reset, subscribe } = useForm<{
        name: string;
        nameLength: number;
      }>({
        defaultValues: {
          name: '',
          nameLength: 0,
        },
      });

      React.useEffect(() => {
        return subscribe({
          name: 'name',
          formState: {
            values: true,
          },
          callback: ({ name, values }) => {
            callbackSpy(values);

            if (name === 'name' && values.nameLength === 0) {
              reset({ name: values.name, nameLength: values.name.length });
            }
          },
        });
      }, [reset, subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name')} />
          <input aria-label="nameLength" {...register('nameLength')} />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: '1' },
    });

    expect(screen.getByLabelText('nameLength')).toHaveValue('1');
    expect(callbackSpy).toHaveBeenCalledTimes(2);
    expect(callbackSpy).toHaveBeenLastCalledWith({
      name: '1',
      nameLength: 1,
    });
  });

  it('allows calling setValue with shouldDirty', () => {
    const callbackSpy = jest.fn();
    let dirtyFieldsSpy = null;

    function App() {
      const { register, setValue, subscribe } = useForm<{
        name: string;
        nameLength: number;
      }>({
        defaultValues: {
          name: '',
          nameLength: 0,
        },
      });

      React.useEffect(() => {
        return subscribe({
          name: 'name',
          formState: {
            values: true,
            dirtyFields: true,
          },
          callback: ({ name, values, dirtyFields }) => {
            callbackSpy(values);
            dirtyFieldsSpy = dirtyFields;

            if (name === 'name' && values.nameLength === 0) {
              setValue('nameLength', values.name.length, { shouldDirty: true });
            }
          },
        });
      }, [setValue, subscribe]);

      return (
        <form>
          <input aria-label="name" {...register('name')} />
          <input aria-label="nameLength" {...register('nameLength')} />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: '1' },
    });

    expect(dirtyFieldsSpy).toMatchObject({ name: true, nameLength: true });
  });

  it('invoke the values callback only once per setValue call', () => {
    const callbackFn = jest.fn();

    const App = () => {
      const { subscribe, setValue, register } = useForm({
        defaultValues: { weight: 0 },
      });
      register('weight');

      React.useEffect(
        () =>
          subscribe({
            formState: { values: true },
            callback: callbackFn,
          }),
        [subscribe],
      );

      return (
        <button type="button" onClick={() => setValue('weight', 100)}>
          set
        </button>
      );
    };

    render(<App />);

    act(() => {
      fireEvent.click(screen.getByRole('button'));
    });

    expect(callbackFn).toHaveBeenCalledTimes(1);
    expect(callbackFn).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'weight', values: { weight: 100 } }),
    );
  });
});
