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

    const App = () => {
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

    render(<App />);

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

    const App = () => {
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

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(test.mock.calls[0][2]).toEqual(
      expect.objectContaining({ shouldUseNativeValidation: true }),
    );
  });

  it('pass the event that triggered validation to the resolver', async () => {
    const eventTypes: unknown[] = [];
    const App = () => {
      const { register, handleSubmit } = useForm<{ test: string }>({
        mode: 'onBlur',
        resolver: (values, _, { eventType }) => {
          eventTypes.push(eventType);
          return { values, errors: {} };
        },
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <input {...register('test')} />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.blur(screen.getByRole('textbox'));

    await waitFor(() => expect(eventTypes).toEqual(['blur']));

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(eventTypes).toEqual(['blur', 'submit']));
  });

  it.each([
    ['input', 'change'],
    ['changeText', 'change'],
    ['submit', 'change'],
    [undefined, 'change'],
    ['focusout', 'focusout'],
  ])(
    'report field event type %s as %s to the resolver',
    async (type, expected) => {
      const resolver = jest.fn().mockReturnValue({ values: {}, errors: {} });
      const { register } = createFormControl({ mode: 'all', resolver });

      await register('test').onChange({
        target: { name: 'test', value: 'value' },
        type,
      });

      expect(resolver.mock.calls[0][2].eventType).toBe(expected);
    },
  );

  it('run a check only on submit by reading the event type', async () => {
    type FormValues = { username: string };
    const onSubmit = jest.fn();
    const App = () => {
      const {
        register,
        handleSubmit,
        formState: { errors },
      } = useForm<FormValues>({
        mode: 'onChange',
        resolver: (values, _, { eventType }): ResolverResult<FormValues> =>
          eventType === 'submit' && values.username === 'bill'
            ? {
                values: {},
                errors: {
                  username: { type: 'taken', message: 'already taken' },
                },
              }
            : { values, errors: {} },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <input {...register('username')} />
          <p>{errors.username?.message}</p>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.input(screen.getByRole('textbox'), {
        target: { value: 'bill' },
      });
    });

    expect(screen.queryByText('already taken')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('already taken')).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.input(screen.getByRole('textbox'), {
      target: { value: 'bill2' },
    });

    await waitFor(() =>
      expect(screen.queryByText('already taken')).not.toBeInTheDocument(),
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
                key={field.id}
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
});
