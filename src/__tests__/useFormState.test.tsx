import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { Controller } from '../controller';
import type { Control } from '../types';
import { useFieldArray } from '../useFieldArray';
import { useForm } from '../useForm';
import { FormProvider } from '../useFormContext';
import { useFormState } from '../useFormState';
import deepEqual from '../utils/deepEqual';
import noop from '../utils/noop';

// Activity is a React 19.2+ API. Only run Activity-dependent tests when the
// installed React actually provides it.
const Activity = (React as unknown as { Activity?: unknown })
  .Activity as React.ComponentType<{
  mode: 'hidden' | 'visible';
  children?: React.ReactNode;
}>;
const itWithActivity = Activity ? it : it.skip;

describe('useFormState', () => {
  it('render correct form state with isDirty, dirty, touched', async () => {
    let count = 0;
    const Test = ({
      control,
    }: {
      control: Control<{
        test: string;
      }>;
    }) => {
      const { isDirty, dirtyFields, touchedFields } = useFormState({
        control,
      });

      return (
        <>
          <div>{isDirty ? 'isDirty' : ''}</div>
          <div>{dirtyFields['test'] ? 'dirty field' : ''}</div>
          <div>{touchedFields['test'] ? 'isTouched' : ''}</div>
        </>
      );
    };

    const Component = () => {
      const { register, control } = useForm<{
        test: string;
      }>();

      count++;

      return (
        <div>
          <input aria-label="test" {...register('test')} />
          <Test control={control} />
        </div>
      );
    };

    render(<Component />);

    await act(async () => {
      fireEvent.input(screen.getByLabelText('test'), {
        target: {
          value: 'test',
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText('isDirty')).toBeVisible();
      expect(screen.getByText('dirty field')).toBeVisible();
    });
    expect(count).toEqual(2);

    await act(async () => {
      fireEvent.blur(screen.getByLabelText('test'));
    });
    await waitFor(() => expect(screen.getByText('isTouched')).toBeVisible());
    expect(count).toEqual(2);
  });

  it('render correct isolated errors message', async () => {
    let count = 0;
    const Test = ({ control }: { control: Control }) => {
      const { errors, isValid } = useFormState({
        control,
      });

      return (
        <>
          <div>{errors['test'] ? 'error' : 'valid'}</div>
          <div>{isValid ? 'yes' : 'no'}</div>
        </>
      );
    };

    const Component = () => {
      const { register, control } = useForm({
        mode: 'onChange',
      });

      count++;

      return (
        <div>
          <input aria-label="test" {...register('test', { minLength: 5 })} />
          <Test control={control} />
        </div>
      );
    };
    render(<Component />);

    await waitFor(() => expect(screen.getByText('yes')).toBeVisible());

    await act(async () => {
      fireEvent.input(screen.getByLabelText('test'), {
        target: {
          value: 'test',
        },
      });
    });
    expect(await screen.findByText('error')).toBeVisible();
    expect(screen.getByText('no')).toBeVisible();

    await act(async () => {
      fireEvent.input(screen.getByLabelText('test'), {
        target: {
          value: 'testtest',
        },
      });
    });

    expect(await screen.findByText('valid')).toBeVisible();
    expect(screen.getByText('yes')).toBeVisible();

    expect(count).toEqual(2);
  });

  it('update isValidating correctly', async () => {
    function Child() {
      const { isDirty, isValid, isValidating } = useFormState();
      const enabled = !isValidating && isDirty && isValid;

      return (
        <button disabled={!enabled} type="submit">
          Submit
        </button>
      );
    }

    function App() {
      const formFunctions = useForm({
        mode: 'onChange',
      });
      const { register } = formFunctions;

      return (
        <FormProvider {...formFunctions}>
          <form>
            <input {...register('value', { required: true })} />
            <Child />
          </form>
        </FormProvider>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '1',
      },
    });

    await waitFor(() => {
      expect(screen.getByRole('button')).not.toBeDisabled();
    });

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '12',
      },
    });

    await waitFor(() => {
      expect(screen.getByRole('button')).not.toBeDisabled();
    });
  });

  it('update formState separately with useFormState', async () => {
    let count = 0;
    let testCount = 0;
    let test1Count = 0;

    const Test1 = ({ control }: { control: Control }) => {
      const { isDirty, dirtyFields } = useFormState({
        control,
      });

      testCount++;

      return (
        <>
          <div>
            {dirtyFields['test'] ? 'hasDirtyField' : 'notHasDirtyField'}
          </div>
          <div>{isDirty ? 'isDirty' : 'notDirty'}</div>
        </>
      );
    };

    const Test = ({ control }: { control: Control }) => {
      const { touchedFields } = useFormState({
        control,
      });

      test1Count++;

      return (
        <>
          <div>{touchedFields['test'] ? 'isTouched' : 'notTouched'}</div>
        </>
      );
    };

    const Component = () => {
      const { register, control } = useForm({
        mode: 'onChange',
      });

      count++;

      return (
        <div>
          <input aria-label="test" {...register('test', { minLength: 5 })} />
          <Test control={control} />
          <Test1 control={control} />
        </div>
      );
    };

    render(<Component />);

    fireEvent.input(screen.getByLabelText('test'), {
      target: {
        value: 'test',
      },
    });

    expect(await screen.findByText('hasDirtyField')).toBeVisible();
    expect(screen.getByText('isDirty')).toBeVisible();

    expect(count).toEqual(2);
    expect(testCount).toEqual(3);
    expect(test1Count).toEqual(2);

    fireEvent.blur(screen.getByLabelText('test'));
    expect(screen.getByText('isTouched')).toBeVisible();

    expect(count).toEqual(2);
    expect(testCount).toEqual(3);
    expect(test1Count).toEqual(3);

    fireEvent.input(screen.getByLabelText('test'), {
      target: {
        value: '',
      },
    });

    expect(count).toEqual(2);
    expect(testCount).toEqual(3);
    expect(test1Count).toEqual(3);
  });

  it('render correct submit state', async () => {
    let count = 0;
    const Test = ({ control }: { control: Control }) => {
      const { isSubmitted, submitCount } = useFormState({
        control,
      });

      return (
        <>
          <div>{isSubmitted ? 'isSubmitted' : ''}</div>
          <div>{submitCount}</div>
        </>
      );
    };

    const Component = () => {
      const { control, handleSubmit } = useForm();

      count++;

      return (
        <form onSubmit={handleSubmit(noop)}>
          <Test control={control} />
          <button>Submit</button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('isSubmitted')).toBeVisible();
    expect(screen.getByText('1')).toBeVisible();

    expect(count).toEqual(2);
  });

  it('only re-render when subscribed field name updated', async () => {
    let count = 0;

    type FormValues = {
      firstName: string;
      lastName: string;
    };

    const Test = ({ control }: { control: Control<FormValues> }) => {
      const { errors } = useFormState({
        control,
        name: 'firstName',
      });

      count++;

      return <>{errors?.firstName?.message}</>;
    };

    const Component = () => {
      const { control, register } = useForm<FormValues>({
        mode: 'onChange',
        defaultValues: {
          firstName: 'a',
          lastName: 'b',
        },
      });

      return (
        <form>
          <Test control={control} />
          <input
            {...register('firstName', { required: true })}
            placeholder={'firstName'}
          />
          <input {...register('lastName')} />
        </form>
      );
    };

    render(<Component />);

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: {
        value: '',
      },
    });

    await waitFor(() => expect(count).toEqual(2));
  });

  it('not re-render when subscribed field name is not included', async () => {
    let count = 0;

    type FormValues = {
      firstName: string;
      lastName: string;
    };

    const Test = ({ control }: { control: Control<FormValues> }) => {
      const { errors } = useFormState({
        control,
        name: 'lastName',
      });

      count++;

      return <>{errors?.lastName?.message}</>;
    };

    const Component = () => {
      const { control, register } = useForm<FormValues>({
        mode: 'onChange',
        defaultValues: {
          firstName: 'a',
          lastName: 'b',
        },
      });

      return (
        <form>
          <Test control={control} />
          <input
            {...register('firstName', { required: true })}
            placeholder={'firstName'}
          />
          <input {...register('lastName')} />
        </form>
      );
    };

    render(<Component />);

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: {
        value: '',
      },
    });

    expect(count).toEqual(2);
  });

  it('only re-render when subscribed field names updated', async () => {
    let count = 0;

    type FormValues = {
      firstName: string;
      lastName: string;
      age: number;
    };

    const Test = ({ control }: { control: Control<FormValues> }) => {
      const { errors } = useFormState({
        control,
        name: ['firstName', 'lastName'],
      });

      count++;

      return <>{errors?.firstName?.message}</>;
    };

    const Component = () => {
      const { control, register } = useForm<FormValues>({
        mode: 'onChange',
        defaultValues: {
          firstName: 'a',
          lastName: 'b',
        },
      });

      return (
        <form>
          <Test control={control} />
          <input
            {...register('firstName', { required: true })}
            placeholder={'firstName'}
          />
          <input
            {...register('lastName', { required: true })}
            placeholder={'lastName'}
          />
          <input
            {...register('age', { valueAsNumber: true, required: true })}
            type="number"
          />
        </form>
      );
    };

    render(<Component />);

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: {
        value: '',
      },
    });

    fireEvent.change(screen.getByPlaceholderText('lastName'), {
      target: {
        value: '',
      },
    });

    await waitFor(() => expect(count).toEqual(2));
  });

  it('only re-render when subscribed field names updated', async () => {
    let count = 0;

    type FormValues = {
      firstName: string;
      lastName: string;
      age: number;
    };

    const Test = ({ control }: { control: Control<FormValues> }) => {
      const { errors } = useFormState({
        control,
        name: ['age', 'lastName'],
      });

      count++;

      return <>{errors?.firstName?.message}</>;
    };

    const Component = () => {
      const { control, register } = useForm<FormValues>({
        mode: 'onChange',
        defaultValues: {
          firstName: 'a',
          lastName: 'b',
        },
      });

      return (
        <form>
          <Test control={control} />
          <input
            {...register('firstName', { required: true })}
            placeholder={'firstName'}
          />
          <input {...register('lastName')} placeholder={'lastName'} />
          <input
            {...register('age', { valueAsNumber: true, required: true })}
            type="number"
          />
        </form>
      );
    };

    render(<Component />);

    fireEvent.change(screen.getByPlaceholderText('firstName'), {
      target: {
        value: '',
      },
    });

    expect(count).toEqual(2);
  });

  it('be able to stop the formState subscription', async () => {
    type FormValues = {
      test: string;
    };

    function Child({ control }: { control: Control<FormValues> }) {
      const [disabled, setDisabled] = React.useState(true);
      const { errors } = useFormState({
        control,
        name: 'test',
        disabled,
      });

      return (
        <div>
          {errors.test && <p>error</p>}
          <button onClick={() => setDisabled(!disabled)}>toggle</button>
        </div>
      );
    }

    const App = () => {
      const { trigger, register, control } = useForm<FormValues>();

      return (
        <div>
          <input {...register('test', { required: true })} />
          <Child control={control} />
          <button
            onClick={() => {
              trigger();
            }}
          >
            trigger
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

    expect(screen.queryByText('error')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));

    expect(await screen.findByText('error')).toBeVisible();
  });

  it('not start early subscription and throw warning at strict mode', async () => {
    type FormValues = { test: { data: string }[] };

    function FieldArray() {
      const { reset, control } = useForm<FormValues>({
        defaultValues: { test: [] },
      });
      const { fields, append } = useFieldArray({ control, name: 'test' });
      return (
        <div>
          {fields.map((field, index) => (
            <div key={field.id}>
              <Controller
                control={control}
                name={`test.${index}.data` as const}
                render={({ field }) => <input {...field} />}
              />
            </div>
          ))}
          <button
            onClick={() =>
              append({
                data: 'data',
              })
            }
          >
            add
          </button>
          <button onClick={() => reset({})}>reset</button>
        </div>
      );
    }

    const App = () => {
      return <FieldArray />;
    };

    render(<App />, { reactStrictMode: true });

    fireEvent.click(screen.getByRole('button', { name: 'add' }));

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    fireEvent.click(screen.getByRole('button', { name: 'add' }));

    expect(await screen.findAllByRole('textbox')).toHaveLength(1);
  });

  it('subscribe to exact form state update', () => {
    const App = () => {
      const { control, register } = useForm();
      const [exact, setExact] = React.useState(true);
      const { touchedFields } = useFormState({
        name: 'test',
        control,
        exact,
      });

      return (
        <div>
          <input {...register('testData')} />
          <p>{touchedFields.testData && 'touched'}</p>

          <button
            onClick={() => {
              setExact(false);
            }}
          >
            toggle
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.focus(screen.getByRole('textbox'));

    fireEvent.blur(screen.getByRole('textbox'));

    expect(screen.queryByText('touched')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button'));

    fireEvent.focus(screen.getByRole('textbox'));

    fireEvent.blur(screen.getByRole('textbox'));

    expect(screen.getByText('touched')).toBeVisible();
  });

  it('be able to access defaultValues', () => {
    type FormValues = {
      firstName: string;
      lastName: string;
    };

    const defaultValues = {
      firstName: 'a',
      lastName: 'b',
    };

    const Test = ({ control }: { control: Control<FormValues> }) => {
      const formState = useFormState({
        control,
      });

      return (
        <p>
          {deepEqual(formState.defaultValues, defaultValues) ? 'yes' : 'no'}
        </p>
      );
    };

    const Component = () => {
      const { control } = useForm<FormValues>({
        defaultValues,
      });

      return <Test control={control} />;
    };

    render(<Component />);

    expect(screen.getByText('yes')).toBeVisible();
  });

  it('conditionally update formState after mount', async () => {
    function DirtyState() {
      const { isDirty, isValid } = useFormState();
      return (
        <div>
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <p>{isValid ? 'valid' : 'error'}</p>
        </div>
      );
    }

    function App() {
      const [showDirty, toggleShowDirty] = React.useReducer(
        (prev) => !prev,
        false,
      );
      const formMethods = useForm({
        defaultValues: {
          firstname: '',
        },
      });

      return (
        <FormProvider {...formMethods}>
          {showDirty && <DirtyState />}
          <input {...formMethods.register('firstname', { required: true })} />
          <button type="button" onClick={toggleShowDirty} />
        </FormProvider>
      );
    }

    render(<App />);

    expect(screen.queryByRole('pristine')).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test',
      },
    });

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.queryByText('dirty')).toBeNull();
    expect(await screen.findByText('valid')).toBeVisible();
  });

  it('subscribe and update formState', async () => {
    function App() {
      const { register, control, handleSubmit } = useForm({
        defaultValues: {
          firstName: '',
        },
      });
      const { errors } = useFormState({ control });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <input {...register('firstName', { required: 'Required' })} />
          <p>{errors.firstName?.message}</p>
          <button>Submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => screen.getByText('Required'));

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'data' },
    });

    await waitFor(() =>
      expect(screen.queryByText('Required')).not.toBeInTheDocument(),
    );
  });

  it('return the latest values with async values', async () => {
    type FormValues = {
      firstName: string;
    };

    function Input({ control }: { control: Control<FormValues> }) {
      const { isValid } = useFormState({ control });

      return <p>{isValid}</p>;
    }

    function Form({ values }: { values: FormValues }) {
      const { getValues, control } = useForm<FormValues>({
        defaultValues: {
          firstName: '',
        },
        values,
        resetOptions: {
          keepDefaultValues: true,
        },
      });

      return (
        <>
          <p>{getValues().firstName}</p>
          <Input control={control} />
        </>
      );
    }

    function App() {
      return <Form values={{ firstName: 'test' }} />;
    }

    render(<App />);

    await waitFor(() => {
      screen.getByText('test');
    });
  });

  it('update form state with disabled state', async () => {
    function Form({ control }: { control: Control }) {
      const { disabled } = useFormState({
        control,
      });

      return <p>{disabled ? 'disabled' : ''}</p>;
    }

    function App() {
      const { control } = useForm({
        disabled: true,
      });

      return <Form control={control} />;
    }

    render(<App />);

    await waitFor(() => {
      screen.getByText('disabled');
    });
  });

  it('re-subscribe when the control prop changes identity', async () => {
    function Consumer({ control }: { control: Control<{ test: string }> }) {
      const { isDirty } = useFormState({ control });
      return <p>{isDirty ? 'dirty' : 'pristine'}</p>;
    }

    function App() {
      const formA = useForm({ defaultValues: { test: '' } });
      const formB = useForm({ defaultValues: { test: '' } });
      const [active, setActive] = React.useState<'a' | 'b'>('a');

      return (
        <>
          <input data-testid="inputA" {...formA.register('test')} />
          <input data-testid="inputB" {...formB.register('test')} />
          <button onClick={() => setActive('b')}>switch</button>
          <Consumer control={active === 'a' ? formA.control : formB.control} />
        </>
      );
    }

    render(<App />);

    expect(screen.getByText('pristine')).toBeInTheDocument();

    fireEvent.click(screen.getByText('switch'));

    fireEvent.change(screen.getByTestId('inputB'), {
      target: { value: 'changed' },
    });

    await waitFor(() => {
      expect(screen.getByText('dirty')).toBeInTheDocument();
    });
  });

  describe('with Activity', () => {
    itWithActivity(
      'should resync isSubmitting after Activity restoration when a submit resolves while hidden',
      async () => {
        type FormValues = { amount: string };

        let resolveSubmit: () => void = () => {
          throw new Error('Submit was not started.');
        };

        function Watcher({ control }: { control: Control<FormValues> }) {
          const { isSubmitting } = useFormState({ control });

          return (
            <span data-testid="submitting">{isSubmitting ? 'yes' : 'no'}</span>
          );
        }

        function ActivityContent() {
          const { register, handleSubmit, control } = useForm<FormValues>();

          return (
            <>
              <form
                onSubmit={handleSubmit(
                  () =>
                    new Promise<void>((resolve) => {
                      resolveSubmit = resolve;
                    }),
                )}
              >
                <input {...register('amount')} />
                <button type="submit" data-testid="submit">
                  Review
                </button>
              </form>
              <Watcher control={control} />
            </>
          );
        }

        function Component() {
          const [mode, setMode] = React.useState<'hidden' | 'visible'>(
            'visible',
          );

          return (
            <>
              <button type="button" onClick={() => setMode('hidden')}>
                Hide
              </button>
              <button type="button" onClick={() => setMode('visible')}>
                Show
              </button>
              <Activity mode={mode}>
                <ActivityContent />
              </Activity>
            </>
          );
        }

        render(<Component />);

        await act(async () => {
          fireEvent.submit(screen.getByTestId('submit').closest('form')!);
          await Promise.resolve();
        });

        expect(screen.getByTestId('submitting')).toHaveTextContent('yes');

        // The parent hides the subtree while the submit is still in flight,
        // matching the reported race in #13563.
        fireEvent.click(screen.getByRole('button', { name: 'Hide' }));

        await act(async () => {
          resolveSubmit();
          await Promise.resolve();
        });

        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByTestId('submitting')).toHaveTextContent('no');
      },
    );

    itWithActivity(
      'should synchronize form state when an Activity subtree becomes visible for the first time',
      () => {
        type FormValues = { name: string };

        const ActivityContent = ({
          control,
        }: {
          control: Control<FormValues>;
        }) => {
          const { isDirty } = useFormState({ control });

          return (
            <span data-testid="dirty">{isDirty ? 'dirty' : 'pristine'}</span>
          );
        };

        const Component = () => {
          const { control, setValue } = useForm<FormValues>({
            defaultValues: { name: 'initial' },
          });
          const [mode, setMode] = React.useState<'hidden' | 'visible'>(
            'hidden',
          );

          return (
            <>
              <button
                type="button"
                onClick={() =>
                  setValue('name', 'updated', { shouldDirty: true })
                }
              >
                Update
              </button>
              <button type="button" onClick={() => setMode('visible')}>
                Show
              </button>
              <Activity mode={mode}>
                <ActivityContent control={control} />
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

        expect(screen.getByTestId('dirty')).toHaveTextContent('dirty');
      },
    );

    itWithActivity(
      'should synchronize Controller field state when an Activity subtree becomes visible for the first time',
      () => {
        type FormValues = { name: string };

        const ActivityContent = ({
          control,
        }: {
          control: Control<FormValues>;
        }) => (
          <Controller
            control={control}
            name="name"
            render={({ field, fieldState }) => (
              <>
                <input {...field} />
                <span data-testid="error">
                  {fieldState.error?.message || 'no-error'}
                </span>
              </>
            )}
          />
        );

        const Component = () => {
          const { control, setError, clearErrors } = useForm<FormValues>({
            defaultValues: { name: 'initial' },
          });
          const [mode, setMode] = React.useState<'hidden' | 'visible' | null>(
            null,
          );

          return (
            <>
              <button
                type="button"
                onClick={() => setError('name', { message: 'Server said no.' })}
              >
                Set error
              </button>
              <button type="button" onClick={() => setMode('hidden')}>
                Mount hidden
              </button>
              <button type="button" onClick={() => clearErrors()}>
                Clear errors
              </button>
              <button type="button" onClick={() => setMode('visible')}>
                Show
              </button>
              {mode && (
                <Activity mode={mode}>
                  <ActivityContent control={control} />
                </Activity>
              )}
            </>
          );
        };

        render(
          <React.StrictMode>
            <Component />
          </React.StrictMode>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Set error' }));
        fireEvent.click(screen.getByRole('button', { name: 'Mount hidden' }));
        fireEvent.click(screen.getByRole('button', { name: 'Clear errors' }));
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByTestId('error')).toHaveTextContent('no-error');
      },
    );

    itWithActivity(
      'should resync defaultValues updated by resetField while Activity is hidden',
      () => {
        type FormValues = { name: string };

        const Watcher = React.memo(function Watcher({
          control,
        }: {
          control: Control<FormValues>;
        }) {
          const { defaultValues } = useFormState({ control });

          return <span data-testid="default">{defaultValues?.name}</span>;
        });

        const Component = () => {
          const [mode, setMode] = React.useState<'hidden' | 'visible'>(
            'visible',
          );
          const { register, resetField, control } = useForm<FormValues>({
            defaultValues: { name: 'a' },
          });

          return (
            <>
              <input {...register('name')} />
              <button type="button" onClick={() => setMode('hidden')}>
                Hide
              </button>
              <button type="button" onClick={() => setMode('visible')}>
                Show
              </button>
              <button
                type="button"
                onClick={() => resetField('name', { defaultValue: 'b' })}
              >
                Reset field
              </button>
              <Activity mode={mode}>
                <Watcher control={control} />
              </Activity>
            </>
          );
        };

        render(<Component />);

        expect(screen.getByTestId('default')).toHaveTextContent('a');

        fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reset field' }));
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByTestId('default')).toHaveTextContent('b');
      },
    );
  });

  it('should report isReady once the form has mounted', () => {
    const Child = ({ control }: { control: Control<{ test: string }> }) => {
      const { isReady } = useFormState({ control });

      return <p>{isReady ? 'ready' : 'not ready'}</p>;
    };

    const App = () => {
      const { control } = useForm<{ test: string }>();

      return <Child control={control} />;
    };

    render(<App />);

    expect(screen.getByText('ready')).toBeVisible();
  });

  it('should resync state when the subscribed name changes', () => {
    const Display = ({
      control,
      name,
    }: {
      control: Control<{ first: string; second: string }>;
      name: 'first' | 'second';
    }) => {
      const { isDirty } = useFormState({ control, name });

      return <p>{isDirty ? 'dirty' : 'pristine'}</p>;
    };

    const App = () => {
      const { control, setValue } = useForm<{ first: string; second: string }>({
        defaultValues: { first: '', second: '' },
      });
      const [name, setName] = React.useState<'first' | 'second'>('first');

      return (
        <>
          <Display control={control} name={name} />
          <button
            type="button"
            onClick={() => setValue('second', 'x', { shouldDirty: true })}
          >
            change second
          </button>
          <button type="button" onClick={() => setName('second')}>
            watch second
          </button>
        </>
      );
    };

    render(<App />);

    expect(screen.getByText('pristine')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'change second' }));
    expect(screen.getByText('pristine')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'watch second' }));
    expect(screen.getByText('dirty')).toBeVisible();
  });

  it('should resync state when the exact subscription option changes', () => {
    const Display = ({
      control,
      exact,
    }: {
      control: Control<{ first: string; second: string }>;
      exact: boolean;
    }) => {
      const { isDirty } = useFormState({
        control,
        name: 'first',
        exact,
      });

      return <p>{isDirty ? 'dirty' : 'pristine'}</p>;
    };

    const App = () => {
      const { control, setValue } = useForm<{ first: string; second: string }>({
        defaultValues: { first: '', second: '' },
      });
      const [exact, setExact] = React.useState(true);

      return (
        <>
          <Display control={control} exact={exact} />
          <button
            type="button"
            onClick={() => setValue('first.deep', 'x', { shouldDirty: true })}
          >
            change nested
          </button>
          <button type="button" onClick={() => setExact(false)}>
            watch parent
          </button>
        </>
      );
    };

    render(<App />);

    expect(screen.getByText('pristine')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'change nested' }));
    expect(screen.getByText('pristine')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'watch parent' }));
    expect(screen.getByText('dirty')).toBeVisible();
  });
});
