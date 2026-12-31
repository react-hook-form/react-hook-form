import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import { VALIDATION_MODE } from '../../constants';
import type {
  Control,
  FieldErrors,
  FieldPath,
  FieldValues,
  FormState,
  Resolver,
  UseFormGetFieldState,
} from '../../types';
import { useController } from '../../useController';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { FormProvider } from '../../useFormContext';
import { useFormState } from '../../useFormState';
import get from '../../utils/get';
import noop from '../../utils/noop';

describe('trigger', () => {
  afterEach(() => {
    jest.useRealTimers();
  });
  it('remove all errors before set new errors when trigger entire form', async () => {
    const Component = () => {
      const [show, setShow] = React.useState(true);
      const {
        register,
        unregister,
        trigger,
        formState: { errors },
      } = useForm<{
        test: string;
      }>();

      return (
        <div>
          {show && <input {...register('test', { required: true })} />}
          <button type={'button'} onClick={() => trigger()}>
            trigger
          </button>
          <button
            type={'button'}
            onClick={() => {
              setShow(false);
              unregister('test');
            }}
          >
            toggle
          </button>
          {errors.test && <span>error</span>}
        </div>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

    expect(await screen.findByText('error')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

    await waitFor(() =>
      expect(screen.queryByText('error')).not.toBeInTheDocument(),
    );
  });

  it('return empty errors when field is found and validation pass', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());
    const { errors } = result.current.formState;

    result.current.register('test');

    await act(async () => {
      await result.current.trigger('test');
    });

    await act(async () => {
      await expect(errors).toEqual({});
    });
  });

  it('update value when value is supplied', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());

    const { errors } = result.current.formState;

    result.current.register('test', { required: true });

    result.current.setValue('test', 'abc');

    await act(async () => {
      await result.current.trigger('test');
    });

    expect(errors).toEqual({});
  });

  it('trigger multiple fields validation', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string; test1: string }>({
        mode: VALIDATION_MODE.onChange,
      }),
    );

    result.current.formState.errors;

    result.current.register('test', { required: 'required' });
    result.current.register('test1', { required: 'required' });

    await act(async () => {
      await result.current.trigger(['test', 'test1']);
    });

    expect(result.current.formState.errors?.test?.message).toBe('required');
    expect(result.current.formState.errors?.test1?.message).toBe('required');
  });

  describe('with schema', () => {
    it('return the error with single field validation', async () => {
      const resolver = async (data: any) => {
        return {
          values: data,
          errors: {
            test: {
              type: 'test',
            },
          },
        };
      };

      const { result } = renderHook(() =>
        useForm<{ test: string }>({
          mode: VALIDATION_MODE.onChange,
          resolver,
        }),
      );

      result.current.formState.errors;

      result.current.register('test', { required: true });

      await act(async () => {
        await result.current.trigger('test');
      });
      expect(result.current.formState.errors).toEqual({
        test: { type: 'test' },
      });
    });

    it('return the status of the requested field with single field validation', async () => {
      const resolver = async (data: any) => {
        return {
          values: data,
          errors: {
            test2: {
              type: 'test',
            },
          },
        };
      };

      const { result } = renderHook(() =>
        useForm<{ test1: string; test2: string }>({
          mode: VALIDATION_MODE.onChange,
          resolver,
        }),
      );

      result.current.formState.errors;

      result.current.register('test1', { required: false });
      result.current.register('test2', { required: true });

      await act(async () =>
        expect(await result.current.trigger('test2')).toBeFalsy(),
      );

      expect(result.current.formState.errors).toEqual({
        test2: {
          type: 'test',
        },
      });
    });

    it('not trigger any error when schema validation result not found', async () => {
      const { result } = renderHook(() =>
        useForm<{ test: string; test1: string }>({
          mode: VALIDATION_MODE.onChange,
          resolver: async () => {
            return {
              values: {},
              errors: {
                test: {
                  type: 'test',
                },
              },
            };
          },
        }),
      );

      result.current.register('test', { required: true });

      await act(async () => {
        await result.current.trigger('test1');
      });

      expect(result.current.formState.errors).toEqual({});
    });

    it('keeps a schema-only error when a sibling field group is removed during validation', async () => {
      const { result } = renderHook(() =>
        useForm<{ profile: { email: string }; code: string }>({
          resolver: async () => ({
            values: {},
            errors: {
              profile: { type: 'required' },
              code: { type: 'validate' },
            },
          }),
        }),
      );
      result.current.register('profile.email');

      await act(async () => {
        const pending = result.current.trigger(['profile', 'code']);
        result.current.unregister('profile.email');
        expect(await pending).toBe(false);
      });

      expect(result.current.getErrors()).toEqual({
        code: { type: 'validate' },
      });
    });

    it('support array of fields for schema validation', async () => {
      const resolver = async (data: any) => {
        return {
          values: data,
          errors: {
            test1: {
              type: 'test1',
            },
            test: {
              type: 'test',
            },
          },
        };
      };

      const { result } = renderHook(() =>
        useForm<{ test: string; test1: string }>({
          mode: VALIDATION_MODE.onChange,
          resolver,
        }),
      );

      result.current.formState.errors;

      result.current.register('test', { required: true });

      await act(async () => {
        await result.current.trigger(['test', 'test1']);
      });

      expect(result.current.formState.errors).toEqual({
        test1: {
          type: 'test1',
        },
        test: {
          type: 'test',
        },
      });
    });

    it('return the status of the requested fields with array of fields for validation', async () => {
      const { result } = renderHook(() =>
        useForm<{ test1: string; test2: string; test3: string }>({
          mode: VALIDATION_MODE.onChange,
          resolver: async () => {
            return {
              values: {},
              errors: {
                test3: {
                  type: 'test',
                },
              },
            };
          },
        }),
      );

      const { errors } = result.current.formState;

      result.current.register('test1', { required: false });
      result.current.register('test2', { required: false });
      result.current.register('test3', { required: true });

      await act(async () => {
        await result.current.trigger(['test1', 'test2']);
      });

      await act(async () => {
        expect(errors).toEqual({});
      });

      await act(async () => {
        await result.current.trigger(['test3']);
      });

      await act(async () => {
        expect(result.current.formState.errors).toEqual({
          test3: {
            type: 'test',
          },
        });
      });
    });

    it('validate all fields when pass with undefined', async () => {
      const resolver = async (data: any) => {
        return {
          values: data,
          errors: {
            test1: {
              type: 'test1',
            },
            test: {
              type: 'test',
            },
          },
        };
      };

      const { result } = renderHook(() =>
        useForm<{ test1: string; test: string }>({
          mode: VALIDATION_MODE.onChange,
          resolver,
        }),
      );

      result.current.formState.errors;

      result.current.register('test', { required: true });
      result.current.register('test1', { required: true });

      await act(async () => {
        await result.current.trigger();
      });

      expect(result.current.formState.errors).toEqual({
        test1: {
          type: 'test1',
        },
        test: {
          type: 'test',
        },
      });
    });

    it('update isValid with validation result at form level', async () => {
      const App = () => {
        const {
          register,
          formState: { isValid },
          trigger,
        } = useForm<{ test: string; test1: string }>({
          defaultValues: {
            test: '',
          },
          resolver: async (data) => {
            if (data.test && data.test1) {
              return {
                errors: {},
                values: {},
              };
            } else {
              return {
                errors: {
                  test: {
                    message: 'test',
                    type: 'test',
                  },
                },
                values: {},
              };
            }
          },
        });

        return (
          <div>
            {isValid ? 'yes' : 'no'}
            <input {...register('test')} />
            <input {...register('test1')} />
            <button
              onClick={() => {
                trigger('test');
              }}
            >
              trigger1
            </button>
            <button
              onClick={() => {
                trigger('test1');
              }}
            >
              trigger2
            </button>
          </div>
        );
      };

      render(<App />);

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: {
          value: 'test',
        },
      });

      fireEvent.click(screen.getByRole('button', { name: 'trigger1' }));

      expect(await screen.findByText('no')).toBeVisible();

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: {
          value: 'test',
        },
      });

      fireEvent.click(screen.getByRole('button', { name: 'trigger2' }));

      expect(await screen.findByText('yes')).toBeVisible();
    });

    it('update isValid for the entire useForm scope', async () => {
      const InputA = () => {
        const { isValid } = useFormState({ name: 'name' });

        return <p>{isValid ? 'test: valid' : 'test: invalid'}</p>;
      };

      const InputB = () => {
        const { isValid } = useFormState({ name: 'email' });

        return <p>{isValid ? 'test1: valid' : 'test1: invalid'}</p>;
      };

      function App() {
        const methods = useForm({
          resolver: async (data) => {
            if (data.test && data.test1) {
              return {
                errors: {},
                values: {},
              };
            } else {
              return {
                errors: {
                  test: {
                    message: 'test',
                    type: 'test',
                  },
                },
                values: {},
              };
            }
          },
          mode: 'onChange',
        });

        return (
          <FormProvider {...methods}>
            <form>
              <input
                onChange={(e) =>
                  methods.setValue('test', e.target.value, {
                    shouldValidate: true,
                  })
                }
              />
              <InputA />
              <input
                onChange={(e) =>
                  methods.setValue('test1', e.target.value, {
                    shouldValidate: true,
                  })
                }
              />
              <InputB />
            </form>
          </FormProvider>
        );
      }

      render(<App />);

      expect(await screen.findByText('test: invalid')).toBeVisible();
      expect(screen.getByText('test1: invalid')).toBeVisible();

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: { value: 'test' },
      });

      expect(await screen.findByText('test: invalid')).toBeVisible();
      expect(screen.getByText('test1: invalid')).toBeVisible();

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: { value: 'test' },
      });

      expect(await screen.findByText('test: valid')).toBeVisible();
      expect(screen.getByText('test1: valid')).toBeVisible();
    });
  });

  it('return the status of the requested fields with array of fields for validation', async () => {
    const { result } = renderHook(() =>
      useForm<{ test1: string; test2: string; test3: string }>({
        mode: VALIDATION_MODE.onChange,
        resolver: async () => ({
          values: {},
          errors: {
            test3: { type: 'required', message: 'test3' },
          },
        }),
      }),
    );

    result.current.register('test1', { required: false });
    result.current.register('test2', { required: false });
    result.current.register('test3', { required: true });

    await act(async () =>
      expect(await result.current.trigger(['test1', 'test2'])).toBeTruthy(),
    );

    await act(async () =>
      expect(await result.current.trigger(['test3', 'test2'])).toBeFalsy(),
    );

    await act(async () =>
      expect(await result.current.trigger(['test3'])).toBeFalsy(),
    );

    await act(async () =>
      expect(await result.current.trigger(['test1'])).toBeTruthy(),
    );

    await act(async () => expect(await result.current.trigger()).toBeFalsy());
  });

  it('return true when field is found and validation pass', async () => {
    const App = () => {
      const {
        register,
        trigger,
        formState: { isValid },
      } = useForm();

      React.useEffect(() => {
        register('test');
      }, [register]);

      return (
        <div>
          <p>{isValid ? 'yes' : 'no'}</p>
          <button
            onClick={() => {
              trigger('test');
            }}
          >
            trigger
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('yes')).toBeVisible();
  });

  it('remove all errors before set new errors when trigger entire form', async () => {
    const Component = () => {
      const [show, setShow] = React.useState(true);
      const {
        register,
        trigger,
        formState: { errors },
      } = useForm<{
        test: string;
      }>({
        shouldUnregister: true,
      });

      return (
        <div>
          {show && <input {...register('test', { required: true })} />}
          <button type={'button'} onClick={() => trigger()}>
            trigger
          </button>
          <button type={'button'} onClick={() => setShow(false)}>
            toggle
          </button>
          {errors.test && <span>error</span>}
        </div>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

    expect(await screen.findByText('error')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

    await waitFor(() =>
      expect(screen.queryByText('error')).not.toBeInTheDocument(),
    );
  });

  it('focus on errored input with build in validation', async () => {
    const Component = () => {
      const { register, trigger } = useForm<{
        test: string;
      }>();

      return (
        <>
          <input
            {...register('test', { required: true })}
            placeholder={'test'}
          />
          <button onClick={() => trigger('test', { shouldFocus: true })}>
            trigger
          </button>
        </>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(document.activeElement).toEqual(
        screen.getByPlaceholderText('test'),
      );
    });
  });

  it('focus on errored input with schema validation', async () => {
    const Component = () => {
      const { register, trigger } = useForm<{
        test: string;
      }>({
        resolver: () => ({
          values: {},
          errors: {
            test: {
              type: 'test',
            },
          },
        }),
      });

      return (
        <>
          <input {...register('test')} placeholder={'test'} />
          <button onClick={() => trigger('test', { shouldFocus: true })}>
            trigger
          </button>
        </>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(document.activeElement).toEqual(
        screen.getByPlaceholderText('test'),
      );
    });
  });

  it('focus on first errored input', async () => {
    const Component = () => {
      const { register, trigger } = useForm<{
        test: string;
        test2: string;
      }>();

      return (
        <>
          <input
            {...register('test', { required: true })}
            placeholder={'test'}
          />
          <input
            {...register('test2', { required: true })}
            placeholder={'test2'}
          />
          <button onClick={() => trigger(undefined, { shouldFocus: true })}>
            trigger
          </button>
        </>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(document.activeElement).toEqual(
        screen.getByPlaceholderText('test'),
      );
    });
  });

  it('mark the targeted field as touched when shouldTouch is true', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string }>({ defaultValues: { test: '' } }),
    );

    result.current.register('test', { required: true });

    expect(result.current.formState.touchedFields.test).toBeUndefined();

    await act(async () => {
      await result.current.trigger('test', { shouldTouch: true });
    });

    expect(result.current.formState.touchedFields.test).toEqual(true);
  });

  it('mark all triggered fields as touched when shouldTouch is true with an array of names', async () => {
    const { result } = renderHook(() =>
      useForm<{ test1: string; test2: string; test3: string }>({
        defaultValues: { test1: '', test2: '', test3: '' },
      }),
    );

    result.current.register('test1');
    result.current.register('test2');
    result.current.register('test3');
    result.current.formState.touchedFields;

    await act(async () => {
      await result.current.trigger(['test1', 'test2'], { shouldTouch: true });
    });

    expect(result.current.formState.touchedFields.test1).toEqual(true);
    expect(result.current.formState.touchedFields.test2).toEqual(true);
    expect(result.current.formState.touchedFields.test3).toBeUndefined();
  });

  it.each(['resetField', 'unregister'] as const)(
    'keeps a field untouched after %s during a pending trigger with shouldTouch',
    async (clearField) => {
      let finishValidation!: (valid: boolean) => void;
      const validation = new Promise<boolean>((resolve) => {
        finishValidation = resolve;
      });
      const validate = jest.fn(() => validation);
      const { result } = renderHook(() =>
        useForm({ defaultValues: { first: 'a', second: 'b' } }),
      );

      result.current.register('first', { validate });
      result.current.register('second');
      expect(result.current.formState.touchedFields).toEqual({});

      await act(async () => {
        const pending = result.current.trigger(['first', 'second'], {
          shouldTouch: true,
        });
        expect(validate).toHaveBeenCalledTimes(1);
        result.current[clearField]('first');
        finishValidation(true);
        await pending;
      });

      expect(result.current.formState.touchedFields).toEqual({ second: true });
    },
  );

  it('mark the nested fields as touched when shouldTouch is true with a parent name', async () => {
    const { result } = renderHook(() =>
      useForm<{ address: { street: string; city: string } }>({
        defaultValues: { address: { street: '', city: '' } },
      }),
    );

    result.current.register('address.street');
    result.current.register('address.city');
    result.current.formState.touchedFields;

    await act(async () => {
      await result.current.trigger('address', { shouldTouch: true });
    });

    expect(result.current.formState.touchedFields.address).toEqual({
      street: true,
      city: true,
    });
  });

  it('mark names that are Object.prototype members as touched when shouldTouch is true', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { valueOf: '', hasOwnProperty: '' } }),
    );

    result.current.formState.touchedFields;

    await act(async () => {
      await result.current.trigger(['valueOf', 'hasOwnProperty'], {
        shouldTouch: true,
      });
    });

    expect(result.current.formState.touchedFields).toEqual({
      valueOf: true,
      hasOwnProperty: true,
    });
  });

  it('mark every mounted field as touched when shouldTouch is true and no name is provided', async () => {
    const { result } = renderHook(() =>
      useForm<{ test1: string; test2: string }>({
        defaultValues: { test1: '', test2: '' },
      }),
    );

    result.current.register('test1');
    result.current.register('test2');
    result.current.formState.touchedFields;

    await act(async () => {
      await result.current.trigger(undefined, { shouldTouch: true });
    });

    expect(result.current.formState.touchedFields.test1).toEqual(true);
    expect(result.current.formState.touchedFields.test2).toEqual(true);
  });

  it('mark the field as touched when shouldTouch is true with schema validation', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string }>({
        defaultValues: { test: '' },
        resolver: async (values) => ({ values, errors: {} }),
      }),
    );

    result.current.register('test');
    result.current.formState.touchedFields;

    await act(async () => {
      await result.current.trigger('test', { shouldTouch: true });
    });

    expect(result.current.formState.touchedFields.test).toEqual(true);
  });

  it('not overwrite a field array touchedFields entry with true when shouldTouch is true and no name is given', async () => {
    type FormValues = { test: { value: string }[] };

    // An empty array means `_names.mount` only holds the array's own name
    // (from useFieldArray's `rules` registration) and no leaf field --
    // nothing to incidentally rebuild the array shape afterwards, so this
    // pins the corruption regardless of Set iteration order.
    const { result } = renderHook(() => {
      const form = useForm<FormValues>({ defaultValues: { test: [] } });
      const fieldArray = useFieldArray({
        control: form.control,
        name: 'test',
        rules: { minLength: 1 },
      });
      return { form, fieldArray };
    });

    result.current.form.formState.touchedFields;

    await act(async () => {
      await result.current.form.trigger(undefined, { shouldTouch: true });
    });

    // `test` is a field array container -- its touchedFields entry has to
    // stay array-shaped (or unset) so `_setFieldArray` can keep shifting it
    // on append/remove. It must never be clobbered into the boolean `true`.
    expect(result.current.form.formState.touchedFields.test).not.toBe(true);
  });

  it('mark each field array item as touched when shouldTouch is true and no name is given', async () => {
    type FormValues = { test: { value: string }[] };

    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
      });
      const fieldArray = useFieldArray({
        control: form.control,
        name: 'test',
        rules: { minLength: 1 },
      });
      return { form, fieldArray };
    });

    result.current.form.register('test.0.value');
    result.current.form.register('test.1.value');
    result.current.form.formState.touchedFields;

    await act(async () => {
      await result.current.form.trigger(undefined, { shouldTouch: true });
    });

    expect(result.current.form.formState.touchedFields.test).not.toBe(true);
    expect(result.current.form.formState.touchedFields.test?.[0]?.value).toBe(
      true,
    );
    expect(result.current.form.formState.touchedFields.test?.[1]?.value).toBe(
      true,
    );
  });

  it('not overwrite a field array touchedFields entry with true when shouldTouch is true and the array name is passed directly', async () => {
    type FormValues = { test: { value: string }[] };

    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { test: [{ value: 'a' }] },
      });
      const fieldArray = useFieldArray({
        control: form.control,
        name: 'test',
        rules: { minLength: 1 },
      });
      return { form, fieldArray };
    });

    result.current.form.register('test.0.value');
    result.current.form.formState.touchedFields;

    await act(async () => {
      await result.current.form.trigger('test', { shouldTouch: true });
    });

    expect(result.current.form.formState.touchedFields.test).not.toBe(true);
    expect(result.current.form.formState.touchedFields.test?.[0]?.value).toBe(
      true,
    );
  });

  it('mark the fields of a field array row as touched when shouldTouch is true with a row name', async () => {
    type FormValues = { test: { value: string }[] };

    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
      });
      const fieldArray = useFieldArray({
        control: form.control,
        name: 'test',
      });
      return { form, fieldArray };
    });

    result.current.form.register('test.0.value');
    result.current.form.register('test.1.value');
    result.current.form.formState.touchedFields;

    await act(async () => {
      await result.current.form.trigger('test.1', { shouldTouch: true });
    });

    expect(result.current.form.formState.touchedFields.test?.[1]).toEqual({
      value: true,
    });
  });

  it('not mark the field as touched when shouldTouch is not supplied', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string }>({ defaultValues: { test: '' } }),
    );

    result.current.register('test', { required: true });

    await act(async () => {
      await result.current.trigger('test');
    });

    expect(result.current.formState.touchedFields.test).toBeUndefined();
  });

  it('return isValid for the entire form', async () => {
    const App = () => {
      const [isValid, setIsValid] = React.useState(true);
      const { register, trigger, formState } = useForm();

      formState.isValid;

      return (
        <div>
          <input
            {...register('firstName', { required: true })}
            placeholder={'firstName'}
          />
          <input
            {...register('lastName', { required: true })}
            placeholder={'lastName'}
          />
          <button
            onClick={async () => {
              setIsValid(await trigger());
            }}
          >
            trigger
          </button>
          <p>{isValid ? 'true' : 'false'}</p>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('false')).toBeVisible();

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: {
        value: '1234',
      },
    });
    fireEvent.change(screen.getByPlaceholderText('lastName'), {
      target: {
        value: '1234',
      },
    });

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('true')).toBeVisible();
  });

  it('return correct valid state when trigger the entire form with build in validation', async () => {
    let isValid;

    function App() {
      const { register, trigger } = useForm();

      const onTrigger = async () => {
        isValid = await trigger();
      };

      return (
        <form>
          <input
            {...register('firstName', { required: true })}
            placeholder="First name"
          />
          <input
            {...register('last.name', { required: true })}
            placeholder="Last name"
          />

          <input type="button" onClick={onTrigger} value="trigger" />
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(isValid).toBeFalsy();
  });

  it('be able to trigger an object of fields', async () => {
    let isValid;

    function App() {
      const {
        register,
        trigger,
        formState: { errors },
      } = useForm({
        defaultValues: {
          test: {
            firstName: '',
            lastName: '',
          },
        },
      });

      const onTrigger = async () => {
        isValid = await trigger('test');
      };

      return (
        <form>
          <input
            {...register('test.firstName', { required: true })}
            placeholder="First name"
          />
          {errors?.test?.firstName && <p>firstName</p>}

          <input
            {...register('test.lastName', { required: true })}
            placeholder="Last name"
          />
          {errors?.test?.lastName && <p>lastName</p>}

          <input type="button" onClick={onTrigger} value="trigger" />
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(isValid).toBeFalsy();

    expect(await screen.findByText('firstName')).toBeVisible();
    expect(screen.getByText('lastName')).toBeVisible();
  });

  it('only trigger render on targeted input', async () => {
    type FormValue = {
      x: string;
      y: string;
    };

    function Input({
      name,
      control,
    }: {
      name: FieldPath<FormValue>;
      control: Control<FormValue>;
    }) {
      const renderCount = React.useRef(0);
      renderCount.current += 1;

      const {
        fieldState: { error },
      } = useController({
        name,
        control,
        rules: {
          required: true,
        },
      });

      return (
        <p data-testid={name} data-error={!!error}>
          {renderCount.current}
        </p>
      );
    }

    function App() {
      const { handleSubmit, control, trigger } = useForm<FormValue>();
      const onSubmit = noop;

      return (
        <div>
          <form onSubmit={handleSubmit(onSubmit)}>
            <Input name="x" control={control} />
            <Input name="y" control={control} />

            <button type="button" onClick={() => trigger('x')}>
              Trigger Validation on X
            </button>
          </form>
        </div>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(screen.getByTestId('x')).toHaveAttribute('data-error', 'true'),
    );
    expect(Number(screen.getByTestId('x').textContent)).toBe(
      Number(screen.getByTestId('y').textContent) + 1,
    );
  });

  it('skip additional validation when input validation already failed', async () => {
    let count = 0;

    const App = () => {
      const {
        register,
        trigger,
        formState: { isValid },
      } = useForm({
        mode: 'onChange',
      });
      const validate = () => {
        count++;
        return false;
      };

      return (
        <form>
          <p>{isValid ? 'valid' : 'invalid'}</p>
          <input
            {...register('test', {
              validate,
            })}
          />
          <button onClick={() => trigger('test')} type={'button'}>
            submit
          </button>
        </form>
      );
    };

    render(<App />);

    expect(await screen.findByText('invalid')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(count).toEqual(2);
  });

  it('update validatingFields form states correctly when trigger() called', async () => {
    jest.useFakeTimers();

    let formState = {} as FormState<FieldValues>;
    let getFieldState = {} as UseFormGetFieldState<FieldValues>;
    const App = () => {
      const {
        register,
        trigger,
        formState: tmpFormState,
        getFieldState: tmpGetFieldState,
      } = useForm({ mode: 'onBlur' });
      getFieldState = tmpGetFieldState;
      formState = tmpFormState;
      formState.isValidating;
      formState.validatingFields;

      return (
        <div>
          <form>
            <input
              {...register('test1', {
                validate: async () => {
                  return new Promise((resolve) => {
                    setTimeout(() => {
                      resolve(true);
                    }, 1000);
                  });
                },
              })}
              placeholder="async"
            />
            <input
              {...register('test2.sub', {
                validate: async () => {
                  return new Promise((resolve) => {
                    setTimeout(() => {
                      resolve(true);
                    }, 1000);
                  });
                },
              })}
              placeholder="asyncSub"
            />
            <button
              data-testid="trigger-button"
              type="button"
              onClick={() => {
                trigger();
              }}
            >
              trigger
            </button>
          </form>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /trigger/i }));
    });

    await waitFor(() => {
      expect(formState.isValidating).toBe(true);
      expect(getFieldState('test1').isValidating).toBe(true);
    });

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(formState.isValidating).toBe(true);
      expect(getFieldState('test2.sub').isValidating).toBe(true);
      expect(formState.validatingFields).toStrictEqual({
        test2: { sub: true },
      });
    });

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(formState.isValidating).toBe(false);
      expect(getFieldState('test1').isValidating).toBe(false);
      expect(getFieldState('test2.sub').isValidating).toBe(false);
      expect(formState.validatingFields).toStrictEqual({});
    });
  });

  it('put resolver field-array root errors under root - issue #13104', async () => {
    type FormValues = { items: { name: string }[] };

    const resolver: Resolver<FormValues> = async (values) => {
      if (!values.items || values.items.length < 1) {
        return {
          values: {},
          errors: {
            items: {
              type: 'min',
              message: 'at_least_1_item',
            },
          },
        };
      }

      return { values, errors: {} };
    };

    let triggerErrors: FieldErrors<FormValues> | undefined;

    const App = () => {
      const {
        control,
        trigger,
        formState: { errors },
      } = useForm<FormValues>({
        defaultValues: { items: [] },
        resolver,
      });

      useFieldArray({ control, name: 'items' });
      triggerErrors = errors;

      return (
        <button type="button" onClick={() => trigger('items')}>
          trigger
        </button>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /trigger/i }));
    });

    await waitFor(() => {
      expect(triggerErrors?.items?.root?.message).toBe('at_least_1_item');
    });
  });

  it('preserve an already nested resolver field-array root error on trigger', async () => {
    type FormValues = { items: { name: string }[] };
    const resolverErrors: FieldErrors<FormValues> = {
      items: { root: { type: 'min', message: 'at_least_2_items' } },
    };
    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { items: [{ name: 'test' }] },
        resolver: async () => ({ values: {}, errors: resolverErrors }),
      });
      useFieldArray({ control: form.control, name: 'items' });
      form.register('items.0.name');
      return { ...form, errors: form.formState.errors };
    });

    await act(async () => {
      await result.current.trigger();
    });
    expect(result.current.errors.items?.root?.message).toBe('at_least_2_items');

    await act(async () => {
      await result.current.trigger(['items', 'items.0.name']);
    });
    expect(result.current.errors.items?.root?.message).toBe('at_least_2_items');
  });

  it('put resolver field-array root errors under root next to item errors', async () => {
    type FormValues = {
      title: string;
      items: { name: string }[];
      itemsNote: string;
    };
    const resolver = jest.fn<
      ReturnType<Resolver<FormValues>>,
      Parameters<Resolver<FormValues>>
    >(async (_values, _context, { names = [] }) => {
      const itemErrors = { 0: { name: { type: 'min', message: 'name' } } };
      const rootError = { type: 'min', message: 'at_least_2_items' };

      return {
        values: {},
        errors: {
          items: names.some((name) => name.startsWith('items.'))
            ? { ...itemErrors, root: rootError }
            : { ...itemErrors, ...rootError },
        } as FieldErrors<FormValues>,
      };
    });
    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { title: '', items: [{ name: '' }], itemsNote: '' },
        resolver,
      });
      useFieldArray({ control: form.control, name: 'items' });
      form.register('title');
      form.register('items', { minLength: 2 });
      form.register('items.0.name');
      form.register('itemsNote');
      return { ...form, errors: form.formState.errors };
    });

    const expectBothErrors = () => {
      expect(
        get(resolver.mock.lastCall?.[2].fields, 'items.0.name')?.name,
      ).toBe('items.0.name');
      expect(resolver.mock.lastCall?.[2].names).toEqual([
        'items',
        'items.0.name',
      ]);
      expect(result.current.errors.items?.root?.message).toBe(
        'at_least_2_items',
      );
      expect(result.current.errors.items?.[0]?.name?.message).toBe('name');
    };

    await act(async () => {
      await result.current.trigger('items');
    });
    expectBothErrors();

    await act(async () => {
      await result.current.trigger(['items', 'items.0.name']);
    });
    expectBothErrors();

    await act(async () => {
      await result.current.trigger(['items.0.name', 'items']);
    });
    expectBothErrors();

    await act(async () => {
      await result.current.trigger('title');
    });
    expect(resolver.mock.lastCall?.[2].names).toEqual(['title']);
  });

  it('clear resolver field-array row errors when only a root error remains', async () => {
    type FormValues = { items: { share: number }[] };

    const resolver: Resolver<FormValues> = async ({ items }) => ({
      values: {},
      errors: {
        items: items.some(({ share }) => Number.isNaN(share))
          ? items.map(({ share }) =>
              Number.isNaN(share)
                ? { share: { type: 'type', message: 'Enter a number' } }
                : undefined,
            )
          : { root: { type: 'custom', message: 'Must add up to 100' } },
      },
    });

    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { items: [{ share: 50 }, { share: NaN }] },
        resolver,
      });
      useFieldArray({ control: form.control, name: 'items' });
      form.register('items.0.share');
      form.register('items.1.share');
      return { ...form, errors: form.formState.errors };
    });

    await act(async () => {
      await result.current.trigger('items');
    });
    expect(result.current.errors.items?.[1]?.share?.message).toBe(
      'Enter a number',
    );

    await act(async () => {
      result.current.setValue('items.1.share', 30);
      await result.current.trigger('items');
    });
    expect(result.current.errors.items?.root?.message).toBe(
      'Must add up to 100',
    );
    expect(result.current.errors.items?.[1]).toBeUndefined();
  });

  it('preserve resolver nested field-array item errors on trigger', async () => {
    type FormValues = { items: { name: string }[] };

    const nestedItemErrors: FieldErrors<FormValues> = {
      items: [
        {
          name: {
            type: 'required',
            message: 'name_required',
          },
        },
      ],
    };

    const resolver: Resolver<FormValues> = async () => ({
      values: {},
      errors: nestedItemErrors,
    });

    let triggerErrors: FieldErrors<FormValues> | undefined;

    const App = () => {
      const {
        control,
        trigger,
        formState: { errors },
      } = useForm<FormValues>({
        defaultValues: { items: [{ name: '' }] },
        resolver,
      });

      useFieldArray({ control, name: 'items' });
      triggerErrors = errors;

      return (
        <button type="button" onClick={() => trigger('items')}>
          trigger
        </button>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /trigger/i }));
    });

    await waitFor(() => {
      expect(triggerErrors?.items?.[0]?.name?.message).toBe('name_required');
      expect(triggerErrors?.items?.root).toBeUndefined();
    });
  });

  it('not set a parent error when only nested resolver errors exist', async () => {
    type FormValues = {
      test: string;
    };

    let triggerErrors: FieldErrors<FormValues> | undefined;

    const resolver: Resolver<FormValues> = async () => ({
      values: {},
      errors: {
        test: {
          nested: {
            type: 'nested',
            message: 'nested bad',
          },
        },
      } as never,
    });

    const App = () => {
      const {
        register,
        formState: { errors },
      } = useForm<FormValues>({ mode: VALIDATION_MODE.onChange, resolver });

      triggerErrors = errors;

      return <input {...register('test')} />;
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'hello' },
      });
    });

    await waitFor(() => {
      expect(triggerErrors?.test).toBeUndefined();
    });
  });

  it('not set a parent error when trigger targets a field with only nested resolver errors', async () => {
    type FormValues = {
      test: string;
    };

    let triggerErrors: FieldErrors<FormValues> | undefined;

    const resolver: Resolver<FormValues> = async () => ({
      values: {},
      errors: {
        test: {
          nested: {
            type: 'nested',
            message: 'nested bad',
          },
        },
      } as never,
    });

    const App = () => {
      const {
        register,
        trigger,
        formState: { errors },
      } = useForm<FormValues>({ resolver });

      triggerErrors = errors;

      return (
        <>
          <input {...register('test')} />
          <button type="button" onClick={() => trigger('test')}>
            trigger
          </button>
        </>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /trigger/i }));
    });

    await waitFor(() => {
      expect(triggerErrors?.test).toBeUndefined();
    });
  });

  it('keep registered nested resolver errors when trigger targets their parent', async () => {
    type FormValues = {
      address: {
        street: string;
      };
    };

    let triggerErrors: FieldErrors<FormValues> | undefined;
    let triggerResult: boolean | undefined;

    const resolver: Resolver<FormValues> = async () => ({
      values: {},
      errors: {
        address: {
          street: {
            type: 'required',
            message: 'street_required',
          },
        },
      },
    });

    const App = () => {
      const {
        register,
        trigger,
        formState: { errors },
      } = useForm<FormValues>({ resolver });

      triggerErrors = errors;

      return (
        <>
          <input {...register('address.street')} />
          <button
            type="button"
            onClick={async () => {
              triggerResult = await trigger('address');
            }}
          >
            trigger
          </button>
        </>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /trigger/i }));
    });

    await waitFor(() => {
      expect(triggerResult).toBe(false);
    });

    expect(triggerErrors?.address?.street?.message).toBe('street_required');
  });

  it('not resurrect a nested delayed error after trigger() validates the parent clean', async () => {
    jest.useFakeTimers();

    let resolverErrors: Record<string, unknown> = {};

    const App = () => {
      const {
        register,
        trigger,
        formState: { errors },
      } = useForm<{ parent: { child: string } }>({
        defaultValues: { parent: { child: '' } },
        mode: 'onChange',
        delayError: 500,
        resolver: async () => ({ values: {}, errors: resolverErrors as never }),
      });

      return (
        <div>
          <input {...register('parent.child')} />
          <p>{`error:${
            errors?.parent?.child ? errors.parent.child.message : 'none'
          }`}</p>
          <button type="button" onClick={() => void trigger('parent')}>
            trigger-parent
          </button>
        </div>
      );
    };

    render(<App />);

    // the child becomes invalid, so its error is scheduled behind delayError
    // instead of being written to form state straight away
    resolverErrors = {
      parent: { child: { type: 'manual', message: 'bad child' } },
    };
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'x' },
      });
    });
    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');

    // the resolver now reports the form clean, and trigger() validates the
    // parent, unsetting the whole parent subtree from errors
    resolverErrors = {};
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'trigger-parent' }));
    });
    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');

    // the nested timer scheduled before that validation is still pending
    await act(async () => {
      jest.advanceTimersByTime(600);
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');

    jest.useRealTimers();
  });

  it('should set nested resolver errors when trigger targets an object value', async () => {
    type FormValues = {
      price: { max: number };
    };

    const { result } = renderHook(() => {
      const form = useForm<FormValues>({
        defaultValues: { price: { max: 0 } },
        resolver: async () => ({
          values: {},
          errors: {
            price: { max: { type: 'custom', message: 'max too low' } },
          },
        }),
      });
      form.formState.errors;
      useController({ control: form.control, name: 'price' });
      return form;
    });

    await act(async () => {
      expect(await result.current.trigger('price')).toBe(false);
    });

    expect(result.current.formState.errors.price?.max?.message).toBe(
      'max too low',
    );
  });

  it('should set a nested resolver error when the parent value is null', async () => {
    const { result } = renderHook(() =>
      useForm<{ user: { name: string } | null }>({
        defaultValues: { user: { name: 'bill' } },
        resolver: async () => ({
          values: {},
          errors: { user: { name: { type: 'required', message: 'required' } } },
        }),
      }),
    );

    result.current.formState.errors;
    result.current.register('user.name');

    await act(async () => {
      result.current.setValue('user', null);
      await result.current.trigger('user');
    });

    expect(result.current.formState.errors.user).toEqual({
      name: { type: 'required', message: 'required' },
    });
  });
});
