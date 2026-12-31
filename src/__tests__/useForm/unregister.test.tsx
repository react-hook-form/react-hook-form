import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import type { Control } from '../../types';
import { useForm } from '../../useForm';
import { useFormState } from '../../useFormState';
import { useWatch } from '../../useWatch';
import noop from '../../utils/noop';

describe('unregister', () => {
  it('remove a field unmounted by a child with shouldUnregister without a root render', async () => {
    let methods: ReturnType<typeof useForm>;

    const Conditional = ({
      register,
    }: {
      register: ReturnType<typeof useForm>['register'];
    }) => {
      const [show, setShow] = React.useState(true);

      return (
        <>
          <button type="button" onClick={() => setShow(false)}>
            hide
          </button>
          {show && <input {...register('conditional')} defaultValue="x" />}
        </>
      );
    };

    const App = () => {
      methods = useForm({ shouldUnregister: true });

      return (
        <>
          <input {...methods.register('kept')} defaultValue="k" />
          <Conditional register={methods.register} />
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'hide' }));

    await waitFor(() => expect(methods.getValues()).toEqual({ kept: 'k' }));
  });

  afterEach(() => {
    jest.useRealTimers();
  });
  it('unregister an registered item', async () => {
    const { result } = renderHook(() => useForm<{ input: string }>());

    result.current.register('input');

    await act(async () => {
      await result.current.unregister('input');
    });

    expect(result.current.getValues()).toEqual({});
  });

  it('unregister an registered item with array name', async () => {
    const { result } = renderHook(() =>
      useForm<{
        input: string;
        input2: string;
      }>(),
    );

    result.current.register('input');
    result.current.register('input');
    result.current.register('input2');

    await act(async () => {
      await result.current.unregister(['input', 'input2']);
    });

    expect(result.current.getValues()).toEqual({});
  });

  it('clear native validation messages only for unregistered fields', async () => {
    const { result } = renderHook(() =>
      useForm({ shouldUseNativeValidation: true }),
    );
    const first = document.createElement('input');
    const last = document.createElement('input');

    result.current.register('first', { required: 'first required' }).ref(first);
    result.current.register('last', { required: 'last required' }).ref(last);

    await act(async () => {
      await result.current.trigger('first');
      await result.current.trigger('last');
    });

    expect(first.validationMessage).toBe('first required');

    act(() => result.current.unregister('first'));

    expect(first.checkValidity()).toBe(true);
    expect(last.validationMessage).toBe('last required');
  });

  it('unregister all inputs', async () => {
    const { result } = renderHook(() =>
      useForm<{
        input: string;
        input2: string;
      }>(),
    );

    result.current.register('input');
    result.current.register('input');
    result.current.register('input2');

    await act(async () => {
      await result.current.unregister();
    });

    expect(result.current.getValues()).toEqual({});
  });

  it('recompute isDirty after a field is unregistered and re-registered back to its default value (#13397)', async () => {
    let isDirty: boolean | null = null;

    const App = () => {
      const { register, watch, formState } = useForm({
        defaultValues: { showName: true, name: 'default' },
        shouldUnregister: true,
      });
      isDirty = formState.isDirty;
      const showName = watch('showName');

      return (
        <form>
          <input type="checkbox" {...register('showName')} />
          {showName && <input type="text" {...register('name')} />}
        </form>
      );
    };

    render(<App />);

    const checkbox = screen.getByRole('checkbox');

    fireEvent.click(checkbox);
    await waitFor(() => expect(isDirty).toBe(true));

    fireEvent.click(checkbox);
    await waitFor(() => expect(isDirty).toBe(false));
  });

  it('not update useFormState subscribers during render when a shouldUnregister field remounts', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(noop);

    const SaveButton = ({ control }: { control: Control<FormValues> }) => {
      const { isDirty } = useFormState({ control });

      return <button disabled={!isDirty}>save</button>;
    };

    type FormValues = { name: string; nickname: string };

    const App = () => {
      const [showNickname, setShowNickname] = React.useState(true);
      const { register, control } = useForm<FormValues>({
        defaultValues: { name: '', nickname: '' },
        shouldUnregister: true,
      });

      return (
        <form>
          <input {...register('name')} />
          {showNickname && <input {...register('nickname')} />}
          <button type="button" onClick={() => setShowNickname((v) => !v)}>
            toggle
          </button>
          <SaveButton control={control} />
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'save' })).toBeEnabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'save' })).toBeDisabled(),
    );

    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('recompute isDirty when a dirty field is unregistered', async () => {
    let isDirty: boolean | null = null;
    let dirtyFields: Record<string, unknown> = {};

    const App = () => {
      const [show, setShow] = React.useState(true);
      const { register, unregister, formState } = useForm({
        defaultValues: { firstName: 'bill', lastName: 'luo' },
      });

      isDirty = formState.isDirty;
      dirtyFields = formState.dirtyFields;

      return (
        <form>
          {show && <input {...register('firstName')} placeholder="firstName" />}
          <input {...register('lastName')} placeholder="lastName" />
          <button
            type="button"
            onClick={() => {
              unregister('firstName');
              setShow(false);
            }}
          >
            unregister
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: { value: 'changed' },
    });

    await waitFor(() => expect(isDirty).toBe(true));

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(dirtyFields).toEqual({}));
    expect(isDirty).toBe(false);
  });

  it('preserve isDirty when a dirty field is unregistered with keepDirty', async () => {
    let isDirty: boolean | null = null;
    let dirtyFields: Record<string, unknown> = {};

    const App = () => {
      const [show, setShow] = React.useState(true);
      const { register, unregister, formState } = useForm({
        defaultValues: { firstName: 'bill', lastName: 'luo' },
      });

      isDirty = formState.isDirty;
      dirtyFields = formState.dirtyFields;

      return (
        <form>
          {show && <input {...register('firstName')} placeholder="firstName" />}
          <input {...register('lastName')} placeholder="lastName" />
          <button
            type="button"
            onClick={() => {
              unregister('firstName', { keepDirty: true });
              setShow(false);
            }}
          >
            unregister
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: { value: 'changed' },
    });

    await waitFor(() => expect(isDirty).toBe(true));

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(dirtyFields).toEqual({ firstName: true }));
    expect(isDirty).toBe(true);
  });

  it('not flip isDirty to true when a field with no defaultValue is registered from useEffect', async () => {
    let isDirty: boolean | null = null;

    const App = () => {
      const {
        register,
        formState: { isDirty: isDirtyState },
      } = useForm<{ firstName: string; lastName: string }>();

      isDirty = isDirtyState;

      React.useEffect(() => {
        register('firstName');
        register('lastName');
      }, [register]);

      return <form />;
    };

    render(<App />);

    await waitFor(() => expect(isDirty).toBe(false));
  });

  it('cancel a pending delayError timer when the field is unregistered', async () => {
    jest.useFakeTimers();

    const message = 'too long.';

    const App = () => {
      const [show, setShow] = React.useState(true);
      const {
        register,
        formState: { errors },
      } = useForm<{ test: string }>({
        delayError: 500,
        mode: 'onChange',
        shouldUnregister: true,
      });

      return (
        <div>
          {show && <input {...register('test', { maxLength: 4 })} />}
          <button type="button" onClick={() => setShow(false)}>
            hide
          </button>
          {errors.test && <p>{message}</p>}
        </div>
      );
    };

    render(<App />);

    // Schedule a delayed error, then unmount the field before the delay elapses.
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '123456' },
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'hide' }));

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    // The field is gone, so this error would be impossible for a user to clear.
    expect(screen.queryByText(message)).not.toBeInTheDocument();

    jest.useRealTimers();
  });

  it('cancel pending delayError timers for nested fields when their parent is unregistered', async () => {
    jest.useFakeTimers();

    const message = 'too long.';

    const App = () => {
      const {
        register,
        unregister,
        formState: { errors },
      } = useForm<{ parent: { child: string } }>({
        delayError: 500,
        mode: 'onChange',
      });

      return (
        <div>
          <input {...register('parent.child', { maxLength: 4 })} />
          <button type="button" onClick={() => unregister('parent')}>
            unregister
          </button>
          {errors.parent?.child && <p>{message}</p>}
        </div>
      );
    };

    render(<App />);

    // Schedule a delayed error, then unregister the parent before the delay elapses.
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '123456' },
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'unregister' }));

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    expect(screen.queryByText(message)).not.toBeInTheDocument();

    jest.useRealTimers();
  });

  it('keep submitting a value retained by keepValue after a disabled field is unregistered', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const [show, setShow] = React.useState(true);
      const { register, unregister, handleSubmit } = useForm<{
        test: string;
        firstName: string;
      }>({
        defaultValues: { test: 'kept', firstName: 'bill' },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          {show && <input {...register('test', { disabled: true })} />}
          <input {...register('firstName')} />
          <button
            type="button"
            onClick={() => {
              setShow(false);
              unregister('test', { keepValue: true });
            }}
          >
            hide
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'hide' }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    });

    // The field is no longer registered, so it is no longer a disabled field
    // and handleSubmit must stop stripping the value keepValue retained.
    expect(onSubmit).toHaveBeenCalledWith(
      { test: 'kept', firstName: 'bill' },
      expect.any(Object),
    );
  });

  it('stop validating a field registered without a ref once it is unregistered with keepValue', async () => {
    const onValid = jest.fn();
    const onInvalid = jest.fn();

    const App = () => {
      const { register, unregister, handleSubmit } = useForm<{
        phone: string;
        firstName: string;
      }>({
        defaultValues: { phone: '', firstName: 'bill' },
      });

      const [show, setShow] = React.useState(true);

      show && register('phone', { required: true });

      return (
        <form onSubmit={handleSubmit(onValid, onInvalid)}>
          <button
            type="button"
            onClick={() => {
              setShow(false);
              unregister('phone', { keepValue: true });
            }}
          >
            unregister
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'unregister' }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    });

    expect(onInvalid).not.toHaveBeenCalled();
    expect(onValid).toHaveBeenCalledWith(
      { phone: '', firstName: 'bill' },
      expect.any(Object),
    );
  });

  it('recompute isValid and trigger without a field unregistered with keepValue', async () => {
    const { result } = renderHook(() =>
      useForm<{ phone: string }>({ defaultValues: { phone: '' } }),
    );

    expect(result.current.formState.isValid).toBe(false);

    act(() => {
      result.current.register('phone', { required: true });
    });

    await act(async () => {
      expect(await result.current.trigger()).toBe(false);
    });

    act(() => {
      result.current.unregister('phone', { keepValue: true });
    });

    await waitFor(() => expect(result.current.formState.isValid).toBe(true));

    await act(async () => {
      expect(await result.current.trigger()).toBe(true);
    });
    expect(result.current.getValues()).toEqual({ phone: '' });
  });

  it('validate the value kept by keepValue when the field is registered again', async () => {
    const { result } = renderHook(() =>
      useForm<{ phone: string }>({ defaultValues: { phone: '' } }),
    );

    act(() => {
      result.current.register('phone');
      result.current.setValue('phone', '12');
      result.current.unregister('phone', { keepValue: true });
      result.current.register('phone', { minLength: 3 });
    });

    await act(async () => {
      expect(await result.current.trigger('phone')).toBe(false);
    });
    expect(result.current.getValues('phone')).toBe('12');
    expect(result.current.formState.errors.phone?.type).toBe('minLength');
  });

  it('recompute isValidating after unregistering a field with a pending validation', async () => {
    let resolveValidate: (value: boolean) => void;

    const App = () => {
      const {
        register,
        unregister,
        formState: { isValidating, validatingFields },
      } = useForm<{ test: string }>({ mode: 'onChange' });

      return (
        <div>
          <input
            {...register('test', {
              validate: () =>
                new Promise<boolean>((resolve) => {
                  resolveValidate = resolve;
                }),
            })}
          />
          <p>status:{isValidating ? 'validating' : 'idle'}</p>
          <p>validatingFields:{Object.keys(validatingFields).join(',')}</p>
          <button type="button" onClick={() => unregister('test')}>
            unregister
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'x' },
    });

    await waitFor(() => screen.getByText('status:validating'));
    expect(screen.getByText('validatingFields:test')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'unregister' }));

    expect(screen.getByText('status:idle')).toBeInTheDocument();
    expect(screen.getByText('validatingFields:')).toBeInTheDocument();

    // the stale in-flight validator from before unregister finally settles
    await act(async () => {
      resolveValidate(true);
    });

    expect(screen.getByText('status:idle')).toBeInTheDocument();
    expect(screen.getByText('validatingFields:')).toBeInTheDocument();
  });

  it('keep isValidating when unregister is called with keepIsValidating option', async () => {
    let resolveValidate: (value: boolean) => void;

    const App = () => {
      const {
        register,
        unregister,
        formState: { isValidating, validatingFields },
      } = useForm<{ test: string }>({ mode: 'onChange' });

      return (
        <div>
          <input
            {...register('test', {
              validate: () =>
                new Promise<boolean>((resolve) => {
                  resolveValidate = resolve;
                }),
            })}
          />
          <p>status:{isValidating ? 'validating' : 'idle'}</p>
          <p>validatingFields:{Object.keys(validatingFields).join(',')}</p>
          <button
            type="button"
            onClick={() => unregister('test', { keepIsValidating: true })}
          >
            unregister
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'x' },
    });

    await waitFor(() => screen.getByText('status:validating'));

    fireEvent.click(screen.getByRole('button', { name: 'unregister' }));

    expect(screen.getByText('status:validating')).toBeInTheDocument();
    expect(screen.getByText('validatingFields:test')).toBeInTheDocument();

    await act(async () => {
      resolveValidate(true);
    });
  });

  describe('when a field is unregistered while it validates', () => {
    type FormValues = { company: string; owner: string };

    const setup = () => {
      const checks: Array<(valid: boolean) => void> = [];
      const check = () =>
        new Promise<boolean>((resolve) => {
          checks.push(resolve);
        });
      const validate = async () => {
        if (await check()) {
          return true;
        }
        return 'name is taken';
      };
      const resolver = async (values: FormValues) => {
        if (await check()) {
          return { values, errors: {} };
        }
        return {
          values: {},
          errors: { company: { type: 'validate', message: 'name is taken' } },
        };
      };

      return { checks, validate, resolver };
    };

    it.each([
      ['a validate rule', false],
      ['a resolver', true],
    ])(
      'not keep the error of a shouldUnregister field hidden while %s is pending',
      async (_, withResolver) => {
        const { checks, validate, resolver } = setup();
        const onValid = jest.fn();
        const onInvalid = jest.fn();

        const App = () => {
          const [show, setShow] = React.useState(true);
          const {
            register,
            handleSubmit,
            formState: { errors, isValid },
          } = useForm<FormValues>({
            mode: 'onChange',
            shouldUnregister: true,
            resolver: withResolver ? resolver : undefined,
          });

          return (
            <form onSubmit={handleSubmit(onValid, onInvalid)}>
              {show && (
                <input
                  {...register(
                    'company',
                    withResolver ? undefined : { validate },
                  )}
                />
              )}
              <p>error:{errors.company?.message}</p>
              <p>valid:{String(isValid)}</p>
              <button type="button" onClick={() => setShow(false)}>
                hide
              </button>
              <button>submit</button>
            </form>
          );
        };

        render(<App />);

        await act(async () => {
          checks.splice(0).forEach((resolve) => resolve(true));
        });

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'taken' },
        });

        expect(checks).toHaveLength(1);
        const [resolveStale] = checks.splice(0);

        fireEvent.click(screen.getByRole('button', { name: 'hide' }));

        await act(async () => {
          checks.splice(0).forEach((resolve) => resolve(true));
        });
        await act(async () => {
          resolveStale(false);
        });

        expect(screen.getByText('error:')).toBeInTheDocument();
        expect(screen.getByText('valid:true')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await act(async () => {
          checks.splice(0).forEach((resolve) => resolve(true));
        });

        expect(onInvalid).not.toHaveBeenCalled();
        expect(onValid).toHaveBeenCalledTimes(1);
      },
    );

    it.each([
      ['a validate rule', false],
      ['a resolver', true],
    ])(
      'not keep the error of a field unregistered while trigger runs %s',
      async (_, withResolver) => {
        const { checks, validate, resolver } = setup();
        const { result } = renderHook(() => {
          const form = useForm<FormValues>({
            resolver: withResolver ? resolver : undefined,
          });
          form.formState.errors;
          return form;
        });
        result.current.register(
          'company',
          withResolver ? undefined : { validate },
        );

        let pending!: Promise<boolean>;
        await act(async () => {
          pending = result.current.trigger('company');
        });
        act(() => {
          result.current.unregister('company');
        });
        await act(async () => {
          checks.splice(0).forEach((resolve) => resolve(false));
        });

        expect(await pending).toBe(true);
        expect(result.current.formState.errors).toEqual({});
      },
    );

    it.each([
      ['a validate rule', false],
      ['a resolver', true],
    ])(
      'not apply %s result to a field registered again under the same name while trigger runs',
      async (_, withResolver) => {
        const { checks, validate, resolver } = setup();
        const { result } = renderHook(() => {
          const form = useForm<FormValues>({
            resolver: withResolver ? resolver : undefined,
          });
          form.formState.errors;
          return form;
        });
        result.current.register(
          'company',
          withResolver ? undefined : { validate },
        );

        let pending!: Promise<boolean>;
        await act(async () => {
          pending = result.current.trigger('company');
        });
        const [resolveStale] = checks.splice(0);
        act(() => {
          result.current.unregister('company');
          result.current.register(
            'company',
            withResolver ? undefined : { validate },
          );
        });
        await act(async () => {
          resolveStale(false);
        });

        expect(await pending).toBe(true);
        expect(result.current.formState.errors).toEqual({});
      },
    );

    it.each([
      ['a validate rule', false],
      ['a resolver', true],
    ])(
      'not apply %s result from onChange to a field registered again under the same name',
      async (_, withResolver) => {
        const { checks, validate, resolver } = setup();

        const App = () => {
          const {
            register,
            unregister,
            formState: { errors },
          } = useForm<FormValues>({
            mode: 'onChange',
            resolver: withResolver ? resolver : undefined,
          });

          return (
            <form>
              <input
                {...register(
                  'company',
                  withResolver ? undefined : { validate },
                )}
              />
              <p>error:{errors.company?.message}</p>
              <button
                type="button"
                onClick={() => unregister('company', { keepValue: true })}
              >
                unregister
              </button>
            </form>
          );
        };

        render(<App />);

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'taken' },
        });

        expect(checks).toHaveLength(1);
        const [resolveStale] = checks.splice(0);

        fireEvent.click(screen.getByRole('button', { name: 'unregister' }));

        await act(async () => {
          checks.splice(0).forEach((resolve) => resolve(true));
        });
        await act(async () => {
          resolveStale(false);
        });

        expect(screen.getByText('error:')).toBeInTheDocument();
      },
    );

    it.each([
      ['a validate rule', false],
      ['a resolver', true],
    ])(
      'apply %s result to a field that remounts with its kept value',
      async (_, withResolver) => {
        const { checks, validate, resolver } = setup();

        const App = () => {
          const [show, setShow] = React.useState(true);
          const {
            register,
            formState: { errors },
          } = useForm<FormValues>({
            mode: 'onChange',
            resolver: withResolver ? resolver : undefined,
          });

          return (
            <form>
              {show && (
                <input
                  {...register(
                    'company',
                    withResolver ? undefined : { validate },
                  )}
                />
              )}
              <p>error:{errors.company?.message}</p>
              <button type="button" onClick={() => setShow(!show)}>
                toggle
              </button>
            </form>
          );
        };

        render(<App />);

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'taken' },
        });

        expect(checks).toHaveLength(1);
        const [resolvePending] = checks.splice(0);

        fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

        await act(async () => {
          resolvePending(false);
        });

        expect(screen.getByRole('textbox')).toHaveValue('taken');
        expect(screen.getByText('error:name is taken')).toBeInTheDocument();
        expect(checks).toHaveLength(0);
      },
    );

    it('call onValid when a field is unregistered while submit validates it', async () => {
      const { checks, validate } = setup();
      const onValid = jest.fn();
      const onInvalid = jest.fn();
      const { result } = renderHook(() => {
        const form = useForm<FormValues>();
        form.formState.errors;
        return form;
      });
      result.current.register('company', { validate });

      let submitting!: Promise<void>;
      await act(async () => {
        submitting = result.current.handleSubmit(onValid, onInvalid)();
      });
      act(() => {
        result.current.unregister('company');
      });
      await act(async () => {
        checks.splice(0).forEach((resolve) => resolve(false));
        await submitting;
      });

      expect(onInvalid).not.toHaveBeenCalled();
      expect(onValid).toHaveBeenCalledTimes(1);
      expect(result.current.formState.errors).toEqual({});
    });

    it('keep the error of a field that stays registered when another one is unregistered', async () => {
      const { checks, validate } = setup();
      const { result } = renderHook(() => {
        const form = useForm<FormValues>();
        form.formState.errors;
        return form;
      });
      result.current.register('company', { validate });
      result.current.register('owner', { validate });

      let pending!: Promise<boolean>;
      await act(async () => {
        pending = result.current.trigger();
      });
      act(() => {
        result.current.unregister('company');
      });
      await act(async () => {
        checks.splice(0).forEach((resolve) => resolve(false));
      });
      await act(async () => {
        checks.splice(0).forEach((resolve) => resolve(false));
      });

      expect(await pending).toBe(false);
      expect(result.current.formState.errors).toEqual({
        owner: expect.objectContaining({ message: 'name is taken' }),
      });
    });

    it('keep the error set before unregister with keepError when the validation settles', async () => {
      const { checks, validate } = setup();
      const { result } = renderHook(() => {
        const form = useForm<FormValues>();
        form.formState.errors;
        return form;
      });
      result.current.register('company', { validate });

      act(() => {
        result.current.setError('company', { message: 'server says no' });
      });

      let pending!: Promise<boolean>;
      await act(async () => {
        pending = result.current.trigger('company');
      });
      act(() => {
        result.current.unregister('company', { keepError: true });
      });
      await act(async () => {
        checks.splice(0).forEach((resolve) => resolve(false));
        await pending;
      });

      expect(result.current.formState.errors.company?.message).toBe(
        'server says no',
      );
    });

    it('keep the resolver error of a name that was never a registered field', async () => {
      const { result } = renderHook(() =>
        useForm<{ items: { name: string }[] }>({
          defaultValues: { items: [] },
          resolver: async () => ({
            values: {},
            errors: {
              items: { type: 'min', message: 'add an item' },
            },
          }),
        }),
      );

      await act(async () => {
        expect(await result.current.trigger('items')).toBe(false);
      });

      expect(result.current.getFieldState('items').error?.message).toBe(
        'add an item',
      );
    });

    it('not apply form-wide trigger resolver error to a field unregistered and registered again while pending', async () => {
      let resolveResolver!: () => void;
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({
          resolver: async () => {
            await new Promise<void>((resolve) => {
              resolveResolver = resolve;
            });

            return {
              values: {},
              errors: {
                company: { type: 'validate', message: 'name is taken' },
                owner: { type: 'validate', message: 'name is taken' },
              },
            };
          },
        });
        form.formState.errors;
        return form;
      });
      result.current.register('company');
      result.current.register('owner');

      let pending!: Promise<boolean>;
      await act(async () => {
        pending = result.current.trigger();
      });
      act(() => {
        result.current.unregister('company');
        result.current.register('company');
      });
      await act(async () => {
        resolveResolver();
      });

      expect(await pending).toBe(false);
      expect(result.current.formState.errors).toEqual({
        owner: expect.objectContaining({ message: 'name is taken' }),
      });
    });
  });

  it('keep the watched value of a mounted field unregistered with keepValue', async () => {
    const callback = jest.fn();

    const App = () => {
      const { control, register, subscribe, unregister } = useForm({
        defaultValues: { user: { name: 'bill' } },
      });
      const user = useWatch({ control, name: 'user' });

      React.useEffect(
        () => subscribe({ formState: { values: true }, callback }),
        [subscribe],
      );

      return (
        <>
          <input {...register('user.name')} />
          <p>{user.name}</p>
          <button onClick={() => unregister('user.name', { keepValue: true })}>
            unregister
          </button>
        </>
      );
    };

    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    expect(screen.getByText('bill')).toBeVisible();
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
