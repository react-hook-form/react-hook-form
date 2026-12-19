import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { Controller } from '../../controller';
import { createFormControl } from '../../logic/createFormControl';
import type { Control, FieldErrors, ResolverResult } from '../../types';
import type { Resolver } from '../../types';
import { useController } from '../../useController';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { FormProvider, useFormContext } from '../../useFormContext';
import { useFormState } from '../../useFormState';
import noop from '../../utils/noop';
import sleep from '../../utils/sleep';

describe('resolver', () => {
  it('disables and re-enables overlapping object controls without corrupting their values', async () => {
    type FormValues = {
      requester: { name: string };
    };
    const onSubmit = jest.fn();
    const App = () => {
      const [disabled, setDisabled] = React.useState(false);
      const {
        control,
        handleSubmit,
        formState: { isValid },
      } = useForm<FormValues>({
        defaultValues: { requester: { name: 'Saved requester' } },
        disabled,
        resolver: (values) => ({ values, errors: {} }),
      });
      useController({ control, name: 'requester' });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <p>{isValid ? 'Ready' : 'Checking'}</p>
          <Controller
            control={control}
            name="requester.name"
            render={({ field }) => (
              <input {...field} aria-label="Requester name" />
            )}
          />
          <button type="button" onClick={() => setDisabled((value) => !value)}>
            {disabled ? 'Enable form' : 'Disable form'}
          </button>
          <button type="submit">Save</button>
        </form>
      );
    };

    render(<App />);
    await screen.findByText('Ready');

    fireEvent.click(screen.getByRole('button', { name: 'Disable form' }));
    expect(
      screen.getByRole('textbox', { name: 'Requester name' }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Enable form' }));
    expect(
      screen.getByRole('textbox', { name: 'Requester name' }),
    ).toBeEnabled();
    expect(screen.getByRole('textbox', { name: 'Requester name' })).toHaveValue(
      'Saved requester',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        { requester: { name: 'Saved requester' } },
        expect.anything(),
      ),
    );
  });

  it('not update useFormState subscribers while Controller is rendering after reset', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(noop);

    const FieldLabel = ({ name }: { name: string }) => {
      const { getFieldState } = useFormContext();
      const formState = useFormState({ name });
      const { error } = getFieldState(name, formState);

      return <label data-error={!!error}>Username</label>;
    };

    const App = ({ username }: { username?: string }) => {
      const form = useForm<{ username: string }>({
        defaultValues: { username: '' },
        resolver: async (values) => ({ values, errors: {} }),
      });

      React.useEffect(() => {
        if (username) {
          form.reset({ username });
        }
      }, [form, username]);

      const isValid = form.formState.isValid;

      return (
        <FormProvider {...form}>
          <Controller
            control={form.control}
            name="username"
            render={({ field }) => (
              <div>
                <FieldLabel name="username" />
                <input {...field} />
                <span>{String(isValid)}</span>
              </div>
            )}
          />
        </FormProvider>
      );
    };

    const { rerender } = render(<App />);

    rerender(<App username="jane" />);

    await waitFor(() =>
      expect(screen.getByRole('textbox')).toHaveValue('jane'),
    );

    expect(
      consoleError.mock.calls.some((call) =>
        call[0]?.toString().includes('Cannot update a component'),
      ),
    ).toBe(false);

    consoleError.mockRestore();
  });

  it('update context within the resolver', async () => {
    type FormValues = {
      test: string;
    };

    const App = () => {
      const [test, setTest] = React.useState('');
      const [data, setData] = React.useState({});
      const { handleSubmit } = useForm<FormValues>({
        resolver: (_, context) => {
          return {
            errors: {},
            values: context as FormValues,
          };
        },
        context: {
          test,
        },
      });

      return (
        <>
          <input
            value={test}
            onChange={(e) => {
              setTest(e.target.value);
            }}
          />
          <button onClick={handleSubmit((data) => setData(data))}>Test</button>
          <p>{JSON.stringify(data)}</p>
        </>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'test' },
    });
    fireEvent.click(screen.getByRole('button'));

    expect(
      await screen.findByText('{"test":"test"}', undefined, { timeout: 3000 }),
    ).toBeVisible();
  });

  it('support resolver schema switching', async () => {
    type FormValues = {
      test: string;
    };

    const fakeResolver =
      (schema: boolean): Resolver<FormValues> =>
      async (): Promise<ResolverResult<FormValues>> => {
        if (schema) {
          return {
            values: { test: 'ok' },
            errors: {},
          };
        }

        return {
          values: {},
          errors: {
            test: {
              type: 'test',
              message: 'wrong',
            },
          },
        };
      };

    type AppProps = {
      fakeResolver: typeof fakeResolver;
    };

    const App = ({ fakeResolver }: AppProps) => {
      const [schema, setSchema] = React.useState(false);
      const [submit, setSubmit] = React.useState(false);
      const {
        register,
        handleSubmit,
        formState: { errors },
      } = useForm<FormValues>({
        resolver: fakeResolver(schema),
      });

      return (
        <form
          onSubmit={handleSubmit(() => {
            setSubmit(true);
          })}
        >
          <input {...register('test')} />
          {errors.test && <p>Error</p>}
          {submit && <p>Submitted</p>}
          <button onClick={() => setSchema(!schema)}>Toggle</button>
          <button>Submit</button>
        </form>
      );
    };

    render(<App fakeResolver={fakeResolver} />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Error')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Submitted')).toBeVisible();
  });

  it('be called with the shouldUseNativeValidation option to true', async () => {
    const test = jest.fn();
    const resolver = (a: any, b: any, c: any) => {
      test(a, b, c);
      return {
        errors: {},
        values: {},
      };
    };

    type AppProps = {
      resolver: typeof resolver;
    };

    const App = ({ resolver }: AppProps) => {
      const { register, handleSubmit } = useForm({
        resolver: async (data, context, options) =>
          resolver(data, context, options),
        shouldUseNativeValidation: true,
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <input {...register('test')} />
          <button>Submit</button>
        </form>
      );
    };

    render(<App resolver={resolver} />);

    fireEvent.click(screen.getByRole('button'));

    expect(test.mock.calls[0][2]).toEqual(
      expect.objectContaining({ shouldUseNativeValidation: true }),
    );
  });

  it('be called with shouldUseNativeValidation false when only checking isValid', async () => {
    const test = jest.fn();
    const resolver = (a: any, b: any, c: any) => {
      test(a, b, c);
      return {
        errors: {},
        values: {},
      };
    };

    const App = () => {
      const {
        register,
        handleSubmit,
        formState: { isValid },
      } = useForm({
        resolver: async (data, context, options) =>
          resolver(data, context, options),
        shouldUseNativeValidation: true,
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <input {...register('test')} />
          <p>{isValid ? 'valid' : 'invalid'}</p>
          <button>Submit</button>
        </form>
      );
    };

    render(<App />);

    expect(await screen.findByText('valid')).toBeVisible();
    expect(test.mock.calls[0][2]).toEqual(
      expect.objectContaining({ shouldUseNativeValidation: false }),
    );

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(test.mock.calls.at(-1)?.[2]).toEqual(
        expect.objectContaining({ shouldUseNativeValidation: true }),
      ),
    );
  });

  it('avoid the problem of race condition', async () => {
    jest.useFakeTimers();

    type FormValues = {
      test: string;
    };

    const test = jest.fn();
    let errorsObject = {};

    const resolver: Resolver<FormValues> = async (
      a,
      b,
      c,
    ): Promise<ResolverResult<FormValues>> => {
      test(a, b, c);

      if (a.test !== 'OK') {
        await sleep(100);
        return {
          errors: {
            test: {
              type: 'test',
              message: 'wrong',
            },
          },
          values: {},
        };
      }

      return {
        errors: {},
        values: { test: a.test },
      };
    };

    const App = () => {
      const {
        register,
        formState: { errors },
      } = useForm<FormValues>({
        resolver,
        mode: 'onChange',
      });
      errorsObject = errors;

      return (
        <form>
          <input type="text" {...register('test')} />
        </form>
      );
    };

    render(<App />);

    const inputElm = screen.getByRole('textbox');

    fireEvent.change(inputElm, {
      target: {
        value: 'O',
      },
    });

    fireEvent.change(inputElm, {
      target: {
        value: 'OK',
      },
    });

    await act(async () => {
      jest.advanceTimersByTime(200);
    });

    expect(errorsObject).toEqual({});
  });

  it('avoid a stale NaN result winning the race against a later number', async () => {
    jest.useFakeTimers();

    type FormValues = {
      test: number;
    };

    let errorsObject: FieldErrors<FormValues> = {};

    const resolver: Resolver<FormValues> = async (values) => {
      if (Number.isNaN(values.test)) {
        await sleep(100);
        return {
          errors: {
            test: {
              type: 'test',
              message: 'wrong',
            },
          },
          values: {},
        };
      }

      return {
        errors: {},
        values,
      };
    };

    const App = () => {
      const {
        register,
        formState: { errors },
      } = useForm<FormValues>({
        resolver,
        mode: 'onChange',
      });
      errorsObject = errors;

      return (
        <form>
          <input {...register('test', { valueAsNumber: true })} />
        </form>
      );
    };

    render(<App />);

    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.change(input, { target: { value: '5' } });

    await act(async () => {
      jest.advanceTimersByTime(200);
    });

    expect(errorsObject).toEqual({});
  });

  it('submit a transformed value on success', async () => {
    type FormValues = {
      alpha: string;
      beta: string;
    };

    const App = () => {
      const [data, setData] = React.useState(0);
      const { handleSubmit, setValue } = useForm<FormValues, any, number>({
        defaultValues: { alpha: '1', beta: '2' },
        resolver: ({ alpha, beta }) => {
          return {
            values: parseInt(alpha, 10) + parseInt(beta, 10),
            errors: {},
          };
        },
      });

      return (
        <>
          <button onClick={() => setValue('alpha', '9')}>Update</button>
          <button onClick={handleSubmit((data) => setData(data))}>Test</button>
          <p>result: {JSON.stringify(data)}</p>
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByText('Update'));
    fireEvent.click(screen.getByText('Test'));

    expect(
      await screen.findByText('result: 11', undefined, { timeout: 3000 }),
    ).toBeVisible();
  });

  it('submit field errors on failure', async () => {
    type FormValues = {
      alpha: string;
      beta: string;
    };

    const App = () => {
      const [errors, setErrors] = React.useState<
        FieldErrors<FormValues> | undefined
      >(undefined);
      const { handleSubmit, setValue } = useForm<FormValues, any, number>({
        defaultValues: { alpha: '1', beta: '2' },
        resolver: () => {
          return {
            values: {},
            errors: {
              alpha: {
                message: 'alpha is wrong',
                type: 'test',
              },
            },
          };
        },
      });

      return (
        <>
          <button onClick={() => setValue('alpha', '9')}>Update</button>
          <button onClick={handleSubmit(() => {}, setErrors)}>Test</button>
          <p>{errors?.alpha?.message}</p>
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByText('Update'));
    fireEvent.click(screen.getByText('Test'));

    expect(
      await screen.findByText('alpha is wrong', undefined, {
        timeout: 3000,
      }),
    ).toBeVisible();
  });

  describe('resolver state batching', () => {
    type FormValues = {
      test: string;
    };

    const createResolver = (): Resolver<FormValues> => async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return {
        values: {},
        errors: {
          test: { type: 'required', message: 'Required' },
        },
      };
    };

    const StateTracker = ({
      control,
      onEmit,
    }: {
      control: any;
      onEmit: (state: { errors: any; isValidating: boolean }) => void;
    }) => {
      const { errors, isValidating } = useFormState({ control });

      React.useEffect(() => {
        onEmit({ errors: { ...errors }, isValidating });
      }, [errors, isValidating, onEmit]);

      return null;
    };

    it('batch state updates in onChange mode', async () => {
      const stateEmissions: Array<{ errors: any; isValidating: boolean }> = [];

      const App = () => {
        const { register, control } = useForm<FormValues>({
          resolver: createResolver(),
          mode: 'onChange',
        });

        return (
          <form>
            <input {...register('test')} />
            <StateTracker
              control={control}
              onEmit={(state) => stateEmissions.push(state)}
            />
          </form>
        );
      };

      render(<App />);
      stateEmissions.length = 0;

      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } });

      await waitFor(() => {
        expect(stateEmissions.some((s) => s.errors.test)).toBe(true);
      });

      // Should be 2 emissions, not 3
      expect(stateEmissions).toHaveLength(2);
      expect(stateEmissions[0]).toEqual({ errors: {}, isValidating: true });
      expect(stateEmissions[1].errors.test).toBeDefined();
      expect(stateEmissions[1].isValidating).toBe(false);
    });

    it('update isDirty after rapid changes with async resolver', async () => {
      type DirtyState = { isDirty: boolean };
      const dirtyStateEmissions: DirtyState[] = [];

      const App = () => {
        const { register, control } = useForm<FormValues>({
          resolver: createResolver(),
          mode: 'onChange',
          defaultValues: { test: '' },
        });
        const { isDirty } = useFormState({ control });

        React.useEffect(() => {
          dirtyStateEmissions.push({ isDirty });
        }, [isDirty]);

        return <input {...register('test')} />;
      };

      render(<App />);
      dirtyStateEmissions.length = 0;

      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } });
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'ab' },
      });
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'abc' },
      });

      await waitFor(() => {
        expect(dirtyStateEmissions.some(({ isDirty }) => isDirty)).toBe(true);
      });
    });

    it('propagate isDirty to a separate useFormState subscriber when Controller field.onChange is called twice in the same tick', async () => {
      type FieldValues = { field: string };

      function DirtyStatus({ control }: { control: Control<FieldValues> }) {
        const { isDirty } = useFormState({ control });
        return <p data-testid="dirty">{String(isDirty)}</p>;
      }

      const App = () => {
        const { control } = useForm<FieldValues>({
          resolver: async (data) => ({ values: data, errors: {} }),
          mode: 'onChange',
          defaultValues: { field: 'initial' },
        });

        return (
          <>
            <Controller
              name="field"
              control={control}
              render={({ field }) => (
                <button
                  data-testid="double-change"
                  onClick={() => {
                    field.onChange('value-A');
                    field.onChange('value-B');
                  }}
                >
                  Two Changes
                </button>
              )}
            />
            <DirtyStatus control={control} />
          </>
        );
      };

      render(<App />);
      expect(screen.getByTestId('dirty')).toHaveTextContent('false');

      fireEvent.click(screen.getByTestId('double-change'));

      await waitFor(() =>
        expect(screen.getByTestId('dirty')).toHaveTextContent('true'),
      );
    });

    it('batch state updates in onBlur mode', async () => {
      const stateEmissions: Array<{ errors: any; isValidating: boolean }> = [];

      const App = () => {
        const { register, control } = useForm<FormValues>({
          resolver: createResolver(),
          mode: 'onBlur',
        });

        return (
          <form>
            <input {...register('test')} />
            <StateTracker
              control={control}
              onEmit={(state) => stateEmissions.push(state)}
            />
          </form>
        );
      };

      render(<App />);
      stateEmissions.length = 0;

      fireEvent.focus(screen.getByRole('textbox'));
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } });
      fireEvent.blur(screen.getByRole('textbox'));

      await waitFor(() => {
        expect(stateEmissions.some((s) => s.errors.test)).toBe(true);
      });

      // Should be 2 emissions, not 3
      expect(stateEmissions).toHaveLength(2);
      expect(stateEmissions[0]).toEqual({ errors: {}, isValidating: true });
      expect(stateEmissions[1].errors.test).toBeDefined();
      expect(stateEmissions[1].isValidating).toBe(false);
    });

    it('batch state updates when using trigger', async () => {
      const stateEmissions: Array<{ errors: any; isValidating: boolean }> = [];

      const App = () => {
        const { register, control, trigger } = useForm<FormValues>({
          resolver: createResolver(),
        });

        return (
          <form>
            <input {...register('test')} />
            <StateTracker
              control={control}
              onEmit={(state) => stateEmissions.push(state)}
            />
            <button type="button" onClick={() => trigger('test')}>
              Trigger
            </button>
          </form>
        );
      };

      render(<App />);
      stateEmissions.length = 0;

      fireEvent.click(screen.getByRole('button', { name: 'Trigger' }));

      await waitFor(() => {
        expect(stateEmissions.some((s) => s.errors.test)).toBe(true);
      });

      // Should be 2 emissions, not 3
      expect(stateEmissions).toHaveLength(2);
      expect(stateEmissions[0]).toEqual({ errors: {}, isValidating: true });
      expect(stateEmissions[1].errors.test).toBeDefined();
      expect(stateEmissions[1].isValidating).toBe(false);
    });

    it('not cause "Cannot update component while rendering" error with fieldArray and async validation', async () => {
      const consoleError = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const asyncResolver = async (values: any) => {
        await new Promise((resolve) => setTimeout(resolve, 10));

        const errors: any = {};
        if (values.parts) {
          values.parts.forEach((part: any, index: number) => {
            if (!part.name) {
              if (!errors.parts) {
                errors.parts = [];
              }
              errors.parts[index] = { name: { message: 'Required' } };
            }
          });
        }

        return {
          values,
          errors,
        };
      };

      const FormInput = ({ control, name }: any) => {
        const { field } = useController({ control, name });
        return <input {...field} />;
      };

      const TestComponent = () => {
        const [partCount, setPartCount] = React.useState(1);

        const { control, reset } = useForm({
          resolver: asyncResolver,
          mode: 'onChange',
          defaultValues: {
            parts: [{ name: 'Part 1' }],
          },
        });

        const { fields } = useFieldArray({
          control,
          name: 'parts',
        });

        const { isValid } = useFormState({ control });

        React.useEffect(() => {
          if (fields.length < partCount) {
            const newParts = Array.from({ length: partCount }, (_, i) => ({
              name: `Part ${i + 1}`,
            }));
            reset({ parts: newParts });
          }
        }, [partCount, fields.length, reset]);

        return (
          <div>
            <div data-testid="isValid">{isValid ? 'valid' : 'invalid'}</div>
            <div data-testid="fieldsCount">{fields.length}</div>
            {fields.map((field, index) => (
              <FormInput
                key={field.key}
                control={control}
                name={`parts.${index}.name`}
              />
            ))}
            <button onClick={() => setPartCount(10)}>Add Parts</button>
          </div>
        );
      };

      render(<TestComponent />);

      expect(screen.getByTestId('fieldsCount')).toHaveTextContent('1');

      fireEvent.click(screen.getByText('Add Parts'));

      await waitFor(
        () => {
          expect(screen.getByTestId('fieldsCount')).toHaveTextContent('10');
        },
        { timeout: 3000 },
      );

      // Verify no React rendering errors occurred
      const reactErrors = consoleError.mock.calls.filter((call) =>
        call[0]?.toString().includes('Cannot update a component'),
      );

      expect(reactErrors.length).toBe(0);

      consoleError.mockRestore();
    });
  });

  describe('abort signal', () => {
    type FormValues = { name: string };

    const setup = (
      onCall: (
        values: FormValues,
        signal: AbortSignal | undefined,
      ) => Promise<ResolverResult<FormValues>>,
    ) => {
      const signals: (AbortSignal | undefined)[] = [];
      const App = () => {
        const {
          register,
          trigger,
          reset,
          formState: { isValid, isValidating },
        } = useForm<FormValues>({
          defaultValues: { name: '' },
          resolver: (values, _context, { signal }) => {
            signals.push(signal);
            return onCall(values, signal);
          },
        });

        return (
          <form>
            <input {...register('name')} />
            <button type="button" onClick={() => trigger()}>
              trigger
            </button>
            <button
              type="button"
              onClick={() => reset({ name: 'a' }, { keepIsValid: true })}
            >
              reset
            </button>
            <p>{isValid ? 'valid' : 'invalid'}</p>
            <p>{isValidating ? 'validating' : 'idle'}</p>
          </form>
        );
      };

      render(<App />);

      return signals;
    };

    const result = (values: FormValues): ResolverResult<FormValues> =>
      values.name
        ? { values, errors: {} }
        : {
            values: {},
            errors: { name: { type: 'required', message: 'required' } },
          };

    it('abort an isValid check when a newer one starts', async () => {
      const pending: (() => void)[] = [];
      const signals = setup(
        (values) =>
          new Promise((resolve) => {
            pending.push(() => resolve(result(values)));
          }),
      );

      await waitFor(() => expect(signals).toHaveLength(1));

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });

      await waitFor(() => expect(signals).toHaveLength(2));
      expect(signals[0]).toHaveProperty('aborted', true);
      expect(signals[1]).toHaveProperty('aborted', false);

      await act(async () => pending.forEach((resolve) => resolve()));

      expect(screen.getByText('valid')).toBeVisible();
    });

    it('ignore a resolver that rejects when its isValid check is aborted', async () => {
      const pending: (() => void)[] = [];
      const signals = setup(
        (values, signal) =>
          new Promise((resolve, reject) => {
            signal &&
              signal.addEventListener('abort', () =>
                reject(new Error('aborted')),
              );
            pending.push(() => resolve(result(values)));
          }),
      );

      await waitFor(() => expect(signals).toHaveLength(1));

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });

      await waitFor(() => expect(signals).toHaveLength(2));
      await act(async () => pending.forEach((resolve) => resolve()));

      expect(screen.getByText('valid')).toBeVisible();
    });

    const deferred = () => {
      const pending: (() => void)[] = [];
      const onCall = (values: FormValues) =>
        new Promise<ResolverResult<FormValues>>((resolve) => {
          pending.push(() => resolve(result(values)));
        });
      return { pending, onCall };
    };

    it('keep the newer result when an older check that ignores the signal settles last', async () => {
      const { pending, onCall } = deferred();
      const signals = setup(onCall);

      await waitFor(() => expect(signals).toHaveLength(1));

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });

      await waitFor(() => expect(signals).toHaveLength(2));
      await act(async () => pending[1]());
      expect(screen.getByText('valid')).toBeVisible();

      await act(async () => pending[0]());
      expect(screen.getByText('valid')).toBeVisible();
    });

    it('abort the pending check on reset and finish validating', async () => {
      const { pending, onCall } = deferred();
      const signals = setup(onCall);

      await waitFor(() => expect(signals).toHaveLength(1));
      expect(screen.getByText('validating')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'reset' }));

      expect(signals[0]).toHaveProperty('aborted', true);

      await act(async () => pending.forEach((resolve) => resolve()));

      expect(screen.getByText('idle')).toBeVisible();
    });

    it('validate without AbortController', async () => {
      const { AbortController } = globalThis;
      Reflect.deleteProperty(globalThis, 'AbortController');

      try {
        const signals = setup(async (values) => result(values));

        await waitFor(() => expect(signals).toHaveLength(1));
        expect(signals[0]).toBeUndefined();

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'a' },
        });

        expect(await screen.findByText('valid')).toBeVisible();
      } finally {
        globalThis.AbortController = AbortController;
      }
    });

    it('throw a resolver error that is not caused by an abort', async () => {
      const { control } = createFormControl<FormValues>({
        resolver: async () => {
          throw new Error('resolver failed');
        },
      });

      await expect(control._setValid(true)).rejects.toThrow('resolver failed');
    });

    it('call a resolver that returns nothing only once', async () => {
      const resolver = jest.fn();
      const { control } = createFormControl<FormValues>({ resolver });

      await expect(control._setValid(true)).rejects.toThrow(TypeError);

      expect(resolver).toHaveBeenCalledTimes(1);
    });

    it('finish validating when the resolver throws', async () => {
      const form = createFormControl<FormValues>({
        resolver: async () => {
          throw new Error('resolver failed');
        },
      });
      form.register('name');
      const states: boolean[] = [];
      form.subscribe({
        formState: { isValidating: true },
        callback: ({ isValidating }) => {
          states.push(!!isValidating);
        },
      });

      await expect(form.control._setValid(true)).rejects.toThrow(
        'resolver failed',
      );

      expect(states).toContain(true);
      expect(states[states.length - 1]).toBe(false);
    });

    it('not pass a signal to trigger', async () => {
      const signals = setup(async (values) => result(values));

      await waitFor(() => expect(signals).toHaveLength(1));

      fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

      await waitFor(() => expect(signals).toHaveLength(2));
      expect(signals[1]).toBeUndefined();
    });
  });
});
