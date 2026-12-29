import React, { useState } from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  type RenderHookOptions,
  screen,
  waitFor,
  waitForElementToBeRemoved,
} from '@testing-library/react';

import { VALIDATION_MODE } from '../constants';
import type {
  Control,
  FieldErrors,
  FieldValues,
  FormState,
  Mode,
  RegisterOptions,
  Resolver,
  ResolverResult,
  SubmitHandler,
  UseFormGetFieldState,
  UseFormProps,
  UseFormRegister,
  UseFormReturn,
  UseFormUnregister,
} from '../types';
import isFunction from '../utils/isFunction';
import noop from '../utils/noop';
import sleep from '../utils/sleep';
import {
  Controller,
  createFormControl,
  useController,
  useFieldArray,
  useForm,
  useFormState,
} from '../';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

// Activity is a React 19.2+ API. Only run Activity-dependent tests when the
// installed React actually provides it.
const Activity = (React as unknown as { Activity?: unknown })
  .Activity as React.ComponentType<{
  mode: 'hidden' | 'visible';
  children?: React.ReactNode;
}>;
const itWithActivity = Activity ? it : it.skip;

describe('useForm', () => {
  describe('when component unMount', () => {
    it('call unSubscribe', () => {
      const { result, unmount } = renderHook(() => useForm<{ test: string }>());

      result.current.register('test');
      unmount();

      expect(result.current.getValues()).toEqual({});
    });

    it('remain array field values when inputs gets unmounted', () => {
      const { result, unmount } = renderHook(() =>
        useForm<{ test: string[] }>(),
      );

      result.current.register('test.0');
      result.current.register('test.1');
      result.current.register('test.2');

      unmount();

      expect(result.current.getValues()).toEqual({
        test: [undefined, undefined, undefined],
      });
    });

    it('not unregister errors when unmounted', async () => {
      const { result, unmount } = renderHook(() =>
        useForm<{
          test: string;
        }>(),
      );

      result.current.formState.errors;
      result.current.register('test', { required: true });

      await act(async () => {
        await result.current.handleSubmit(noop)({
          preventDefault: noop,
          persist: noop,
        } as React.SyntheticEvent);
      });

      expect(result.current.formState.errors.test).toBeDefined();

      unmount();

      expect(result.current.formState.errors.test).toBeDefined();
    });

    it('only unregister errors when unregister method invoked', async () => {
      const { result } = renderHook(() =>
        useForm<{
          test: string;
        }>(),
      );

      result.current.formState.errors;
      result.current.register('test', { required: true });

      await act(async () => {
        await result.current.handleSubmit(noop)({
          preventDefault: noop,
          persist: noop,
        } as React.SyntheticEvent);
      });

      expect(result.current.formState.errors.test).toBeDefined();

      await act(async () => {
        result.current.unregister('test');
      });

      expect(result.current.formState.errors.test).not.toBeDefined();
    });

    it('not unregister touched', () => {
      let formState: any;
      const Component = () => {
        const { register, formState: tempFormState } = useForm<{
          test: string;
        }>();
        formState = tempFormState;

        formState.touchedFields;

        return (
          <div>
            <input {...register('test', { required: true })} />
          </div>
        );
      };
      const { unmount } = render(<Component />);

      fireEvent.blur(screen.getByRole('textbox'), {
        target: {
          value: 'test',
        },
      });

      expect(formState.touchedFields.test).toBeDefined();
      expect(formState.isDirty).toBeFalsy();

      unmount();

      expect(formState.touchedFields.test).toBeDefined();
      expect(formState.isDirty).toBeFalsy();
    });

    it('update dirtyFields during unregister', () => {
      let formState: any;
      const Component = () => {
        const { register, formState: tempFormState } = useForm<{
          test: string;
        }>();
        formState = tempFormState;

        formState.isDirty;
        formState.dirtyFields;

        return <input {...register('test', { required: true })} />;
      };
      const { unmount } = render(<Component />);

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: 'test',
        },
      });

      expect(formState.dirtyFields.test).toBeDefined();
      expect(formState.isDirty).toBeTruthy();

      unmount();

      expect(formState.dirtyFields.test).toBeDefined();
      expect(formState.isDirty).toBeTruthy();
    });

    it('only validate input which are mounted even with shouldUnregister: false', async () => {
      const Component = () => {
        const [show, setShow] = React.useState(true);
        const {
          handleSubmit,
          register,
          formState: { errors },
        } = useForm<{
          firstName: string;
          lastName: string;
        }>();

        return (
          <form onSubmit={handleSubmit(noop)}>
            {show && <input {...register('firstName', { required: true })} />}
            {errors.firstName && <p>First name is required.</p>}

            <input {...register('lastName', { required: true })} />
            {errors.lastName && <p>Last name is required.</p>}

            <button type={'button'} onClick={() => setShow(!show)}>
              toggle
            </button>
            <button type={'submit'}>submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(await screen.findByText('First name is required.')).toBeVisible();
      expect(screen.getByText('Last name is required.')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(screen.getByText('Last name is required.')).toBeVisible();

      await waitForElementToBeRemoved(
        screen.queryByText('First name is required.'),
      );
    });
  });

  describe('when shouldUnregister set to true', () => {
    describe('with useFieldArray', () => {
      type FormValues = {
        test: string;
        test1: string;
        test2: {
          value: string;
        }[];
      };

      const Child = ({
        control,
        register,
      }: {
        control: Control<FormValues>;
        register: UseFormRegister<FormValues>;
      }) => {
        const { fields } = useFieldArray({
          control,
          name: 'test2',
          shouldUnregister: true,
        });

        return (
          <>
            {fields.map((field, i) => (
              <input
                key={field.id}
                {...register(`test2.${i}.value` as const)}
              />
            ))}
          </>
        );
      };

      it('remove and unregister inputs when inputs gets unmounted', async () => {
        let submittedData: FormValues;

        const Component = () => {
          const [show, setShow] = React.useState(true);
          const { register, handleSubmit, control } = useForm<FormValues>({
            shouldUnregister: true,
            defaultValues: {
              test: 'bill',
              test1: 'bill1',
              test2: [{ value: 'bill2' }],
            },
          });

          return (
            <form onSubmit={handleSubmit((data) => (submittedData = data))}>
              {show && (
                <>
                  <input {...register('test')} />
                  <Controller
                    control={control}
                    render={({ field }) => <input {...field} />}
                    name={'test1'}
                  />
                  <Child control={control} register={register} />
                </>
              )}
              <button>Submit</button>
              <button type={'button'} onClick={() => setShow(false)}>
                Toggle
              </button>
            </form>
          );
        };

        render(<Component />);

        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

        await waitFor(() =>
          expect(submittedData).toEqual({
            test: 'bill',
            test1: 'bill1',
            test2: [
              {
                value: 'bill2',
              },
            ],
          }),
        );

        fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

        await waitFor(() => expect(submittedData).toEqual({}));
      });
    });

    it('not mutate defaultValues', () => {
      const defaultValues = {
        test: {
          test: '123',
          test1: '1234',
        },
      };

      const Form = () => {
        const { register, control } = useForm({
          defaultValues,
        });
        return (
          <>
            <input {...register('test.test', { shouldUnregister: true })} />
            <Controller
              control={control}
              shouldUnregister
              render={() => {
                return <input />;
              }}
              name={'test.test1'}
            />
          </>
        );
      };

      const App = () => {
        const [show, setShow] = React.useState(true);
        return (
          <>
            {show && <Form />}
            <button
              type={'button'}
              onClick={() => {
                setShow(!show);
              }}
            >
              toggle
            </button>
          </>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      fireEvent.click(screen.getByRole('button'));

      fireEvent.click(screen.getByRole('button'));

      expect(defaultValues).toEqual({
        test: {
          test: '123',
          test1: '1234',
        },
      });
    });

    it('not register or shallow defaultValues into submission data', () => {
      let data = {};

      const App = () => {
        const { handleSubmit } = useForm({
          defaultValues: {
            test: 'test',
          },
        });

        return (
          <button
            onClick={handleSubmit((d) => {
              data = d;
            })}
          >
            submit
          </button>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(data).toEqual({});
    });

    it('keep validation during unmount', async () => {
      const onSubmit = jest.fn();

      function Component() {
        const {
          register,
          handleSubmit,
          watch,
          formState: { errors, submitCount },
        } = useForm<{
          firstName: string;
          moreDetail: boolean;
        }>({
          shouldUnregister: true,
        });
        const moreDetail = watch('moreDetail');

        return (
          <>
            <p>Submit count: {submitCount}</p>
            <form onSubmit={handleSubmit(onSubmit)}>
              <input
                placeholder="firstName"
                {...register('firstName', { maxLength: 3 })}
              />
              {errors.firstName && <p>max length</p>}
              <input
                type="checkbox"
                {...register('moreDetail')}
                placeholder={'checkbox'}
              />

              {moreDetail && <p>show more</p>}
              <button>Submit</button>
            </form>
          </>
        );
      }

      render(<Component />);

      fireEvent.change(screen.getByPlaceholderText('firstName'), {
        target: {
          value: 'testtesttest',
        },
      });

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('Submit count: 1')).toBeVisible();
      expect(screen.getByText('max length')).toBeVisible();

      fireEvent.click(screen.getByPlaceholderText('checkbox'));

      expect(screen.getByText('show more')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('Submit count: 2')).toBeVisible();
      expect(screen.getByText('max length')).toBeVisible();
    });

    it('only unregister inputs when all checkboxes are unmounted', async () => {
      let result: Record<string, string> | undefined = undefined;

      const Component = () => {
        const { register, handleSubmit } = useForm({
          shouldUnregister: true,
        });
        const [radio1, setRadio1] = React.useState(true);
        const [radio2, setRadio2] = React.useState(true);

        return (
          <form
            onSubmit={handleSubmit((data) => {
              result = data;
            })}
          >
            {radio1 && (
              <input {...register('test')} type={'radio'} value={'1'} />
            )}
            {radio2 && (
              <input {...register('test')} type={'radio'} value={'2'} />
            )}
            <button type={'button'} onClick={() => setRadio1(!radio1)}>
              setRadio1
            </button>
            <button type={'button'} onClick={() => setRadio2(!radio2)}>
              setRadio2
            </button>
            <button>Submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'setRadio1' }));

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(result).toEqual({ test: null }));

      fireEvent.click(screen.getByRole('button', { name: 'setRadio2' }));

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(result).toEqual({}));
    });
  });

  describe('when errors changes', () => {
    it('display the latest error message', async () => {
      const Form = () => {
        const {
          register,
          setError,
          formState: { errors },
        } = useForm<{
          test: string;
        }>();

        React.useEffect(() => {
          setError('test', {
            type: 'data',
            message: 'data',
          });
        }, [setError]);

        return (
          <div>
            <input
              {...register('test', {
                maxLength: {
                  message: 'max',
                  value: 3,
                },
              })}
              placeholder="test"
              type="text"
            />
            <span role="alert">{errors.test && errors.test.message}</span>
          </div>
        );
      };

      render(<Form />);

      const span = screen.getByRole('alert');

      await waitFor(() => expect(span.textContent).toBe('data'));

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: 'test',
        },
      });

      await waitFor(() => expect(span.textContent).toBe('data'));
    });

    it('display the latest error message with errors prop', () => {
      const Form = () => {
        type FormValues = {
          test1: string;
          test2: string;
        };
        const [errorsState, setErrorsState] = React.useState<
          FieldErrors<FormValues>
        >({
          test1: { type: 'test1', message: 'test1 error' },
        });
        const {
          register,
          formState: { errors },
        } = useForm<FormValues>({
          errors: errorsState,
        });

        return (
          <div>
            <input {...register('test1')} type="text" />
            <span role="alert">{errors.test1 && errors.test1.message}</span>
            <input {...register('test2')} type="text" />
            <span role="alert">{errors.test2 && errors.test2.message}</span>
            <button
              onClick={() =>
                setErrorsState((errors) => ({
                  ...errors,
                  test2: { type: 'test2', message: 'test2 error' },
                }))
              }
            >
              Set Errors
            </button>
          </div>
        );
      };

      render(<Form />);

      const alert1 = screen.getAllByRole('alert')[0];
      expect(alert1.textContent).toBe('test1 error');
      const test1Input = screen.getAllByRole('textbox')[0];
      expect(test1Input).toHaveFocus();

      fireEvent.click(screen.getByRole('button'));

      const alert2 = screen.getAllByRole('alert')[1];
      expect(alert2.textContent).toBe('test2 error');
      expect(test1Input).toHaveFocus();
    });

    it('not focus the input of the error defined in the errors prop if shouldFocusError is false', () => {
      const formErrors = {
        test1: { type: 'test1', message: 'test1 error' },
      };
      const Form = () => {
        type FormValues = {
          test1: string;
        };
        const {
          register,
          formState: { errors },
        } = useForm<FormValues>({
          errors: formErrors,
          shouldFocusError: false,
        });

        return (
          <div>
            <input {...register('test1')} type="text" />
            <span role="alert">{errors.test1 && errors.test1.message}</span>
          </div>
        );
      };

      const renderRes = render(<Form />);
      const alert1 = screen.getAllByRole('alert')[0];
      expect(alert1.textContent).toBe('test1 error');
      expect(renderRes.baseElement).toHaveFocus();
    });

    it('recompute isValid when the errors prop is emptied', async () => {
      type FormValues = { test1: string };

      const Form = ({ errors }: { errors: FieldErrors<FormValues> }) => {
        const {
          register,
          formState: { isValid },
        } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { test1: 'value' },
          errors,
          shouldFocusError: false,
        });

        return (
          <div>
            <input {...register('test1', { required: true })} type="text" />
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </div>
        );
      };

      const { rerender } = render(<Form errors={{}} />);

      await waitFor(() => expect(screen.getByText('valid')).toBeVisible());

      rerender(
        <Form errors={{ test1: { type: 'server', message: 'taken' } }} />,
      );

      await waitFor(() => expect(screen.getByText('invalid')).toBeVisible());

      rerender(<Form errors={{}} />);

      await waitFor(() => expect(screen.getByText('valid')).toBeVisible());
    });

    it('keep isValid false while the errors prop holds an error', async () => {
      type FormValues = { test1: string };

      const Form = ({ errors }: { errors: FieldErrors<FormValues> }) => {
        const {
          register,
          formState: { isValid },
        } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { test1: 'value' },
          errors,
          shouldFocusError: false,
        });

        return (
          <div>
            <input {...register('test1', { required: true })} type="text" />
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </div>
        );
      };

      render(<Form errors={{ test1: { type: 'server', message: 'taken' } }} />);

      await act(async () => {
        await Promise.resolve();
      });

      expect(screen.getByText('invalid')).toBeVisible();
    });

    it('keep isValid false on initial mount with default mode and errors prop', async () => {
      const serverErrors = {
        email: { type: 'server', message: 'Email already taken' },
      };
      let captured!: {
        isValid: boolean;
        errors: FieldErrors<{ email: string }>;
      };

      function App() {
        const { register, formState } = useForm<{ email: string }>({
          defaultValues: { email: 'ada@example.com' },
          errors: serverErrors,
          shouldFocusError: false,
        });
        captured = { isValid: formState.isValid, errors: formState.errors };
        return <input {...register('email')} />;
      }

      render(<App />);

      await act(async () => {
        await Promise.resolve();
      });

      expect(captured.errors.email?.message).toBe('Email already taken');
      expect(captured.isValid).toBe(false);
    });

    it('keep isValid false on initial mount with values, errors, and keepErrors', async () => {
      const serverErrors = {
        email: { type: 'server', message: 'Email already taken' },
      };
      const values = { email: 'ada@example.com' };
      let captured!: {
        isValid: boolean;
        errors: FieldErrors<{ email: string }>;
      };

      function App() {
        const { register, formState } = useForm<{ email: string }>({
          values,
          errors: serverErrors,
          resetOptions: { keepErrors: true },
          shouldFocusError: false,
        });
        captured = { isValid: formState.isValid, errors: formState.errors };
        return <input {...register('email')} />;
      }

      render(<App />);

      await act(async () => {
        await Promise.resolve();
      });

      expect(captured.errors.email?.message).toBe('Email already taken');
      expect(captured.isValid).toBe(false);
    });

    it('clear errors on mount when values and errors are passed without keepErrors', async () => {
      const serverErrors = {
        email: { type: 'server', message: 'Email already taken' },
      };
      const values = { email: 'ada@example.com' };
      let captured!: {
        isValid: boolean;
        errors: FieldErrors<{ email: string }>;
      };

      function App() {
        const { register, formState } = useForm<{ email: string }>({
          values,
          errors: serverErrors,
          shouldFocusError: false,
        });
        captured = { isValid: formState.isValid, errors: formState.errors };
        return <input {...register('email')} />;
      }

      render(<App />);

      await act(async () => {
        await Promise.resolve();
      });

      expect(captured.errors.email?.message).toBeUndefined();
      expect(captured.isValid).toBe(true);
    });

    it('keep isValid false when an in-flight resolver _setValid settles after new errors prop arrives', async () => {
      type FormValues = { email: string };
      const deferreds: Array<() => void> = [];
      const resolver: Resolver<FormValues> = jest.fn(
        (values) =>
          new Promise<{ values: FormValues; errors: FieldErrors<FormValues> }>(
            (resolve) => {
              deferreds.push(() => resolve({ values, errors: {} }));
            },
          ),
      );

      let api!: ReturnType<typeof useForm<FormValues>>;
      function App({ errors }: { errors?: FieldErrors<FormValues> }) {
        api = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { email: 'ada@example.com' },
          resolver,
          errors,
          shouldFocusError: false,
        });
        return (
          <div>
            <input {...api.register('email')} />
            <span data-testid="valid">
              {api.formState.isValid ? 'valid' : 'invalid'}
            </span>
            <span data-testid="err">
              {api.formState.errors.email?.message ?? ''}
            </span>
          </div>
        );
      }

      const { rerender } = render(<App errors={{}} />);

      expect(deferreds).toHaveLength(1);
      await act(async () => {
        deferreds[0]();
      });
      await waitFor(() =>
        expect(screen.getByTestId('valid').textContent).toBe('valid'),
      );

      act(() => {
        api.resetField('email');
      });
      expect(deferreds).toHaveLength(2);

      rerender(
        <App
          errors={{ email: { type: 'server', message: 'Email already taken' } }}
        />,
      );
      expect(screen.getByTestId('err').textContent).toBe('Email already taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');

      await act(async () => {
        deferreds[1]();
      });

      expect(screen.getByTestId('err').textContent).toBe('Email already taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');
    });

    it('clear isValidating when an in-flight resolver _setValid settles after new errors prop arrives', async () => {
      type FormValues = { email: string };
      const deferreds: Array<() => void> = [];
      const resolver: Resolver<FormValues> = jest.fn(
        (values) =>
          new Promise<{ values: FormValues; errors: FieldErrors<FormValues> }>(
            (resolve) => {
              deferreds.push(() => resolve({ values, errors: {} }));
            },
          ),
      );

      let api!: ReturnType<typeof useForm<FormValues>>;
      function App({ errors }: { errors?: FieldErrors<FormValues> }) {
        api = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { email: 'ada@example.com' },
          resolver,
          errors,
          shouldFocusError: false,
        });
        return (
          <div>
            <input {...api.register('email')} />
            <span data-testid="valid">
              {api.formState.isValid ? 'valid' : 'invalid'}
            </span>
            <span data-testid="validating">
              {api.formState.isValidating ? 'validating' : 'idle'}
            </span>
            <span data-testid="err">
              {api.formState.errors.email?.message ?? ''}
            </span>
          </div>
        );
      }

      const { rerender } = render(<App errors={{}} />);

      expect(deferreds).toHaveLength(1);
      await act(async () => {
        deferreds[0]();
      });
      await waitFor(() => {
        expect(screen.getByTestId('valid').textContent).toBe('valid');
        expect(screen.getByTestId('validating').textContent).toBe('idle');
      });

      act(() => {
        api.resetField('email');
      });
      expect(deferreds).toHaveLength(2);
      await waitFor(() =>
        expect(screen.getByTestId('validating').textContent).toBe('validating'),
      );

      rerender(
        <App
          errors={{ email: { type: 'server', message: 'Email already taken' } }}
        />,
      );
      expect(screen.getByTestId('err').textContent).toBe('Email already taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');

      await act(async () => {
        deferreds[1]();
      });

      expect(screen.getByTestId('err').textContent).toBe('Email already taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');
      expect(screen.getByTestId('validating').textContent).toBe('idle');
    });

    it('keep isValid false when editing a valid field while errors prop holds an error on another field', async () => {
      type FormValues = { email: string; name: string };
      const serverErrors: FieldErrors<FormValues> = {
        email: { type: 'server', message: 'taken' },
      };
      function App() {
        const {
          register,
          formState: { isValid, errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { email: 'ada@example.com', name: 'Ada' },
          errors: serverErrors,
          shouldFocusError: false,
        });

        return (
          <div>
            <input
              aria-label="email"
              {...register('email', { required: true })}
            />
            <input
              aria-label="name"
              {...register('name', { required: true })}
            />
            <span data-testid="err">{errors.email?.message ?? ''}</span>
            <span data-testid="valid">{isValid ? 'valid' : 'invalid'}</span>
          </div>
        );
      }

      render(<App />);

      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId('err').textContent).toBe('taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');

      fireEvent.change(screen.getByLabelText('name'), {
        target: { value: 'Grace' },
      });

      await act(async () => {
        await Promise.resolve();
      });

      expect(screen.getByTestId('err').textContent).toBe('taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');

      fireEvent.change(screen.getByLabelText('email'), {
        target: { value: 'grace@example.com' },
      });

      await waitFor(() => {
        expect(screen.getByTestId('err').textContent).toBe('');
        expect(screen.getByTestId('valid').textContent).toBe('valid');
      });
    });

    it('keep isValid false when trigger() runs while errors prop holds an unregistered or root error', async () => {
      type FormValues = { email: string; name: string };
      const serverErrors: FieldErrors<FormValues> = {
        root: { type: 'server', message: 'server rejected' },
      };
      let triggerFn!: UseFormTrigger<FormValues>;
      function App() {
        const {
          register,
          trigger,
          formState: { isValid, errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { email: 'ada@example.com', name: 'Ada' },
          errors: serverErrors,
          shouldFocusError: false,
        });
        triggerFn = trigger;

        return (
          <div>
            <input aria-label="email" {...register('email')} />
            <input aria-label="name" {...register('name')} />
            <span data-testid="err">{errors.root?.message ?? ''}</span>
            <span data-testid="valid">{isValid ? 'valid' : 'invalid'}</span>
          </div>
        );
      }

      render(<App />);

      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId('err').textContent).toBe('server rejected');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');

      await act(async () => {
        await triggerFn();
      });

      expect(screen.getByTestId('err').textContent).toBe('server rejected');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');
    });

    it('keep isValid false when trigger(otherField) runs while errors prop holds an error on another field', async () => {
      type FormValues = { email: string; name: string };
      const serverErrors: FieldErrors<FormValues> = {
        email: { type: 'server', message: 'taken' },
      };
      let triggerFn!: UseFormTrigger<FormValues>;
      function App() {
        const {
          register,
          trigger,
          formState: { isValid, errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { email: 'ada@example.com', name: 'Ada' },
          errors: serverErrors,
          shouldFocusError: false,
        });
        triggerFn = trigger;

        return (
          <div>
            <input aria-label="email" {...register('email')} />
            <input aria-label="name" {...register('name')} />
            <span data-testid="err">{errors.email?.message ?? ''}</span>
            <span data-testid="valid">{isValid ? 'valid' : 'invalid'}</span>
          </div>
        );
      }

      render(<App />);

      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId('err').textContent).toBe('taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');

      await act(async () => {
        await triggerFn('name');
      });

      expect(screen.getByTestId('err').textContent).toBe('taken');
      expect(screen.getByTestId('valid').textContent).toBe('invalid');
    });

    it('recompute isValid when the errors prop is removed', async () => {
      type FormValues = { email: string };
      function App({ errors }: { errors?: FieldErrors<FormValues> }) {
        const {
          register,
          formState: { isValid, errors: formErrors },
        } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { email: 'ada@example.com' },
          ...(errors ? { errors } : {}),
          shouldFocusError: false,
        });

        return (
          <div>
            <input {...register('email', { required: true })} />
            <span data-testid="err">{formErrors.email?.message ?? ''}</span>
            <span data-testid="valid">{isValid ? 'valid' : 'invalid'}</span>
          </div>
        );
      }

      const { rerender } = render(<App />);
      await waitFor(() =>
        expect(screen.getByTestId('valid').textContent).toBe('valid'),
      );

      rerender(
        <App errors={{ email: { type: 'server', message: 'taken' } }} />,
      );
      await waitFor(() =>
        expect(screen.getByTestId('valid').textContent).toBe('invalid'),
      );

      rerender(<App />);
      await waitFor(() => {
        expect(screen.getByTestId('err').textContent).toBe('');
        expect(screen.getByTestId('valid').textContent).toBe('valid');
      });
    });

    it('keep isValid false when the errors prop is emptied but the rules still fail', async () => {
      type FormValues = { test1: string };

      const Form = ({ errors }: { errors: FieldErrors<FormValues> }) => {
        const {
          register,
          formState: { isValid },
        } = useForm<FormValues>({
          mode: 'onChange',
          defaultValues: { test1: '' },
          errors,
          shouldFocusError: false,
        });

        return (
          <div>
            <input {...register('test1', { required: true })} type="text" />
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </div>
        );
      };

      const { rerender } = render(
        <Form errors={{ test1: { type: 'server', message: 'taken' } }} />,
      );

      await waitFor(() => expect(screen.getByText('invalid')).toBeVisible());

      rerender(<Form errors={{}} />);

      await waitFor(() => expect(screen.getByText('invalid')).toBeVisible());
    });

    it('not mutate the errors prop when validation adds or clears an error', async () => {
      type FormValues = { email: string; name: string };
      const serverErrors: FieldErrors<FormValues> = {
        email: { type: 'server', message: 'email taken' },
      };

      const Form = () => {
        const {
          register,
          clearErrors,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          errors: serverErrors,
          shouldFocusError: false,
        });

        return (
          <div>
            <input {...register('name', { required: 'name required' })} />
            <p>{errors.name?.message}</p>
            <button onClick={() => clearErrors('email')}>clear</button>
          </div>
        );
      };

      render(<Form />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'x' },
      });
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '' },
      });
      expect(await screen.findByText('name required')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(serverErrors).toEqual({
        email: { type: 'server', message: 'email taken' },
      });
    });

    it.each([
      [
        'validate on change',
        () => {
          fireEvent.change(screen.getByRole('textbox'), {
            target: { value: 'x' },
          });
          fireEvent.change(screen.getByRole('textbox'), {
            target: { value: '' },
          });
        },
        'street required',
      ],
      [
        'submit',
        () => fireEvent.click(screen.getByRole('button', { name: 'submit' })),
        'street required',
      ],
      [
        'clear an error',
        () => fireEvent.click(screen.getByRole('button', { name: 'clear' })),
        'no city error',
      ],
    ])('%s with a frozen errors prop', async (_, action, message) => {
      type FormValues = { address: { city: string; street: string } };
      const onSubmit = jest.fn();

      const Form = ({ errors }: { errors: FieldErrors<FormValues> }) => {
        const {
          register,
          handleSubmit,
          clearErrors,
          formState: { errors: formErrors, isSubmitting },
        } = useForm<FormValues>({
          mode: 'onChange',
          errors,
          shouldFocusError: false,
        });

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            <input
              {...register('address.street', { required: 'street required' })}
            />
            <p>{formErrors.address?.street?.message}</p>
            <p>{formErrors.address?.city?.message || 'no city error'}</p>
            <p>{isSubmitting ? 'submitting' : 'idle'}</p>
            <button type="button" onClick={() => clearErrors('address.city')}>
              clear
            </button>
            <button>submit</button>
          </form>
        );
      };

      const { rerender } = render(<Form errors={{}} />);

      rerender(
        <Form
          errors={Object.freeze({
            address: Object.freeze({
              city: Object.freeze({ type: 'server', message: 'unknown city' }),
            }),
          })}
        />,
      );
      expect(screen.getByText('unknown city')).toBeVisible();

      action();

      expect(await screen.findByText(message)).toBeVisible();
      expect(screen.getByText('idle')).toBeVisible();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('validate a createFormControl whose errors option is frozen', async () => {
      type FormValues = { address: { city: string; street: string } };
      const { register, trigger, getFieldState } =
        createFormControl<FormValues>({
          errors: Object.freeze({
            address: Object.freeze({
              city: Object.freeze({ type: 'server', message: 'unknown city' }),
            }),
          }),
        });

      register('address.street', { required: 'street required' });

      expect(await trigger('address.street')).toBe(false);
      expect(getFieldState('address.street').error?.message).toBe(
        'street required',
      );
      expect(getFieldState('address.city').error?.message).toBe('unknown city');
    });
  });

  describe('handleChangeRef', () => {
    const Component = ({
      resolver,
      mode,
      rules = { required: 'required' },
      onSubmit = noop,
    }: {
      resolver?: any;
      mode?: 'onBlur' | 'onSubmit' | 'onChange';
      rules?: RegisterOptions<{ test: string }, 'test'>;
      onSubmit?: () => void;
    }) => {
      const internationalMethods = useForm<{ test: string }>({
        resolver,
        mode,
      });
      const {
        register,
        handleSubmit,
        formState: { errors, isValid, isDirty },
      } = internationalMethods;
      methods = internationalMethods;

      return (
        <div>
          <input type="text" {...register('test', resolver ? {} : rules)} />
          <span role="alert">
            {errors?.test?.message && errors.test.message}
          </span>
          <button onClick={handleSubmit(onSubmit)}>button</button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
        </div>
      );
    };
    let methods: UseFormReturn<{ test: string }>;

    describe('onSubmit mode', () => {
      it('not contain error if value is valid', async () => {
        const onSubmit = jest.fn();

        render(<Component onSubmit={onSubmit} />);

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        fireEvent.click(screen.getByRole('button'));

        await waitFor(() => expect(onSubmit).toHaveBeenCalled());

        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toBe('');

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        expect(alert.textContent).toBe('');
      });

      it('not contain error if name is invalid', async () => {
        const onSubmit = jest.fn();

        render(<Component onSubmit={onSubmit} />);

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        fireEvent.click(screen.getByRole('button'));

        await waitFor(() => expect(onSubmit).toHaveBeenCalled());

        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toBe('');

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'wrongName', value: '' },
        });

        expect(alert.textContent).toBe('');
      });

      it('contain error if value is invalid with revalidateMode is onChange', async () => {
        const onSubmit = jest.fn();

        render(<Component onSubmit={onSubmit} />);

        const input = screen.getByRole('textbox');

        fireEvent.input(input, { target: { name: 'test', value: 'test' } });

        fireEvent.click(screen.getByRole('button'));

        await waitFor(() => expect(onSubmit).toHaveBeenCalled());

        expect(screen.getByRole('alert').textContent).toBe('');

        fireEvent.input(input, { target: { name: 'test', value: '' } });

        await waitFor(() =>
          expect(screen.getByRole('alert').textContent).toBe('required'),
        );
      });

      it('not call reRender method if the current error is the same as the previous error', async () => {
        render(<Component />);

        const input = screen.getByRole('textbox');

        fireEvent.input(input, { target: { name: 'test', value: '' } });

        fireEvent.click(screen.getByRole('button'));

        await waitFor(() =>
          expect(screen.getByRole('alert').textContent).toBe('required'),
        );

        fireEvent.input(input, { target: { name: 'test', value: '' } });

        expect(screen.getByRole('alert').textContent).toBe('required');
      });

      it('set name to formState.touchedFields when formState.touchedFields is defined', async () => {
        const onSubmit = jest.fn();

        render(<Component onSubmit={onSubmit} rules={{}} />);

        methods.formState.touchedFields;

        fireEvent.click(screen.getByRole('button'));

        await waitFor(() => expect(onSubmit).toHaveBeenCalled());

        fireEvent.blur(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        await waitFor(() =>
          expect(methods.formState.touchedFields).toEqual({
            test: true,
          }),
        );
        expect(screen.getByRole('alert').textContent).toBe('');
      });

      // check https://github.com/react-hook-form/react-hook-form/issues/2153
      it('perform correct behavior when reValidateMode is onBlur', async () => {
        const onSubmit = jest.fn();

        const Component = () => {
          const {
            register,
            handleSubmit,
            formState: { errors },
          } = useForm<{
            test: string;
          }>({
            reValidateMode: 'onBlur',
          });
          return (
            <form onSubmit={handleSubmit(onSubmit)}>
              <input type="text" {...register('test', { required: true })} />
              {errors.test && <span role="alert">required</span>}
              <button>submit</button>
            </form>
          );
        };

        render(<Component />);

        fireEvent.input(screen.getByRole('textbox'), {
          target: {
            value: 'test',
          },
        });

        fireEvent.click(screen.getByRole('button', { name: /submit/i }));

        await waitFor(() => expect(onSubmit).toHaveBeenCalled());

        fireEvent.input(screen.getByRole('textbox'), {
          target: { value: '' },
        });

        expect(screen.queryByRole('alert')).not.toBeInTheDocument();

        fireEvent.blur(screen.getByRole('textbox'));

        expect(await screen.findByRole('alert')).toBeVisible();
      });
    });

    describe('onChange', () => {
      it('display error with onChange', async () => {
        render(<Component mode="onChange" />);

        fireEvent.change(screen.getByRole('textbox'), {
          target: {
            value: 'test',
          },
        });

        await waitFor(() => screen.getByText('valid'));

        fireEvent.change(screen.getByRole('textbox'), {
          target: {
            value: '',
          },
        });

        await waitFor(() =>
          expect(screen.getByRole('alert').textContent).toBe('required'),
        );
      });

      it('display error with onSubmit', async () => {
        render(<Component mode="onChange" />);

        fireEvent.click(screen.getByRole('button'));

        await waitFor(() =>
          expect(screen.getByRole('alert').textContent).toBe('required'),
        );
      });

      it('not display error with onBlur', async () => {
        render(<Component mode="onChange" />);

        fireEvent.blur(screen.getByRole('textbox'), {
          target: {
            value: '',
          },
        });

        expect(screen.getByRole('alert').textContent).toBe('');
      });
    });

    describe('onBlur', () => {
      it('display error with onBlur', async () => {
        render(<Component mode="onBlur" />);

        fireEvent.blur(screen.getByRole('textbox'), {
          target: {
            value: '',
          },
        });

        await waitFor(() =>
          expect(screen.getByRole('alert').textContent).toBe('required'),
        );
      });

      it('display error with onSubmit', async () => {
        render(<Component mode="onBlur" />);

        fireEvent.click(screen.getByRole('button'));

        await waitFor(() =>
          expect(screen.getByRole('alert').textContent).toBe('required'),
        );
      });

      it('not display error with onChange', async () => {
        render(<Component mode="onBlur" />);

        fireEvent.input(screen.getByRole('textbox'), {
          target: {
            value: '',
          },
        });

        expect(screen.getByRole('alert').textContent).toBe('');
      });
    });

    describe('with watch', () => {
      it('be return undefined or null value', () => {
        const { result } = renderHook(() =>
          useForm<{
            test: string | null;
            test1?: string;
          }>(),
        );

        result.current.register('test');
        result.current.register('test1');

        act(() => {
          result.current.setValue('test', null);
        });

        act(() => {
          result.current.setValue('test1', undefined);
        });

        const test = result.current.watch('test');
        const test1 = result.current.watch('test1');

        expect(test).toBeNull();
        expect(test1).toBeUndefined();
      });

      it('be called reRender method if isWatchAllRef is true', async () => {
        let watchedField: any;
        const Component = () => {
          const { register, handleSubmit, watch } = useForm<{
            test: string;
          }>();
          watchedField = watch();
          return (
            <form onSubmit={handleSubmit(noop)}>
              <input {...register('test')} />
              <button>button</button>
            </form>
          );
        };
        render(<Component />);

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        expect(watchedField).toEqual({ test: 'test' });
      });

      it('be called reRender method if field is watched', async () => {
        let watchedField: any;
        const Component = () => {
          const { register, handleSubmit, watch } = useForm<{
            test: string;
          }>();
          watchedField = watch('test');
          return (
            <form onSubmit={handleSubmit(noop)}>
              <input {...register('test')} />
              <button>button</button>
            </form>
          );
        };
        render(<Component />);

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        expect(watchedField).toBe('test');
      });

      it('be called reRender method if array field is watched', async () => {
        let watchedField: any;
        const Component = () => {
          const { register, handleSubmit, watch } = useForm<{
            test: string[];
          }>();
          watchedField = watch('test');
          return (
            <form onSubmit={handleSubmit(noop)}>
              <input {...register('test.0')} />
              <input {...register('test.1')} />
              <input {...register('test.2')} />
              <button>button</button>
            </form>
          );
        };
        render(<Component />);

        fireEvent.input(screen.getAllByRole('textbox')[0], {
          target: { name: 'test.0', value: 'test' },
        });

        expect(watchedField).toEqual(['test', '', '']);
      });
    });

    describe('with resolver', () => {
      it('contain error if value is invalid with resolver', async () => {
        const resolver = jest.fn(async (data: any) => {
          if (data.test) {
            return { values: data, errors: {} };
          }
          return {
            values: data,
            errors: {
              test: {
                message: 'resolver error',
              },
            },
          };
        });

        render(<Component resolver={resolver} mode="onChange" />);

        methods.formState.isValid;

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });
        expect(await screen.findByText('dirty')).toBeVisible();
        expect(resolver).toHaveBeenCalled();

        expect(screen.getByRole('alert').textContent).toBe('');
        expect(methods.formState.isValid).toBeTruthy();

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: '' },
        });

        await waitFor(() => {
          expect(screen.getByRole('alert')).toHaveTextContent('resolver error');
        });
        expect(resolver).toHaveBeenCalled();
        expect(methods.formState.isValid).toBeFalsy();
      });

      it('with sync resolver it contain error if value is invalid with resolver', async () => {
        const resolver = jest.fn((data: any) => {
          if (data.test) {
            return { values: data, errors: {} };
          }
          return {
            values: data,
            errors: {
              test: {
                message: 'resolver error',
              },
            },
          };
        });

        render(<Component resolver={resolver} mode="onChange" />);

        methods.formState.isValid;

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        await waitFor(() => expect(methods.formState.isValid).toBe(true));
        expect(screen.getByRole('alert').textContent).toBe('');

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: '' },
        });

        expect(await screen.findByText('invalid')).toBeVisible();
        expect(methods.formState.isValid).toBe(false);
        expect(screen.getByRole('alert')).toHaveTextContent('resolver error');
        expect(resolver).toHaveBeenCalled();
      });

      it('make isValid change to false if it contain error that is not related name with onChange mode', async () => {
        const resolver = jest.fn(async (data: any) => {
          if (data.test) {
            return { values: data, errors: {} };
          }
          return {
            values: data,
            errors: {
              notRelatedName: {
                message: 'resolver error',
              },
            },
          };
        });

        render(<Component resolver={resolver} mode="onChange" />);

        methods.formState.isValid;

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: 'test' },
        });

        await waitFor(() => expect(methods.formState.isValid).toBeTruthy());
        expect(screen.getByRole('alert').textContent).toBe('');

        fireEvent.input(screen.getByRole('textbox'), {
          target: { name: 'test', value: '' },
        });

        await waitFor(() => expect(methods.formState.isValid).toBeFalsy());
        expect(resolver).toHaveBeenCalled();
        expect(screen.getByRole('alert').textContent).toBe('');
      });

      it("call the resolver with the field being validated when an input's value change", async () => {
        const resolver = jest.fn((values: any) => ({ values, errors: {} }));
        const onSubmit = jest.fn();

        render(
          <Component resolver={resolver} onSubmit={onSubmit} mode="onChange" />,
        );

        expect(await screen.findByText('valid')).toBeVisible();

        const input = screen.getByRole('textbox');

        expect(resolver).toHaveBeenCalledWith(
          {
            test: '',
          },
          undefined,
          {
            criteriaMode: undefined,
            fields: {
              test: {
                mount: true,
                name: 'test',
                ref: input,
              },
            },
            names: ['test'],
            shouldUseNativeValidation: undefined,
          },
        );

        resolver.mockClear();

        fireEvent.input(input, {
          target: { name: 'test', value: 'test' },
        });

        expect(await screen.findByText('dirty')).toBeVisible();

        expect(resolver).toHaveBeenCalledWith(
          {
            test: 'test',
          },
          undefined,
          {
            criteriaMode: undefined,
            fields: {
              test: {
                mount: true,
                name: 'test',
                ref: input,
              },
            },
            names: ['test'],
            shouldUseNativeValidation: undefined,
          },
        );

        resolver.mockClear();

        fireEvent.click(screen.getByText(/button/i));

        await waitFor(() => expect(onSubmit).toHaveBeenCalled());

        expect(resolver).toHaveBeenCalledWith(
          {
            test: 'test',
          },
          undefined,
          {
            criteriaMode: undefined,
            fields: {
              test: {
                mount: true,
                name: 'test',
                ref: input,
              },
            },
            names: ['test'],
            shouldUseNativeValidation: undefined,
          },
        );
      });

      it('call the resolver with the field being validated when `trigger` is called', async () => {
        const resolver = jest.fn((values: any) => ({ values, errors: {} }));
        const defaultValues = { test: { sub: 'test' }, test1: 'test1' };

        const { result } = renderHook(() =>
          useForm<typeof defaultValues>({
            mode: VALIDATION_MODE.onChange,
            resolver,
            defaultValues,
          }),
        );

        expect(resolver).not.toHaveBeenCalled();

        await act(async () => {
          await result.current.register('test.sub');
          await result.current.register('test1');
        });

        await act(async () => {
          result.current.trigger('test.sub');
        });

        const fields = {
          test: {
            sub: {
              mount: true,
              name: 'test.sub',
              ref: { name: 'test.sub' },
            },
          },
          test1: {
            mount: true,
            name: 'test1',
            ref: {
              name: 'test1',
            },
          },
        };

        expect(resolver).toHaveBeenCalledWith(defaultValues, undefined, {
          criteriaMode: undefined,
          fields: { test: fields.test },
          names: ['test.sub'],
        });

        await act(async () => {
          result.current.trigger();
        });

        expect(resolver).toHaveBeenNthCalledWith(2, defaultValues, undefined, {
          criteriaMode: undefined,
          fields,
          names: ['test.sub', 'test1'],
        });

        await act(async () => {
          result.current.trigger(['test.sub', 'test1']);
        });

        expect(resolver).toHaveBeenNthCalledWith(3, defaultValues, undefined, {
          criteriaMode: undefined,
          fields,
          names: ['test.sub', 'test1'],
        });
      });
    });
  });

  describe('when mode or reValidateMode changes', () => {
    it('use updated mode and reValidateMode inside of onChange handler', async () => {
      const resolver = jest.fn(async (data: any) => ({
        values: data,
        errors: {},
      }));
      const Form = () => {
        const [mode, setMode] = React.useState<Mode>('onChange');
        const [reValidateMode, setReValidateMode] =
          React.useState<Exclude<Mode, 'onTouched' | 'all'>>('onBlur');
        const { register, handleSubmit } = useForm<{ test: string }>({
          mode,
          reValidateMode,
          resolver,
        });
        return (
          <form onSubmit={handleSubmit(noop)}>
            <input {...register('test')} type="text" />
            <button
              type="button"
              onClick={() => {
                setMode('onTouched');
                setReValidateMode('onChange');
              }}
            >
              Update Validation Mode
            </button>
            <input type="submit" />
          </form>
        );
      };

      render(<Form />);

      fireEvent.click(
        screen.getByRole('button', { name: /update validation mode/i }),
      );

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: 'test',
        },
      });
      expect(resolver).toHaveBeenCalledTimes(0);

      fireEvent.blur(screen.getByRole('textbox'), {
        target: {
          value: 'test',
        },
      });
      expect(resolver).toHaveBeenCalledTimes(1);

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: 'test1',
        },
      });
      expect(resolver).toHaveBeenCalledTimes(2);

      fireEvent.click(screen.getByRole('button', { name: /submit/i }));
      await waitFor(() => expect(resolver).toHaveBeenCalledTimes(3));

      fireEvent.blur(screen.getByRole('textbox'), {
        target: {
          value: 'test1',
        },
      });
      expect(resolver).toHaveBeenCalledTimes(3);

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: 'test12',
        },
      });
      expect(resolver).toHaveBeenCalledTimes(4);
    });
  });

  describe('updateValid', () => {
    it('be called resolver with default values if default value is defined', async () => {
      type FormValues = {
        test: string;
      };

      const resolver = jest.fn(async (data: FormValues) => {
        return {
          values: data,
          errors: {},
        };
      });

      const { result } = renderHook(() =>
        useForm<FormValues>({
          resolver,
          defaultValues: { test: 'default' },
        }),
      );

      const { ref } = result.current.register('test');

      isFunction(ref) &&
        ref({
          target: {
            value: '',
          },
        });

      await act(async () => {
        await result.current.trigger();
      });

      expect(resolver).toHaveBeenCalledWith(
        {
          test: 'default',
        },
        undefined,
        {
          criteriaMode: undefined,
          fields: {
            test: {
              mount: true,
              name: 'test',
              ref: {
                target: {
                  value: '',
                },
                value: 'default',
              },
            },
          },
          names: ['test'],
        },
      );
    });

    it('be called resolver with field values if value is undefined', async () => {
      type FormValues = {
        test: string;
      };

      const resolver = jest.fn(async (data: FormValues) => {
        return {
          values: data,
          errors: {},
        };
      });

      const { result } = renderHook(() =>
        useForm<FormValues>({
          resolver,
        }),
      );

      result.current.register('test');

      result.current.setValue('test', 'value');

      result.current.trigger();

      expect(resolver).toHaveBeenCalledWith({ test: 'value' }, undefined, {
        criteriaMode: undefined,
        fields: {
          test: {
            mount: true,
            name: 'test',
            ref: { name: 'test', value: 'value' },
          },
        },
        names: ['test'],
      });
    });
  });

  describe('mode with onTouched', () => {
    it('validate form only when input is been touched', async () => {
      const Component = () => {
        const {
          register,
          formState: { errors },
        } = useForm<{
          test: string;
        }>({
          mode: 'onTouched',
        });

        return (
          <>
            <input
              type="text"
              {...register('test', { required: 'This is required.' })}
            />
            {errors.test?.message}
          </>
        );
      };

      render(<Component />);

      const input = screen.getByRole('textbox');

      fireEvent.focus(input);

      fireEvent.blur(input);

      expect(await screen.findByText('This is required.')).toBeVisible();

      fireEvent.input(input, {
        target: {
          value: 'test',
        },
      });

      await waitFor(() =>
        expect(screen.queryByText('This is required.')).not.toBeInTheDocument(),
      );

      fireEvent.input(input, {
        target: {
          value: '',
        },
      });

      expect(await screen.findByText('This is required.')).toBeVisible();
    });

    it('validate onFocusout event', async () => {
      const Component = () => {
        const {
          register,
          formState: { errors },
        } = useForm<{
          test: string;
        }>({
          mode: 'onTouched',
        });

        return (
          <>
            <input
              type="text"
              {...register('test', { required: 'This is required.' })}
            />
            {errors.test?.message}
          </>
        );
      };

      render(<Component />);

      const input = screen.getByRole('textbox');

      fireEvent.focus(input);

      fireEvent.focusOut(input);

      expect(await screen.findByText('This is required.')).toBeVisible();

      fireEvent.input(input, {
        target: {
          value: 'test',
        },
      });

      await waitFor(() =>
        expect(screen.queryByText('This is required.')).not.toBeInTheDocument(),
      );

      fireEvent.input(input, {
        target: {
          value: '',
        },
      });

      expect(await screen.findByText('This is required.')).toBeVisible();
    });
  });

  describe('with schema validation', () => {
    it('trigger and clear errors for group errors object', async () => {
      let errorsObject = {};

      const Component = () => {
        const {
          formState: { errors },
          register,
          handleSubmit,
        } = useForm<{
          checkbox: string[];
        }>({
          mode: 'onChange',
          resolver: (data) => {
            return {
              errors: {
                ...(data.checkbox.every((value) => !value)
                  ? { checkbox: { type: 'error', message: 'wrong' } }
                  : {}),
              },
              values: {},
            };
          },
        });
        errorsObject = errors;

        return (
          <form onSubmit={handleSubmit(noop)}>
            {[1, 2, 3].map((value, index) => (
              <div key={`test.${index}`}>
                <label
                  htmlFor={`checkbox.${index}`}
                >{`checkbox.${index}`}</label>
                <input
                  type={'checkbox'}
                  key={index}
                  id={`checkbox.${index}`}
                  {...register(`checkbox.${index}` as const)}
                  value={value}
                />
              </div>
            ))}

            <button>Submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByLabelText('checkbox.0'));

      fireEvent.click(screen.getByLabelText('checkbox.0'));

      await waitFor(() =>
        expect(errorsObject).toEqual({
          checkbox: { type: 'error', message: 'wrong' },
        }),
      );

      fireEvent.click(screen.getByLabelText('checkbox.0'));

      await waitFor(() => expect(errorsObject).toEqual({}));

      fireEvent.click(screen.getByLabelText('checkbox.0'));

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(errorsObject).toEqual({
          checkbox: { type: 'error', message: 'wrong' },
        }),
      );

      fireEvent.click(screen.getByLabelText('checkbox.0'));

      await waitFor(() => expect(errorsObject).toEqual({}));
    });

    it('not clear errors for non checkbox parent inputs', async () => {
      let errorsObject = {};

      const Component = () => {
        const {
          formState: { errors },
          register,
          handleSubmit,
        } = useForm<{
          checkbox: [{ test: string }, { test1: string }];
        }>({
          mode: 'onChange',
          resolver: (data) => {
            return {
              errors: {
                ...(!data.checkbox[0].test || !data.checkbox[1].test1
                  ? {
                      checkbox: [
                        {
                          ...(!data.checkbox[0].test
                            ? { test: { type: 'error', message: 'wrong' } }
                            : {}),
                          ...(!data.checkbox[1].test1
                            ? { test1: { type: 'error', message: 'wrong' } }
                            : {}),
                        },
                      ],
                    }
                  : {}),
              },
              values: {},
            };
          },
        });
        errorsObject = errors;

        return (
          <form onSubmit={handleSubmit(noop)}>
            <input type={'checkbox'} {...register(`checkbox.0.test`)} />

            <input {...register(`checkbox.1.test1`)} />
            <button>Submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(errorsObject).toEqual({
          checkbox: [
            {
              test: { type: 'error', message: 'wrong' },
              test1: { type: 'error', message: 'wrong' },
            },
          ],
        }),
      );

      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(errorsObject).toEqual({
          checkbox: [
            {
              test1: { type: 'error', message: 'wrong' },
            },
          ],
        }),
      );
    });

    it('have formState.isValid equals true with defined default values after executing resolver', async () => {
      const Toggle = () => {
        const [toggle, setToggle] = React.useState(false);

        const { register, formState } = useForm({
          defaultValues: { test: 'Test' },
          mode: 'onChange',
          resolver: async (
            values,
          ): Promise<ResolverResult<{ test: string }>> => {
            if (!values.test) {
              return {
                values: {},
                errors: {
                  test: {
                    type: 'required',
                  },
                },
              };
            }

            return {
              values,
              errors: {},
            };
          },
        });

        return (
          <>
            <button onClick={() => setToggle(!toggle)}>Toggle</button>
            {toggle && <input id="test" {...register('test')} />}
            <button disabled={!formState.isValid}>Submit</button>
          </>
        );
      };

      render(<Toggle />);

      const toggle = () => fireEvent.click(screen.getByText('Toggle'));

      toggle();

      await waitFor(() => expect(screen.getByText('Submit')).toBeEnabled());

      toggle();
      toggle();

      expect(screen.getByText('Submit')).toBeEnabled();
    });
  });

  describe('control', () => {
    it('does not change across re-renders', () => {
      let control;

      const Component = () => {
        const form = useForm<{
          test: string;
        }>();

        control = form.control;

        return (
          <>
            <input type="text" {...form.register('test')} />
          </>
        );
      };

      const { rerender } = render(<Component />);

      const firstRenderControl = control;

      rerender(<Component />);

      const secondRenderControl = control;

      expect(Object.is(firstRenderControl, secondRenderControl)).toBe(true);
    });
  });

  describe('when input is not registered', () => {
    it('trigger not throw warn', async () => {
      const { result } = renderHook(() =>
        useForm<{
          test: string;
        }>(),
      );

      await act(async () =>
        expect(await result.current.trigger('test')).toBeTruthy(),
      );
    });
  });

  it('update isValidating form and field states correctly', async () => {
    jest.useFakeTimers();

    let formState = {} as FormState<FieldValues>;
    let getFieldState = {} as UseFormGetFieldState<FieldValues>;
    const App = () => {
      const [stateValidation, setStateValidation] = React.useState(false);
      const {
        register,
        formState: tmpFormState,
        getFieldState: tmpGetFieldState,
      } = useForm({ mode: 'all' });
      formState = tmpFormState;
      getFieldState = tmpGetFieldState;

      formState.isValidating;

      return (
        <div>
          <p>stateValidation: {String(stateValidation)}</p>
          <form>
            <input
              {...register('lastName', {
                required: true,
                validate: () => {
                  setStateValidation(true);
                  return new Promise((resolve) => {
                    setTimeout(() => {
                      setStateValidation(false);
                      resolve(true);
                    }, 5000);
                  });
                },
              })}
              placeholder="async"
            />

            <input
              {...register('firstName', { required: true })}
              placeholder="required"
            />
          </form>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('async'), {
      target: { value: 'test' },
    });
    fireEvent.change(screen.getByPlaceholderText('required'), {
      target: { value: 'test' },
    });

    expect(formState.isValidating).toBe(true);
    expect(formState.validatingFields).toStrictEqual({
      lastName: true,
      firstName: true,
    });
    expect(getFieldState('lastName').isValidating).toBe(true);
    expect(getFieldState('firstName').isValidating).toBe(true);
    screen.getByText('stateValidation: true');

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    expect(formState.isValidating).toBe(true);
    expect(formState.validatingFields).toStrictEqual({
      lastName: true,
    });
    expect(getFieldState('lastName').isValidating).toBe(true);
    expect(getFieldState('firstName').isValidating).toBe(false);
    screen.getByText('stateValidation: true');

    await act(async () => {
      jest.advanceTimersByTime(4000);
    });

    expect(formState.isValidating).toBe(false);
    expect(formState.validatingFields).toStrictEqual({});
    expect(getFieldState('lastName').isValidating).toBe(false);
    expect(getFieldState('firstName').isValidating).toBe(false);
    screen.getByText('stateValidation: false');
  });

  it('update isValidating without subscribing to validatingFields', async () => {
    const App = () => {
      const {
        register,
        handleSubmit,
        formState: { isValidating },
      } = useForm();

      return (
        <form onSubmit={handleSubmit(noop)}>
          {isValidating && <p>is validating</p>}
          <input
            {...register('firstName', {
              validate: {
                asyncMinLengthValidator: async (value) => {
                  await sleep(2000);
                  return value.length > 3;
                },
                customMinLength: (value) => value.length > 1,
              },
              required: true,
            })}
            placeholder="First name"
          />
          <input type="submit" />
        </form>
      );
    };

    render(<App />);

    fireEvent.input(screen.getByPlaceholderText('First name'), {
      target: { value: 'test' },
    });
    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(screen.getByText('is validating')).toBeVisible();
    });

    await act(async () => {
      jest.advanceTimersByTime(2000);
    });

    await waitFor(() => {
      expect(screen.queryByText('is validating')).not.toBeInTheDocument();
    });
  });

  it('correctly handle multiple async validation triggers', async () => {
    jest.useFakeTimers();

    let formState = {} as FormState<FieldValues>;
    let getFieldState = {} as UseFormGetFieldState<FieldValues>;
    const App = () => {
      const [stateValidation, setStateValidation] = React.useState(false);
      const {
        register,
        formState: tmpFormState,
        getFieldState: tmpGetFieldState,
      } = useForm({ mode: 'onChange' });
      formState = tmpFormState;
      getFieldState = tmpGetFieldState;

      formState.validatingFields;
      formState.isDirty;

      return (
        <div>
          <p>stateValidation: {String(stateValidation)}</p>
          <form>
            <input
              {...register('lastName', {
                required: true,
                validate: () => {
                  setStateValidation(true);
                  return new Promise((resolve) => {
                    setTimeout(() => {
                      setStateValidation(false);
                      resolve(true);
                    }, 2000);
                  });
                },
              })}
              placeholder="async"
            />
          </form>
        </div>
      );
    };

    render(<App />);

    expect(formState.validatingFields).toStrictEqual({});
    expect(formState.isDirty).toStrictEqual(false);
    expect(formState.dirtyFields).toStrictEqual({});
    expect(getFieldState('lastName').isDirty).toStrictEqual(false);

    fireEvent.change(screen.getByPlaceholderText('async'), {
      target: { value: 'test' },
    });

    expect(formState.isDirty).toStrictEqual(true);
    expect(formState.dirtyFields).toStrictEqual({ lastName: true });
    expect(getFieldState('lastName').isDirty).toStrictEqual(true);

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    expect(formState.validatingFields).toStrictEqual({ lastName: true });

    fireEvent.change(screen.getByPlaceholderText('async'), {
      target: { value: 'test1' },
    });

    expect(formState.validatingFields).toStrictEqual({ lastName: true });
    expect(getFieldState('lastName').isValidating).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(1500);
    });

    expect(formState.validatingFields).toStrictEqual({});
    expect(getFieldState('lastName').isValidating).toBe(false);
  });

  it('update isValidating to true when using with resolver', async () => {
    jest.useFakeTimers();

    let formState = {} as FormState<FieldValues>;
    let getFieldState = {} as UseFormGetFieldState<FieldValues>;
    const App = () => {
      const {
        register,
        formState: tmpFormState,
        getFieldState: tmpGetFieldState,
      } = useForm<{
        firstName: string;
        lastName: string;
      }>({
        mode: 'all',
        defaultValues: {
          lastName: '',
          firstName: '',
        },
        resolver: async () => {
          await sleep(2000);

          return {
            errors: {},
            values: {},
          };
        },
      });
      getFieldState = tmpGetFieldState;
      formState = tmpFormState;

      formState.isValidating;

      return (
        <div>
          <input {...register('lastName')} placeholder="async" />
          <input {...register('firstName')} placeholder="required" />
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('async'), {
      target: { value: 'test' },
    });
    fireEvent.change(screen.getByPlaceholderText('async'), {
      target: { value: 'test1' },
    });
    fireEvent.change(screen.getByPlaceholderText('required'), {
      target: { value: 'test2' },
    });
    fireEvent.change(screen.getByPlaceholderText('required'), {
      target: { value: 'test3' },
    });

    expect(formState.isValidating).toBe(true);
    expect(formState.validatingFields).toStrictEqual({
      lastName: true,
      firstName: true,
    });
    expect(getFieldState('lastName').isValidating).toBe(true);
    expect(getFieldState('firstName').isValidating).toBe(true);

    await act(async () => {
      jest.runAllTimers();
    });

    expect(formState.isValidating).toBe(false);
    expect(formState.validatingFields).toStrictEqual({});
    expect(getFieldState('lastName').isValidating).toBe(false);
    expect(getFieldState('firstName').isValidating).toBe(false);
  });

  it('remove field from validatingFields on unregister', async () => {
    jest.useFakeTimers();
    let unregister: UseFormUnregister<FieldValues>;
    let formState = {} as FormState<FieldValues>;
    const App = () => {
      const {
        register,
        unregister: tmpUnregister,
        formState: tmpFormState,
      } = useForm({ mode: 'all' });
      unregister = tmpUnregister;
      formState = tmpFormState;

      formState.validatingFields;

      return (
        <div>
          <form>
            <input
              {...register('firstName', {
                required: true,
              })}
              placeholder="firstName"
            />
          </form>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: { value: 'test' },
    });

    expect(formState.validatingFields).toEqual({ firstName: true });
    await act(async () => {
      unregister('firstName');
      jest.runAllTimers();
    });
    expect(formState.validatingFields).toEqual({});
  });

  it('update defaultValues async', async () => {
    const App = () => {
      const {
        register,
        formState: { isLoading },
      } = useForm<{
        test: string;
      }>({
        defaultValues: async () => {
          await sleep(100);

          return {
            test: 'test',
          };
        },
      });

      return (
        <form>
          <input {...register('test')} />
          <p>{isLoading ? 'loading...' : 'done'}</p>
        </form>
      );
    };

    render(<App />);

    await waitFor(() => {
      screen.getByText('loading...');
    });

    await waitFor(() => {
      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        'test',
      );
    });

    await waitFor(() => {
      screen.getByText('done');
    });
  });

  it('keeps a reset and subsequent edits when async default values arrive late', async () => {
    const saved = { name: 'Jane' };
    let resolveDefaults!: (values: typeof saved) => void;
    const { result } = renderHook(() =>
      useForm({
        defaultValues: () =>
          new Promise<typeof saved>((resolve) => {
            resolveDefaults = resolve;
          }),
      }),
    );

    expect(result.current.formState.isLoading).toBe(true);
    act(() => result.current.reset(saved));
    act(() => result.current.setValue('name', 'Janet'));

    await act(async () => resolveDefaults({ name: 'Bill' }));

    expect(result.current.formState.isLoading).toBe(false);
    expect(result.current.getValues()).toEqual({ name: 'Janet' });
    expect(result.current.formState.defaultValues).toEqual(saved);
  });

  it('loads async default values after a state-only reset', async () => {
    const values = { name: 'Bill' };
    let resolveDefaults!: (data: typeof values) => void;
    const { result } = renderHook(() =>
      useForm({
        defaultValues: () =>
          new Promise<typeof values>((resolve) => {
            resolveDefaults = resolve;
          }),
      }),
    );

    expect(result.current.formState.isLoading).toBe(true);

    act(() =>
      result.current.reset(undefined, {
        keepValues: true,
        keepDefaultValues: true,
      }),
    );

    await act(async () => resolveDefaults(values));

    expect(result.current.formState.isLoading).toBe(false);
    expect(result.current.getValues()).toEqual(values);
    expect(result.current.formState.defaultValues).toEqual(values);
  });

  it('does not revive invalidated async defaults after a state-only reset', async () => {
    const saved = { name: 'Jane' };
    let resolveDefaults!: (data: typeof saved) => void;
    const { result } = renderHook(() =>
      useForm({
        defaultValues: () =>
          new Promise<typeof saved>((resolve) => {
            resolveDefaults = resolve;
          }),
      }),
    );

    expect(result.current.formState.isLoading).toBe(true);

    act(() => result.current.reset(saved));
    act(() =>
      result.current.reset(undefined, {
        keepValues: true,
        keepDefaultValues: true,
      }),
    );
    act(() => result.current.setValue('name', 'Janet'));

    await act(async () => resolveDefaults({ name: 'Bill' }));

    expect(result.current.formState.isLoading).toBe(false);
    expect(result.current.getValues()).toEqual({ name: 'Janet' });
    expect(result.current.formState.defaultValues).toEqual(saved);
  });

  it.each([
    ['a reset without values', undefined, {}],
    ['a reset with keepValues', undefined, { keepValues: true }],
    [
      'a reset with keepDefaultValues',
      { name: 'Jane' },
      { keepDefaultValues: true },
    ],
  ])(
    'loads async default values after %s',
    async (_, resetValues, resetOptions) => {
      const values = { name: 'Bill' };
      let resolveDefaults!: (data: typeof values) => void;
      const { result } = renderHook(() =>
        useForm({
          defaultValues: () =>
            new Promise<typeof values>((resolve) => {
              resolveDefaults = resolve;
            }),
        }),
      );

      expect(result.current.formState.isLoading).toBe(true);
      act(() => result.current.reset(resetValues, resetOptions));

      await act(async () => resolveDefaults(values));

      expect(result.current.formState.isLoading).toBe(false);
      expect(result.current.getValues()).toEqual(values);
      expect(result.current.formState.defaultValues).toEqual(values);
      expect(result.current.formState.isDirty).toBe(false);
    },
  );

  describe('when values is provided with async default values', () => {
    type FormValues = { name: string };

    it('does not load the default values when values is an equal new object', async () => {
      const defaultValues = jest.fn(
        () => new Promise<FormValues>(() => undefined),
      );
      const { result, rerender } = renderHook(() =>
        useForm<FormValues>({ defaultValues, values: { name: 'Jane' } }),
      );

      act(() => result.current.setValue('name', 'Janet'));
      rerender();
      await act(async () => undefined);

      expect(defaultValues).not.toHaveBeenCalled();
      expect(result.current.getValues()).toEqual({ name: 'Janet' });
      expect(result.current.formState.defaultValues).toEqual({ name: 'Jane' });
    });

    it('keeps the edits when values arrives after the default values', async () => {
      const defaultValues = jest.fn(async () => ({ name: 'Bill' }));
      const App = ({ name }: { name?: string }) => {
        const { register } = useForm<FormValues>({
          defaultValues,
          values: name ? { name } : undefined,
        });

        return <input {...register('name')} />;
      };
      const { rerender } = render(<App />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await waitFor(() => expect(input.value).toBe('Bill'));
      // Later calls stay pending so that a regression fails instead of looping
      defaultValues.mockImplementation(() => new Promise(() => undefined));

      rerender(<App name="Jane" />);
      expect(input.value).toBe('Jane');

      fireEvent.change(input, { target: { value: 'Janet' } });
      rerender(<App name="Jane" />);
      await act(async () => undefined);

      expect(input.value).toBe('Janet');
      expect(defaultValues).toHaveBeenCalledTimes(1);
    });

    it('keeps values in StrictMode', async () => {
      const values = { name: 'Jane' };
      const defaultValues = jest.fn(async () => ({ name: 'Bill' }));
      const { result } = renderHook(
        () => useForm<FormValues>({ defaultValues, values }),
        { wrapper: React.StrictMode },
      );

      await act(async () => undefined);

      expect(defaultValues).not.toHaveBeenCalled();
      expect(result.current.getValues()).toEqual(values);
    });

    it('renders a Controller with values from the first render', () => {
      const rendered: unknown[] = [];
      const App = () => {
        const { control } = useForm<{ tags: string[] }>({
          defaultValues: () => new Promise(() => undefined),
          values: { tags: ['a'] },
        });

        return (
          <Controller
            control={control}
            name="tags"
            render={({ field }) => {
              rendered.push(field.value);
              return <p>{field.value.join()}</p>;
            }}
          />
        );
      };

      render(<App />);

      expect(rendered[0]).toEqual(['a']);
      screen.getByText('a');
    });

    it.each([false, true])(
      'stops loading once values is applied with an external formControl=%s',
      (isExternal) => {
        const defaultValues = () => new Promise<FormValues>(() => undefined);
        const formControl = isExternal
          ? createFormControl<FormValues>({ defaultValues }).formControl
          : undefined;
        const { result } = renderHook(() => {
          const { control, formState } = useForm<FormValues>({
            ...(formControl ? { formControl } : { defaultValues }),
            values: { name: 'Jane' },
          });

          return [formState.isLoading, useFormState({ control }).isLoading];
        });

        expect(result.current).toEqual([false, false]);
      },
    );

    it('applies the same values to a new formControl', async () => {
      const values = { name: 'Jane' };
      const createControl = (name: string) =>
        createFormControl<FormValues>({ defaultValues: async () => ({ name }) })
          .formControl;
      const { result, rerender } = renderHook(
        ({ formControl }) => useForm<FormValues>({ formControl, values }),
        { initialProps: { formControl: createControl('Bill') } },
      );

      rerender({ formControl: createControl('Bob') });
      await act(async () => undefined);

      expect(result.current.getValues()).toEqual(values);
    });

    it('loads the default values once values is removed', async () => {
      const defaultValues = jest.fn(async () => ({ name: 'Bill' }));
      const { result, rerender } = renderHook(
        ({ values }: { values?: FormValues }) =>
          useForm<FormValues>({ defaultValues, values }),
        {
          initialProps: { values: { name: 'Jane' } } as { values?: FormValues },
        },
      );

      expect(result.current.getValues()).toEqual({ name: 'Jane' });

      rerender({ values: undefined });
      await act(async () => undefined);

      expect(defaultValues).toHaveBeenCalledTimes(1);
      expect(result.current.getValues()).toEqual({ name: 'Bill' });
    });
  });

  it('update async default values for controlled components', async () => {
    const App = () => {
      const { control } = useForm<{
        test: string;
      }>({
        defaultValues: async () => {
          await sleep(100);

          return {
            test: 'test',
          };
        },
      });

      return (
        <form>
          <Controller
            control={control}
            render={({ field }) => <input {...field} />}
            defaultValue=""
            name={'test'}
          />
        </form>
      );
    };

    render(<App />);

    await waitFor(() => {
      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        'test',
      );
    });
  });

  it('update async form values', async () => {
    type FormValues = {
      test: string;
    };

    function Loader() {
      const [values, setValues] = React.useState<FormValues>({
        test: '',
      });

      const loadData = React.useCallback(async () => {
        await sleep(100);

        setValues({
          test: 'test',
        });
      }, []);

      React.useEffect(() => {
        loadData();
      }, [loadData]);

      return <App values={values} />;
    }

    const App = ({ values }: { values: FormValues }) => {
      const { register } = useForm({
        values,
      });

      return (
        <form>
          <input {...register('test')} />
        </form>
      );
    };

    render(<Loader />);

    await waitFor(() => {
      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        'test',
      );
    });
  });

  it('submit mounted values from values prop when shouldUnregister is true', async () => {
    const onSubmit = jest.fn();
    const onInvalid = jest.fn();

    const App = () => {
      const { register, handleSubmit } = useForm<{
        firstName: string;
        age: string;
      }>({
        values: {
          firstName: 'test',
          age: '',
        },
        shouldUnregister: true,
      });

      return (
        <form onSubmit={handleSubmit(onSubmit, onInvalid)}>
          <input {...register('firstName', { required: true })} />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    expect(screen.getByRole('textbox')).toHaveValue('test');

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        {
          firstName: 'test',
        },
        expect.anything(),
      ),
    );
    expect(onInvalid).not.toHaveBeenCalled();
  });

  it('use values prop over defaultValues with shouldUnregister and Controller (#12697)', async () => {
    const App = () => {
      const { control, handleSubmit } = useForm<{
        firstName: string;
      }>({
        shouldUnregister: true,
        defaultValues: {
          firstName: '1',
        },
        values: {
          firstName: '2',
        },
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <Controller
            name="firstName"
            control={control}
            render={({ field }) => <input {...field} />}
          />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('2');
    });
  });

  it('only update async form values which are not interacted', async () => {
    type FormValues = {
      test: string;
      test1: string;
    };

    function Loader() {
      const [values, setValues] = React.useState<FormValues>({
        test: '',
        test1: '',
      });

      const loadData = React.useCallback(async () => {
        await sleep(100);

        setValues({
          test: 'test',
          test1: 'data',
        });
      }, []);

      React.useEffect(() => {
        loadData();
      }, [loadData]);

      return <App values={values} />;
    }

    const App = ({ values }: { values: FormValues }) => {
      const { register } = useForm({
        values,
        resetOptions: {
          keepDirtyValues: true,
        },
      });

      return (
        <form>
          <input {...register('test')} />
          <input {...register('test1')} />
        </form>
      );
    };

    render(<Loader />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: {
        value: 'test1',
      },
    });

    await waitFor(() => {
      expect(
        (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
      ).toEqual('test1');
    });

    await waitFor(() => {
      expect(
        (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
      ).toEqual('data');
    });
  });

  it('not update isLoading when literal defaultValues are provided', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { test: 'default' } }),
    );

    expect(result.current.formState.isLoading).toBe(false);
  });

  it('update form values when values updates even with the same values', async () => {
    type FormValues = {
      firstName: string;
    };

    function App() {
      const [firstName, setFirstName] = React.useState('C');
      const values = React.useMemo(() => ({ firstName }), [firstName]);

      const {
        register,
        formState: { isDirty },
        watch,
      } = useForm<FormValues>({
        defaultValues: {
          firstName: 'C',
        },
        values,
        resetOptions: { keepDefaultValues: true },
      });
      const formValues = watch();

      return (
        <form>
          <button type="button" onClick={() => setFirstName('A')}>
            1
          </button>
          <button type="button" onClick={() => setFirstName('B')}>
            2
          </button>
          <button type="button" onClick={() => setFirstName('C')}>
            3
          </button>
          <input {...register('firstName')} placeholder="First Name" />
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <p>{formValues.firstName}</p>
          <input type="submit" />
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '1' }));

    await waitFor(() => {
      screen.getByText('A');
      screen.getByText('dirty');
    });

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    await waitFor(() => {
      screen.getByText('B');
      screen.getByText('dirty');
    });

    fireEvent.click(screen.getByRole('button', { name: '3' }));

    await waitFor(() => {
      screen.getByText('C');
      screen.getByText('pristine');
    });
  });

  it('update form values when rerendered values reuse an object reference', async () => {
    type FormValues = {
      home: { street: string };
      work: { street: string };
    };

    const { result, rerender } = renderHook(
      ({ values }: { values: FormValues }) => useForm<FormValues>({ values }),
      {
        initialProps: {
          values: { home: { street: 'a' }, work: { street: 'b' } },
        },
      },
    );

    expect(result.current.getValues('work.street')).toBe('b');

    const shared = { street: 'a' };
    rerender({ values: { home: shared, work: shared } });

    expect(result.current.getValues('work.street')).toBe('a');
  });

  it('keep defaultValues if set keep default values is true on reset option', async () => {
    type FormValues = {
      firstName: string;
    };

    function App() {
      const { register, formState } = useForm<FormValues>({
        defaultValues: {
          firstName: 'Alex',
        },
        values: {
          firstName: 'John',
        },
        resetOptions: { keepDefaultValues: true },
      });

      return (
        <form>
          <input {...register('firstName')} placeholder="First Name" />
          <div>{String(formState.isDirty)}</div>
          <input type="submit" />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'John' },
    });

    screen.getByText('true');

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Alex' },
    });

    screen.getByText('false');
  });

  it('change defaultValues if not reset options presented', async () => {
    type FormValues = {
      firstName: string;
    };

    function App() {
      const { register, formState } = useForm<FormValues>({
        defaultValues: {
          firstName: 'Alex',
        },
        values: {
          firstName: 'John',
        },
      });

      return (
        <form>
          <input {...register('firstName')} placeholder="First Name" />
          <div>{String(formState.isDirty)}</div>
          <input type="submit" />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Alex' },
    });

    screen.getByText('true');

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'John' },
    });

    screen.getByText('false');
  });

  it('disable the entire form inputs', async () => {
    function App() {
      const { register } = useForm({
        disabled: true,
        defaultValues: {
          lastName: '',
          firstName: '',
        },
      });

      return (
        <form>
          <input {...register('firstName')} placeholder="firstName" />
          <input {...register('lastName')} placeholder="lastName" />
        </form>
      );
    }

    render(<App />);

    await waitFor(() => {
      expect(
        (screen.getByPlaceholderText('firstName') as HTMLInputElement).disabled,
      ).toBeTruthy();
      expect(
        (screen.getByPlaceholderText('lastName') as HTMLInputElement).disabled,
      ).toBeTruthy();
    });
  });

  it('disable the entire form', () => {
    const App = () => {
      const [disabled, setDisabled] = useState(false);
      const { register, control } = useForm({
        disabled,
      });

      return (
        <form>
          <input
            type={'checkbox'}
            {...register('checkbox')}
            data-testid={'checkbox'}
          />
          <input type={'radio'} {...register('radio')} data-testid={'radio'} />
          <input type={'range'} {...register('range')} data-testid={'range'} />
          <select {...register('select')} data-testid={'select'} />
          <textarea {...register('textarea')} data-testid={'textarea'} />

          <Controller
            control={control}
            render={({ field }) => {
              return (
                <input disabled={field.disabled} data-testid={'controller'} />
              );
            }}
            name="test"
          />

          <button
            type="button"
            onClick={() => {
              setDisabled(!disabled);
            }}
          >
            Submit
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByTestId('checkbox')).toHaveAttribute('disabled');
    expect(screen.getByTestId('radio')).toHaveAttribute('disabled');
    expect(screen.getByTestId('range')).toHaveAttribute('disabled');
    expect(screen.getByTestId('select')).toHaveAttribute('disabled');
    expect(screen.getByTestId('textarea')).toHaveAttribute('disabled');
    expect(screen.getByTestId('controller')).toHaveAttribute('disabled');

    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByTestId('checkbox')).not.toBeDisabled();
    expect(screen.getByTestId('radio')).not.toBeDisabled();
    expect(screen.getByTestId('range')).not.toBeDisabled();
    expect(screen.getByTestId('select')).not.toBeDisabled();
    expect(screen.getByTestId('textarea')).not.toBeDisabled();
    expect(screen.getByTestId('controller')).not.toBeDisabled();
  });

  it('disable form inputs separately from its form', async () => {
    function App() {
      const { register } = useForm({
        disabled: false,
        defaultValues: {
          lastName: '',
          firstName: '',
        },
      });

      return (
        <form>
          <input
            {...register('firstName', { disabled: true })}
            placeholder="firstName"
          />
          <input
            {...register('lastName', { disabled: false })}
            placeholder="lastName"
          />
        </form>
      );
    }

    render(<App />);

    await waitFor(() => {
      expect(
        (screen.getByPlaceholderText('firstName') as HTMLInputElement).disabled,
      ).toBeTruthy();
      expect(
        (screen.getByPlaceholderText('lastName') as HTMLInputElement).disabled,
      ).toBeFalsy();
    });
  });

  it('be able to disable the entire form', async () => {
    const App = () => {
      const [disabled, setDisabled] = useState(false);
      const { register, handleSubmit } = useForm({
        disabled,
      });

      return (
        <form
          onSubmit={handleSubmit(async () => {
            setDisabled(true);
            await sleep(100);
            setDisabled(false);
          })}
        >
          <input
            type={'checkbox'}
            {...register('checkbox')}
            data-testid={'checkbox'}
          />
          <input type={'radio'} {...register('radio')} data-testid={'radio'} />
          <input type={'range'} {...register('range')} data-testid={'range'} />
          <select {...register('select')} data-testid={'select'} />
          <textarea {...register('textarea')} data-testid={'textarea'} />
          <button>Submit</button>
        </form>
      );
    };

    render(<App />);

    expect(
      (screen.getByTestId('textarea') as HTMLTextAreaElement).disabled,
    ).toBeFalsy();
    expect(
      (screen.getByTestId('range') as HTMLInputElement).disabled,
    ).toBeFalsy();
    expect(
      (screen.getByTestId('select') as HTMLInputElement).disabled,
    ).toBeFalsy();
    expect(
      (screen.getByTestId('textarea') as HTMLInputElement).disabled,
    ).toBeFalsy();

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(
        (screen.getByTestId('textarea') as HTMLTextAreaElement).disabled,
      ).toBeTruthy();
      expect(
        (screen.getByTestId('range') as HTMLInputElement).disabled,
      ).toBeTruthy();
      expect(
        (screen.getByTestId('select') as HTMLInputElement).disabled,
      ).toBeTruthy();
      expect(
        (screen.getByTestId('textarea') as HTMLInputElement).disabled,
      ).toBeTruthy();
    });

    await waitFor(() => {
      expect(
        (screen.getByTestId('textarea') as HTMLTextAreaElement).disabled,
      ).toBeFalsy();
      expect(
        (screen.getByTestId('range') as HTMLInputElement).disabled,
      ).toBeFalsy();
      expect(
        (screen.getByTestId('select') as HTMLInputElement).disabled,
      ).toBeFalsy();
      expect(
        (screen.getByTestId('textarea') as HTMLInputElement).disabled,
      ).toBeFalsy();
    });
  });

  it('disable inputs that do not re-render when the form is disabled', async () => {
    type FormValues = { text: string; radio: string };

    const Inputs = React.memo(function Inputs({
      register,
    }: {
      register: UseFormRegister<FormValues>;
    }) {
      return (
        <>
          <input {...register('text')} />
          <input type="radio" value="a" {...register('radio')} />
          <input type="radio" value="b" {...register('radio')} />
        </>
      );
    });

    const App = () => {
      const [disabled, setDisabled] = useState(false);
      const { register } = useForm<FormValues>({ disabled });

      return (
        <form>
          <Inputs register={register} />
          <button type="button" onClick={() => setDisabled(true)}>
            disable
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(screen.getByRole('textbox')).toBeDisabled();
      screen
        .getAllByRole('radio')
        .forEach((radio) => expect(radio).toBeDisabled());
    });
  });

  it('should sync validation and submission when inputs do not re-render', async () => {
    const { result, rerender } = renderHook(
      (disabled) =>
        useForm({ disabled, defaultValues: { text: '', locked: 'locked' } }),
      { initialProps: false },
    );
    const { register, handleSubmit, getFieldState } = result.current;
    const onSubmit = jest.fn();
    const submit = handleSubmit(onSubmit);

    render(
      <>
        <input {...register('text', { required: true })} />
        <input {...register('locked', { disabled: true })} />
      </>,
    );
    const [text, locked] = screen.getAllByRole('textbox');

    rerender(true);
    expect(text).toBeDisabled();
    expect(locked).toBeDisabled();
    await act(() => submit());
    expect(onSubmit).toHaveBeenCalledWith({}, undefined);

    rerender(false);
    expect(text).toBeEnabled();
    expect(locked).toBeDisabled();
    await act(() => submit());
    expect(getFieldState('text').error?.type).toBe('required');
    expect(onSubmit).toHaveBeenCalledTimes(1);

    fireEvent.change(text, { target: { value: 'bill' } });
    await act(() => submit());
    expect(onSubmit).toHaveBeenLastCalledWith({ text: 'bill' }, undefined);
  });

  it.each(['register', 'Controller'])(
    'should not submit a %s field with disabled false while the form is disabled',
    async (type) => {
      const onSubmit = jest.fn();

      function App({ show }: { show: boolean }) {
        const { register, control, handleSubmit } = useForm({
          disabled: true,
          defaultValues: { text: 'bill' },
        });

        return (
          <form onSubmit={handleSubmit((data) => onSubmit(data))}>
            {show &&
              (type === 'register' ? (
                <input {...register('text', { disabled: false })} />
              ) : (
                <Controller
                  control={control}
                  name="text"
                  disabled={false}
                  render={({ field }) => <input {...field} />}
                />
              ))}
            <button>submit</button>
          </form>
        );
      }

      const { rerender } = render(<App show={false} />);
      rerender(<App show />);

      expect(screen.getByRole('textbox')).toBeDisabled();
      await act(async () => {
        fireEvent.click(screen.getByRole('button'));
      });
      expect(onSubmit).toHaveBeenCalledWith({});
    },
  );

  it('allow submitting a form with disabled form fields', async () => {
    function App() {
      const { register, getFieldState, formState, handleSubmit } = useForm();

      return (
        <form onSubmit={handleSubmit(() => {})}>
          <input
            {...register('firstName', { disabled: true, required: true })}
            placeholder="firstName"
          />
          <p>
            {getFieldState('firstName', formState).error
              ? 'has error'
              : 'no error'}
          </p>
          <input type="submit" value="Submit" />
        </form>
      );
    }

    render(<App />);

    await act(() => {
      fireEvent.click(screen.getByRole('button'));
    });

    await waitFor(() => {
      expect(
        (screen.getByPlaceholderText('firstName') as HTMLInputElement).disabled,
      ).toBeTruthy();
      expect(
        screen.getByText('no error') as HTMLInputElement,
      ).toBeInTheDocument();
    });
  });

  describe('when given formControl', () => {
    it('accepts default values', async () => {
      type FormValues = {
        firstName: string;
      };

      const { register, handleSubmit, formControl } =
        createFormControl<FormValues>();

      function FormComponent({
        onSubmit,
        defaultValues,
      }: {
        defaultValues: FormValues;
        onSubmit: SubmitHandler<FormValues>;
      }) {
        useForm({
          formControl,
          defaultValues,
        });
        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            <input {...register('firstName')} placeholder="First Name" />
            <input type="submit" />
          </form>
        );
      }

      function App() {
        const [state, setState] = React.useState('');
        return (
          <div>
            <FormComponent
              defaultValues={{ firstName: 'Emilia' }}
              onSubmit={(data) => {
                setState(JSON.stringify(data));
              }}
            />
            <pre>{state}</pre>
          </div>
        );
      }

      render(<App />);

      const input = screen.getAllByRole<HTMLInputElement>('textbox')[0];
      expect(input.value).toBe('Emilia');

      fireEvent.input(input, { target: { value: 'abc' } });
      expect(input.value).toBe('abc');
    });

    it('reset useController value on remount with defaultValues', async () => {
      type FormValues = {
        firstName: string;
        lastName: string;
      };

      const { register, handleSubmit, formControl, control } =
        createFormControl<FormValues>();
      const onSubmit = jest.fn();

      function LastName() {
        const { field } = useController({
          control,
          name: 'lastName',
          rules: { required: true },
        });

        return <input {...field} placeholder="lastName" />;
      }

      function Form({
        onFormSubmit,
      }: {
        onFormSubmit: SubmitHandler<FormValues>;
      }) {
        useForm({
          formControl,
          defaultValues: {
            firstName: '',
            lastName: '',
          },
        });

        return (
          <form onSubmit={handleSubmit(onFormSubmit)}>
            <input {...register('firstName')} placeholder="firstName" />
            <LastName />
            <button type="submit">submit</button>
          </form>
        );
      }

      function App() {
        const [showForm, setShowForm] = React.useState(true);

        return showForm ? (
          <Form
            onFormSubmit={(data) => {
              onSubmit(data);
              setShowForm(false);
            }}
          />
        ) : (
          <button onClick={() => setShowForm(true)}>back</button>
        );
      }

      render(<App />);

      fireEvent.input(screen.getByPlaceholderText('firstName'), {
        target: { value: 'John' },
      });
      fireEvent.input(screen.getByPlaceholderText('lastName'), {
        target: { value: 'Doe' },
      });
      fireEvent.click(screen.getByText('submit'));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenNthCalledWith(1, {
          firstName: 'John',
          lastName: 'Doe',
        });
      });

      fireEvent.click(screen.getByText('back'));
      expect(
        (screen.getByPlaceholderText('lastName') as HTMLInputElement).value,
      ).toBe('');
      fireEvent.click(screen.getByText('submit'));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    });

    it('re-initialise when formControl prop reference changes (e.g. HMR/Fast Refresh)', async () => {
      type FormValues = {
        firstName: string;
      };

      const onSubmit = jest.fn();

      // Simulate initial module-level createFormControl call
      const { handleSubmit, formControl } = createFormControl<FormValues>({
        defaultValues: { firstName: '' },
      });

      function Form({
        ctrl,
        submit,
      }: {
        ctrl: typeof formControl;
        submit: typeof handleSubmit;
      }) {
        const { register } = useForm({ formControl: ctrl });
        return (
          <form onSubmit={submit(onSubmit)}>
            <input {...register('firstName')} placeholder="firstName" />
            <button type="submit">submit</button>
          </form>
        );
      }

      const { rerender } = render(
        <Form ctrl={formControl} submit={handleSubmit} />,
      );

      // Simulate Fast Refresh: module re-executes, producing new instances
      const next = createFormControl<FormValues>({
        defaultValues: { firstName: '' },
      });

      rerender(<Form ctrl={next.formControl} submit={next.handleSubmit} />);

      fireEvent.input(screen.getByPlaceholderText('firstName'), {
        target: { value: 'Bill' },
      });
      fireEvent.click(screen.getByText('submit'));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith(
          { firstName: 'Bill' },
          expect.any(Object),
        );
      });
    });

    itWithActivity(
      'should synchronize form state when an Activity subtree becomes visible for the first time',
      () => {
        type FormValues = { firstName: string };

        const { formControl, setError } = createFormControl<FormValues>({
          defaultValues: { firstName: '' },
        });

        const ActivityContent = () => {
          const { formState } = useForm<FormValues>({ formControl });

          return (
            <p>
              {formState.errors.firstName
                ? formState.errors.firstName.message
                : 'no error'}
            </p>
          );
        };

        const Component = () => {
          const [mode, setMode] = React.useState<'hidden' | 'visible'>(
            'hidden',
          );

          return (
            <>
              <button
                type={'button'}
                onClick={() =>
                  setError('firstName', { message: 'firstName is required' })
                }
              >
                Update
              </button>
              <button type={'button'} onClick={() => setMode('visible')}>
                Show
              </button>
              <Activity mode={mode}>
                <ActivityContent />
              </Activity>
            </>
          );
        };

        render(
          <React.StrictMode>
            <Component />
          </React.StrictMode>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Update' }));
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByText('firstName is required')).toBeVisible();
      },
    );

    describe('initial form state', () => {
      function renderForm<T extends FieldValues>(
        props: UseFormProps<T>,
        options?: RenderHookOptions<unknown>,
      ) {
        let initial!: FormState<T>;
        const { result, unmount } = renderHook(() => {
          const form = useForm(props);
          initial ??= form.formState;
          return form;
        }, options);

        return { initial, result, unmount };
      }

      it('shares the initial form state with useFormState in StrictMode', () => {
        const options = {
          defaultValues: { firstName: 'Bill' },
          disabled: true,
          errors: { firstName: { type: 'server' } },
        };
        const { formControl } = createFormControl(options);
        const onRender = jest.fn();

        renderHook(
          () => {
            const { control, formState } = useForm({ formControl });
            const state = useFormState({ control });

            onRender(
              [formState, state].map(({ defaultValues, disabled, errors }) => ({
                defaultValues,
                disabled,
                errors,
              })),
            );
          },
          { wrapper: React.StrictMode },
        );

        expect(onRender).toHaveBeenNthCalledWith(1, [options, options]);
        expect(onRender).toHaveBeenLastCalledWith([options, options]);
      });

      it('shares default values and tracks readiness for each hook', () => {
        const defaultValues = { firstName: 'Bill' };
        const { formControl } = createFormControl({ defaultValues });
        const first = renderForm({ formControl });
        const second = renderForm({ formControl });

        for (const { initial, result } of [first, second]) {
          expect(initial.defaultValues).toEqual(defaultValues);
          expect(initial.isReady).toBe(false);
          expect(result.current.formState.isReady).toBe(true);
        }
      });

      it('reflects field changes, submission and errors made before mount', async () => {
        const { formControl, subscribe, setValue, handleSubmit, setError } =
          createFormControl<{ firstName: string }>({ disabled: true });
        const unsubscribe = subscribe({
          formState: { isDirty: true },
          callback: noop,
        });
        setValue('firstName', 'Bill', { shouldDirty: true, shouldTouch: true });
        unsubscribe();
        await handleSubmit(noop)();
        setError('firstName', { type: 'server' });

        const { initial, result } = renderForm({ formControl });

        const expected = {
          dirtyFields: { firstName: true },
          touchedFields: { firstName: true },
          isDirty: true,
          errors: { firstName: { type: 'server' } },
          submitCount: 1,
          isSubmitted: true,
          isSubmitSuccessful: true,
          disabled: true,
        };
        expect(initial).toMatchObject(expected);
        expect(result.current.formState).toMatchObject(expected);
      });

      function readDefaults<T extends FieldValues>({
        isLoading,
        defaultValues,
      }: FormState<T>) {
        return { isLoading, defaultValues };
      }

      function remountWhileLoading() {
        type Values = { name: string };
        const resolvers: ((values: Values) => void)[] = [];
        const { formControl } = createFormControl({
          defaultValues: () =>
            new Promise<Values>((resolve) => {
              resolvers.push(resolve);
            }),
        });

        renderForm({ formControl }).unmount();
        const onRender = jest.fn();
        const { result } = renderHook(() => {
          onRender();
          return useForm({ formControl });
        });
        expect(result.current.formState.isLoading).toBe(true);

        return { result, first: resolvers[0], latest: resolvers[1], onRender };
      }

      it('keeps loading when an earlier request resolves before the latest', async () => {
        const { result, first, latest } = remountWhileLoading();
        const values = { name: 'Jane' };

        await act(async () => first({ name: 'Bill' }));
        expect(result.current.formState.isLoading).toBe(true);
        expect(result.current.getValues()).toEqual({});

        await act(async () => latest(values));
        expect(result.current.formState.isLoading).toBe(false);
        expect(result.current.getValues()).toEqual(values);
        expect(result.current.formState.defaultValues).toEqual(values);
      });

      it('ignores async defaults from a previous mount that finish last', async () => {
        const { result, first, latest, onRender } = remountWhileLoading();
        const values = { name: 'Jane' };

        await act(async () => latest(values));
        expect(result.current.formState.isLoading).toBe(false);
        expect(result.current.getValues()).toEqual(values);

        onRender.mockClear();
        await act(async () => first({ name: 'Bill' }));
        expect(onRender).not.toHaveBeenCalled();
        expect(result.current.getValues()).toEqual(values);
        expect(result.current.formState.defaultValues).toEqual(values);
      });

      it('keeps a reset while overlapping async defaults are pending', async () => {
        const { result, first, latest } = remountWhileLoading();
        const saved = { name: 'Janet' };

        act(() => result.current.reset(saved));
        await act(async () => first({ name: 'Bill' }));
        expect(result.current.formState.isLoading).toBe(true);

        await act(async () => latest({ name: 'Jane' }));
        expect(result.current.formState.isLoading).toBe(false);
        expect(result.current.getValues()).toEqual(saved);
        expect(result.current.formState.defaultValues).toEqual(saved);
      });

      it('keeps resolved async default values on remount', async () => {
        const values = { firstName: 'Bill' };
        let resolveValues!: (data: typeof values) => void;
        const { formControl } = createFormControl({
          defaultValues: () =>
            new Promise<typeof values>((resolve) => {
              resolveValues = resolve;
            }),
        });
        const { initial, result, unmount } = renderForm({ formControl });

        expect(readDefaults(initial)).toStrictEqual({
          isLoading: true,
          defaultValues: undefined,
        });

        await act(async () => resolveValues(values));
        const loaded = { isLoading: false, defaultValues: values };
        expect(readDefaults(result.current.formState)).toEqual(loaded);
        unmount();

        const remounted = renderForm({ formControl });
        expect(readDefaults(remounted.initial)).toEqual(loaded);
        expect(readDefaults(remounted.result.current.formState)).toEqual(
          loaded,
        );

        const updated = { firstName: 'Jane' };
        await act(async () => resolveValues(updated));
        expect(readDefaults(remounted.result.current.formState)).toEqual({
          isLoading: false,
          defaultValues: updated,
        });
      });

      it('resets only once and respects keepDefaultValues in StrictMode', () => {
        const defaultValues = { firstName: 'Bill' };
        const { formControl } = createFormControl({ defaultValues });
        const reset = jest.spyOn(formControl, 'reset');
        const { initial, result } = renderForm(
          {
            formControl,
            defaultValues: { firstName: 'Jane' },
            resetOptions: { keepDefaultValues: true },
          },
          { wrapper: React.StrictMode },
        );

        expect(reset).toHaveBeenCalledTimes(1);
        expect(initial.defaultValues).toEqual(defaultValues);
        expect(initial.isDirty).toBe(true);
        expect(result.current.getValues()).toEqual({ firstName: 'Jane' });
        expect(result.current.formState.defaultValues).toEqual(defaultValues);
      });

      it('keeps defaults reset before mount while async values load', () => {
        const cached = { name: 'cached' };
        const { formControl, reset } = createFormControl({
          defaultValues: () => new Promise<typeof cached>(noop),
        });
        reset(cached);

        const { result } = renderHook(() => {
          const { formState, control } = useForm({ formControl });
          return [
            readDefaults(formState),
            readDefaults(useFormState({ control })),
          ];
        });

        const expected = { isLoading: true, defaultValues: cached };
        expect(result.current).toEqual([expected, expected]);
      });

      it.each([true, false])(
        'prefers explicit errors and disabled=%s',
        (disabled) => {
          const { formControl } = createFormControl<{ firstName: string }>({
            disabled: !disabled,
            errors: { firstName: { type: 'required' } },
          });
          const errors = { firstName: { type: 'server' } };

          const { initial } = renderForm({ formControl, errors, disabled });

          expect(initial).toMatchObject({ errors, disabled });
        },
      );
    });
  });

  describe('When using defaultValues', () => {
    function App() {
      type FormValues = {
        firstName: string;
      };

      const [defaults, setDefaults] = React.useState<FormValues>({
        firstName: '1',
      });

      const { control, formState, reset, register } = useForm<FormValues>({
        defaultValues: defaults,
      });

      const { defaultValues: stateDefaults } = useFormState({ control });

      const handleClick = () => {
        const next = { firstName: String(Number(defaults.firstName) + 1) };
        setDefaults(next);
        reset(next);
      };

      return (
        <div>
          <input {...register('firstName')} />
          <button onClick={handleClick}>reset</button>
          <span data-testid="react">{defaults.firstName}</span>
          <span data-testid="form">{formState.defaultValues?.firstName}</span>
          <span data-testid="state">{stateDefaults?.firstName}</span>
        </div>
      );
    }

    it('formState.defaultValues and useFormState().defaultValues be equal after reset', () => {
      render(<App />);

      fireEvent.click(screen.getByText('reset'));
      fireEvent.click(screen.getByText('reset'));
      fireEvent.click(screen.getByText('reset'));

      const reactValue = screen.getByTestId('react').textContent;
      expect(screen.getByTestId('form').textContent).toBe(reactValue);
      expect(screen.getByTestId('state').textContent).toBe(reactValue);
    });
  });

  describe('form level validation', () => {
    it.each([
      {
        description: 'an error message',
        invalidResult: 'Name is required',
        expectedErrors: {
          form: {
            message: 'Name is required',
            type: 'validate',
          },
        },
      },
      {
        description: 'an error object',
        invalidResult: {
          name: {
            message: 'Name is required',
            type: 'required',
          },
        },
        expectedErrors: {
          form: {
            name: {
              message: 'Name is required',
              type: 'required',
            },
          },
        },
      },
    ])(
      'should report form-level validation failure for $description',
      async ({ invalidResult, expectedErrors }) => {
        let shouldReturnError = true;
        const { result } = renderHook(() => {
          const form = useForm<{ name: string }>({
            defaultValues: { name: '' },
            validate: () => (shouldReturnError ? invalidResult : true),
          });

          form.formState.isValid;
          form.formState.errors;

          return form;
        });

        await act(async () => {
          expect(await result.current.trigger()).toBe(false);
        });

        expect(result.current.formState.isValid).toBe(false);
        expect(result.current.formState.errors).toMatchObject(expectedErrors);

        shouldReturnError = false;

        await act(async () => {
          expect(await result.current.trigger()).toBe(true);
        });

        expect(result.current.formState.isValid).toBe(true);
        expect(result.current.formState.errors.form).toBeUndefined();
      },
    );

    it('use the default validation type for a form-level field error', async () => {
      const { result } = renderHook(() =>
        useForm<{ firstName: string }>({
          validate: () => ({
            firstName: { message: 'First name is invalid' },
          }),
        }),
      );

      await act(async () => {
        expect(await result.current.trigger()).toBe(false);
      });

      expect(result.current.getErrors('form.firstName')).toMatchObject({
        type: 'validate',
        message: 'First name is invalid',
      });
    });

    it('treat an empty form-level error object as valid', async () => {
      const { result } = renderHook(() =>
        useForm<{ name: string }>({
          validate: () => ({}),
        }),
      );

      await act(async () => {
        expect(await result.current.trigger()).toBe(true);
      });
    });

    it('replace previous form-level errors with the latest result', async () => {
      let validateLastName = true;
      const { result } = renderHook(() =>
        useForm<{ firstName: string; lastName: string }>({
          validate: () => ({
            firstName: {
              message: 'First name is invalid',
              type: 'validate',
            },
            ...(validateLastName
              ? {
                  lastName: {
                    message: 'Last name is invalid',
                    type: 'validate',
                  },
                }
              : {}),
          }),
        }),
      );

      await act(async () => {
        expect(await result.current.trigger()).toBe(false);
      });

      expect(result.current.getErrors('form.lastName')).toBeDefined();

      validateLastName = false;

      await act(async () => {
        expect(await result.current.trigger()).toBe(false);
      });

      expect(result.current.getErrors('form.firstName')).toBeDefined();
      expect(result.current.getErrors('form.lastName')).toBeUndefined();
    });

    it('drop previous form-level field errors when validate returns a message', async () => {
      let returnMessage = false;
      const { result } = renderHook(() =>
        useForm<{ firstName: string }>({
          validate: () =>
            returnMessage
              ? 'Form is invalid'
              : {
                  firstName: {
                    message: 'First name is invalid',
                    type: 'validate',
                  },
                },
        }),
      );

      await act(async () => {
        expect(await result.current.trigger()).toBe(false);
      });

      expect(result.current.getErrors('form.firstName')).toBeDefined();

      returnMessage = true;

      await act(async () => {
        expect(await result.current.trigger()).toBe(false);
      });

      expect(result.current.getErrors('form')).toMatchObject({
        message: 'Form is invalid',
        type: 'validate',
      });
      expect(result.current.getErrors('form.firstName')).toBeUndefined();
    });

    it('keep the latest form-level errors when an older async validate resolves last', async () => {
      const resolvers: Record<string, (result: true | string) => void> = {};

      const App = () => {
        const {
          register,
          formState: { errors, isValid },
        } = useForm<{ username: string }>({
          mode: 'onChange',
          defaultValues: { username: '' },
          validate: ({ formValues }) =>
            new Promise((resolve) => {
              resolvers[formValues.username] = resolve;
            }),
        });

        return (
          <form>
            <input {...register('username')} />
            <p>{errors.form?.message}</p>
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        resolvers[''](true);
      });

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'ab' },
      });

      await act(async () => {
        resolvers.ab(true);
      });
      await act(async () => {
        resolvers.a('"a" is taken');
      });

      expect(screen.queryByText('"a" is taken')).not.toBeInTheDocument();
      expect(screen.getByText('valid')).toBeVisible();
    });

    it('ignore an older trigger form-level result that resolves after a newer one', async () => {
      const resolvers: ((result: true | string) => void)[] = [];
      const { result } = renderHook(() => {
        const form = useForm<{ username: string }>({
          validate: () =>
            new Promise((resolve) => {
              resolvers.push(resolve);
            }),
        });
        form.formState.isValid;
        return form;
      });

      await act(async () => {
        resolvers.splice(0).forEach((resolve) => resolve(true));
      });

      let first!: Promise<boolean>;
      let second!: Promise<boolean>;

      act(() => {
        first = result.current.trigger();
        second = result.current.trigger();
      });

      await act(async () => {
        resolvers[1](true);
      });
      await act(async () => {
        resolvers[0]('stale');
      });

      expect(await first).toBe(true);
      expect(await second).toBe(true);
      expect(result.current.getErrors('form')).toBeUndefined();
      expect(result.current.formState.isValid).toBe(true);
    });

    it('still apply a slow form-level validate result when no newer call started', async () => {
      const resolvers: ((result: true | string) => void)[] = [];
      const { result } = renderHook(() =>
        useForm<{ username: string }>({
          validate: () =>
            new Promise((resolve) => {
              resolvers.push(resolve);
            }),
        }),
      );

      let pending!: Promise<boolean>;

      act(() => {
        pending = result.current.trigger();
      });

      await act(async () => {
        resolvers[0]('taken');
      });

      expect(await pending).toBe(false);
      expect(result.current.getErrors('form')).toEqual(
        expect.objectContaining({ message: 'taken' }),
      );
    });

    it('keep the form error when an older isValid check settles last', async () => {
      const pending = new Map<string, (result: boolean | string) => void>();
      const form = createFormControl({
        defaultValues: { name: 'taken' },
        validate: ({ eventType, formValues }) => {
          if (eventType === 'valid') {
            return new Promise<boolean | string>((resolve) => {
              pending.set(formValues.name, resolve);
            });
          }

          return formValues.name === 'taken' ? 'Name is taken' : true;
        },
      });

      expect(await form.trigger()).toBe(false);

      form.setValues({ name: 'available' });
      const older = form.control._setValid(true);

      form.setValues({ name: 'taken' });
      const newer = form.control._setValid(true);

      pending.get('taken')!('Name is taken');
      await newer;

      expect(form.getErrors().form?.message).toBe('Name is taken');

      pending.get('available')!(true);
      await older;

      expect(form.getErrors().form?.message).toBe('Name is taken');
    });

    it('apply the blur form-level result when the change isValid check starts after it', async () => {
      const calls: {
        username: string;
        resolve: (result: true | string) => void;
      }[] = [];

      const App = () => {
        const {
          register,
          formState: { errors, isValid },
        } = useForm<{ username: string }>({
          mode: 'all',
          defaultValues: { username: '' },
          validate: ({ formValues }) =>
            new Promise((resolve) => {
              calls.push({ username: formValues.username, resolve });
            }),
        });

        return (
          <form>
            <input {...register('username')} />
            <p>{errors.form ? errors.form.message : 'no form error'}</p>
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </form>
        );
      };

      render(<App />);

      const answer = (username: string) =>
        username === 'taken' ? '"taken" is taken' : true;

      while (calls.length) {
        const { username, resolve } = calls.shift()!;
        await act(async () => {
          resolve(answer(username));
        });
      }
      expect(screen.getByText('valid')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'taken' },
      });
      fireEvent.blur(screen.getByRole('textbox'));

      while (calls.length) {
        const { username, resolve } = calls.shift()!;
        await act(async () => {
          resolve(answer(username));
        });
      }

      expect(screen.getByText('invalid')).toBeVisible();
      expect(screen.getByText('"taken" is taken')).toBeVisible();
    });

    describe('when a newer validate starts while the submit validates', () => {
      const setup = async (mode?: Mode, taken = 'taken') => {
        const calls: {
          username: string;
          resolve: (result: true | string) => void;
        }[] = [];
        const onValid = jest.fn();
        const onInvalid = jest.fn();

        const App = () => {
          const {
            register,
            handleSubmit,
            formState: { errors, isValid },
          } = useForm<{ username: string }>({
            mode,
            defaultValues: { username: '' },
            validate: ({ formValues }) =>
              new Promise((resolve) => {
                calls.push({ username: formValues.username, resolve });
              }),
          });

          return (
            <form onSubmit={handleSubmit(onValid, onInvalid)}>
              <input {...register('username')} />
              <p>{errors.form ? errors.form.message : 'no form error'}</p>
              <p>{isValid ? 'valid' : 'invalid'}</p>
              <button>submit</button>
            </form>
          );
        };

        render(<App />);

        const answer = (username: string) =>
          username === taken ? `"${taken}" is taken` : true;

        // Settling a change's validate starts its isValid check,
        // so drain until none is left
        const settleRest = async () => {
          while (calls.length) {
            const { username, resolve } = calls.shift()!;
            await act(async () => {
              resolve(answer(username));
            });
          }
        };

        await settleRest();
        expect(screen.getByText('valid')).toBeVisible();

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'taken' },
        });
        fireEvent.click(screen.getByRole('button'));
        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'taken1' },
        });

        expect(calls.map(({ username }) => username)).toEqual([
          'taken',
          'taken',
          'taken1',
        ]);
        const [older, submit, newer] = calls.splice(0);

        return { older, submit, newer, onValid, onInvalid, settleRest };
      };

      it('not submit the value when the submit settles before the newer validate', async () => {
        const { older, submit, newer, onValid, onInvalid, settleRest } =
          await setup('onChange');

        await act(async () => {
          submit.resolve('"taken" is taken');
        });

        expect(onValid).not.toHaveBeenCalled();
        expect(onInvalid).toHaveBeenCalledTimes(1);
        expect(screen.getByText('"taken" is taken')).toBeVisible();
        expect(screen.getByText('invalid')).toBeVisible();

        await act(async () => {
          older.resolve('"taken" is taken');
        });
        await act(async () => {
          newer.resolve(true);
        });
        await settleRest();

        expect(screen.getByText('no form error')).toBeVisible();
        expect(screen.getByText('valid')).toBeVisible();
      });

      it('not submit the value when the newer validate settles first', async () => {
        const { older, submit, newer, onValid, onInvalid, settleRest } =
          await setup('onChange');

        await act(async () => {
          newer.resolve(true);
        });
        await act(async () => {
          older.resolve('"taken" is taken');
        });
        await act(async () => {
          submit.resolve('"taken" is taken');
        });

        expect(onValid).not.toHaveBeenCalled();
        expect(onInvalid).toHaveBeenCalledTimes(1);

        await settleRest();

        expect(screen.getByText('no form error')).toBeVisible();
      });

      it('not submit the value when an isValid check starts during the submit', async () => {
        const { older, submit, newer, onValid, onInvalid, settleRest } =
          await setup();

        await act(async () => {
          older.resolve('"taken" is taken');
        });
        await act(async () => {
          submit.resolve('"taken" is taken');
        });

        expect(onValid).not.toHaveBeenCalled();
        expect(onInvalid).toHaveBeenCalledTimes(1);
        expect(screen.getByText('"taken" is taken')).toBeVisible();
        expect(screen.getByText('invalid')).toBeVisible();

        await act(async () => {
          newer.resolve(true);
        });
        await settleRest();

        expect(screen.getByText('no form error')).toBeVisible();
        expect(screen.getByText('valid')).toBeVisible();
      });

      it('submit the value its own validate accepted when the newer validate rejects', async () => {
        const { older, submit, newer, onValid, onInvalid, settleRest } =
          await setup('onChange', 'taken1');

        await act(async () => {
          older.resolve(true);
        });
        await act(async () => {
          submit.resolve(true);
        });

        expect(onValid).toHaveBeenCalledTimes(1);
        expect(onValid).toHaveBeenCalledWith(
          { username: 'taken' },
          expect.anything(),
        );
        expect(onInvalid).not.toHaveBeenCalled();

        await act(async () => {
          newer.resolve('"taken1" is taken');
        });
        await settleRest();

        expect(screen.getByText('"taken1" is taken')).toBeVisible();
        expect(screen.getByText('invalid')).toBeVisible();
      });
    });

    it.each([
      { description: 'an empty object', validResult: {} },
      {
        description: 'an undefined error entry',
        validResult: { name: undefined },
      },
    ])(
      'should clear previous form-level errors and allow submission for $description',
      async ({ validResult }) => {
        let shouldReturnError = true;
        const onValid = jest.fn();
        const onInvalid = jest.fn();
        const { result } = renderHook(() => {
          const form = useForm<{ name: string }>({
            defaultValues: { name: 'test' },
            validate: () =>
              shouldReturnError
                ? { name: { message: 'Name is invalid', type: 'validate' } }
                : validResult,
          });

          form.formState.isValid;
          form.formState.errors;

          return form;
        });

        await act(async () => {
          expect(await result.current.trigger()).toBe(false);
          await result.current.handleSubmit(onValid, onInvalid)();
        });

        expect(result.current.formState.isValid).toBe(false);
        expect(result.current.formState.errors.form).toBeDefined();
        expect(onValid).not.toHaveBeenCalled();
        expect(onInvalid).toHaveBeenCalledTimes(1);

        shouldReturnError = false;

        await act(async () => {
          expect(await result.current.trigger()).toBe(true);
        });

        expect(result.current.formState.isValid).toBe(true);
        expect(result.current.formState.errors.form).toBeUndefined();

        await act(async () => {
          await result.current.handleSubmit(onValid, onInvalid)();
        });

        expect(onValid).toHaveBeenCalledTimes(1);
        expect(onValid).toHaveBeenCalledWith({ name: 'test' }, undefined);
        expect(onInvalid).toHaveBeenCalledTimes(1);
      },
    );

    it('run form level validation once per nested field traversal', async () => {
      const validateForm = jest.fn(() => true);
      const validateField = jest.fn(() => true);
      const onValid = jest.fn();
      const { result } = renderHook(() =>
        useForm<{ rows: { value: string }[] }>({
          validate: validateForm,
        }),
      );

      // Register nested paths so each operation traverses multiple field levels.
      for (let index = 0; index < 100; index++) {
        result.current.register(`rows.${index}.value`, {
          validate: validateField,
        });
      }

      await act(async () => {
        await result.current.trigger();
      });

      expect(validateForm).toHaveBeenCalledTimes(1);
      expect(validateField).toHaveBeenCalledTimes(100);

      await act(async () => {
        await result.current.trigger('rows');
      });

      expect(validateForm).toHaveBeenCalledTimes(2);
      expect(validateField).toHaveBeenCalledTimes(200);

      await act(async () => {
        await result.current.handleSubmit(onValid)();
      });

      expect(validateForm).toHaveBeenCalledTimes(3);
      expect(validateField).toHaveBeenCalledTimes(300);
      expect(onValid).toHaveBeenCalledTimes(1);

      await act(async () => {
        await result.current.trigger();
      });

      expect(validateForm).toHaveBeenCalledTimes(4);
      expect(validateField).toHaveBeenCalledTimes(400);
    });

    it('not show form level errors before submit when only isValid is checked', async () => {
      const App = () => {
        const {
          register,
          formState: { errors, isValid },
          handleSubmit,
        } = useForm({
          validate: ({ formValues }) =>
            formValues.firstName ? true : 'required',
          defaultValues: {
            firstName: '',
          },
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <p>{isValid ? 'valid' : 'invalid'}</p>
            <p>{errors.form?.message}</p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      expect(await screen.findByText('invalid')).toBeVisible();
      expect(screen.queryByText('required')).not.toBeInTheDocument();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'test' },
      });

      expect(await screen.findByText('valid')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '' },
      });

      expect(await screen.findByText('invalid')).toBeVisible();
      expect(screen.queryByText('required')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(await screen.findByText('required')).toBeVisible();
    });

    it('return form level error', async () => {
      const App = () => {
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          validate: ({ formValues }) => {
            if (formValues.firstName) {
              return true;
            }

            return 'required';
          },
          defaultValues: {
            firstName: '',
          },
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <p>{errors.form?.message}</p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() => expect(screen.getByText('required')).toBeVisible());

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'test' },
      });

      await waitFor(() =>
        expect(screen.queryByText('required')).not.toBeInTheDocument(),
      );
    });

    it('use error message from object return value', async () => {
      const App = () => {
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          validate: ({ formValues }) => {
            if (formValues.firstName) {
              return true;
            }

            return {
              firstName: {
                message: 'first name is required',
                type: 'required',
              },
            };
          },
          defaultValues: {
            firstName: '',
          },
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <p data-testid="msg">{(errors as any).form?.firstName?.message}</p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe(
          'first name is required',
        ),
      );
    });

    it('preserve custom error type from object return value', async () => {
      let capturedErrors: any;

      const App = () => {
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          validate: ({ formValues }) => {
            if (formValues.firstName) {
              return true;
            }

            return { firstName: { message: 'err', type: 'customType' } };
          },
          defaultValues: {
            firstName: '',
          },
        });

        capturedErrors = errors;

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect((capturedErrors as any).form?.firstName?.type).toBe(
          'customType',
        ),
      );
    });

    it('clear object return errors when form becomes valid', async () => {
      const App = () => {
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          validate: ({ formValues }) => {
            if (formValues.firstName) {
              return true;
            }

            return { firstName: { message: 'first name is required' } };
          },
          defaultValues: {
            firstName: '',
          },
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <p data-testid="msg">{(errors as any).form?.firstName?.message}</p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe(
          'first name is required',
        ),
      );

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'test' },
      });

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe(''),
      );
    });

    it('keep running a stable validate function on every change', async () => {
      const validate = jest.fn(
        ({ formValues }: { formValues: { firstName: string } }) =>
          formValues.firstName ? true : 'required',
      );

      const App = () => {
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          mode: 'onChange',
          defaultValues: {
            firstName: 'foo',
          },
          validate,
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <p data-testid="msg">{errors.form?.message}</p>
          </form>
        );
      };

      render(<App />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '' },
      });

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe('required'),
      );

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'test' },
      });

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe(''),
      );

      expect(validate).toHaveBeenCalled();
    });

    it('run the latest validate function after a re-render', async () => {
      const App = () => {
        const [banned, setBanned] = React.useState('nothing');
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          defaultValues: {
            firstName: 'foo',
          },
          validate: ({ formValues }) =>
            formValues.firstName === banned ? `${banned} is banned` : true,
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <p data-testid="msg">{errors.form?.message}</p>
            <button type="button" onClick={() => setBanned('foo')}>
              ban
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'ban' }));
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe('foo is banned'),
      );
    });

    it('run a validate function supplied only after the first render', async () => {
      const validate = jest.fn(() => 'form is invalid');

      const App = () => {
        const [enabled, setEnabled] = React.useState(false);
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          defaultValues: {
            firstName: 'foo',
          },
          ...(enabled ? { validate } : {}),
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('firstName')} />
            <p data-testid="msg">{errors.form?.message}</p>
            <button type="button" onClick={() => setEnabled(true)}>
              enable
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'enable' }));
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe('form is invalid'),
      );
      expect(validate).toHaveBeenCalled();
    });

    it('stop running a validate function removed after the first render', async () => {
      const validate = jest.fn(() => 'form is invalid');
      const onSubmit = jest.fn();

      const App = () => {
        const [enabled, setEnabled] = React.useState(true);
        const {
          register,
          formState: { errors },
          handleSubmit,
        } = useForm({
          defaultValues: {
            firstName: 'foo',
          },
          ...(enabled ? { validate } : {}),
        });

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            <input {...register('firstName')} />
            <p data-testid="msg">{errors.form?.message}</p>
            <button type="button" onClick={() => setEnabled(false)}>
              disable
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(screen.getByTestId('msg').textContent).toBe('form is invalid'),
      );

      validate.mockClear();

      fireEvent.click(screen.getByRole('button', { name: 'disable' }));
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      expect(screen.getByTestId('msg').textContent).toBe('');
      expect(validate).not.toHaveBeenCalled();
    });
  });

  it('reset the form when the values prop is re-added after being removed', () => {
    const App = ({ values }: { values?: { firstName: string } }) => {
      const { register } = useForm({ values });

      return <input {...register('firstName')} aria-label="firstName" />;
    };

    const { rerender } = render(<App values={{ firstName: 'foo' }} />);

    expect(screen.getByLabelText('firstName')).toHaveValue('foo');

    rerender(<App />);
    fireEvent.change(screen.getByLabelText('firstName'), {
      target: { value: 'bar' },
    });
    expect(screen.getByLabelText('firstName')).toHaveValue('bar');

    rerender(<App values={{ firstName: 'foo' }} />);
    expect(screen.getByLabelText('firstName')).toHaveValue('foo');
  });
});
