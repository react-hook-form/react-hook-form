import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import { Controller } from '../../controller';
import { createFormControl } from '../../logic/createFormControl';
import type {
  Control,
  FieldErrors,
  Resolver,
  UseFieldArrayReturn,
  UseFormProps,
  UseFormRegister,
  UseFormReturn,
} from '../../types';
import { useController } from '../../useController';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { useFormState } from '../../useFormState';
import { useWatch } from '../../useWatch';
import isEmptyObject from '../../utils/isEmptyObject';
import noop from '../../utils/noop';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('reset', () => {
  it.each([
    { keepValues: true },
    { keepFieldsRef: true },
    { keepDirtyValues: true },
  ])('omit retained disabled fields after reset with %j', async (options) => {
    const { register, subscribe, reset, getValues, handleSubmit } =
      createFormControl({
        defaultValues: { title: 'kept', enabled: 'yes' },
      });
    subscribe({ formState: { dirtyFields: true }, callback: () => {} });
    register('title');
    register('title', { disabled: true });
    register('enabled');

    const submit = () => handleSubmit((data) => data)();

    expect(await submit()).toEqual({ enabled: 'yes' });

    reset(undefined, options);

    expect(getValues()).toEqual({ title: 'kept', enabled: 'yes' });
    expect(await submit()).toEqual({ enabled: 'yes' });

    register('title', { disabled: false });

    expect(await submit()).toEqual({ title: 'kept', enabled: 'yes' });
  });

  it('unregister all fields after reset with keepValues', async () => {
    const { register, reset, unregister, handleSubmit } = createFormControl({
      defaultValues: { coupon: 'SPRING' },
    });
    const submit = () => handleSubmit((data) => data)();
    register('coupon');

    reset(undefined, { keepValues: true });
    expect(await submit()).toEqual({ coupon: 'SPRING' });

    unregister();
    expect(await submit()).toEqual({});
  });

  it('keeps disabled state consistent with retained registrations after reset', async () => {
    const { register, unregister, reset, handleSubmit } = createFormControl({
      defaultValues: { title: 'kept', enabled: 'yes' },
    });
    register('title');
    register('title', { disabled: true });
    register('enabled');

    const submit = () => handleSubmit((data) => data)();

    expect(await submit()).toEqual({ enabled: 'yes' });

    reset(undefined, { keepValues: true });

    expect(await submit()).toEqual({ enabled: 'yes' });

    unregister('title', { keepValue: true });

    expect(await submit()).toEqual({ title: 'kept', enabled: 'yes' });

    register('title');

    expect(await submit()).toEqual({ title: 'kept', enabled: 'yes' });

    register('title', { disabled: true });

    expect(await submit()).toEqual({ enabled: 'yes' });
  });

  it('drops disabled names whose field reference was discarded before reset', async () => {
    const { control, register, reset, handleSubmit } = createFormControl({
      defaultValues: { title: 'kept', enabled: 'yes' },
    });
    register('title');
    register('title', { disabled: true });
    register('enabled');

    expect(control._names.disabled.has('title')).toBe(true);

    delete control._fields.title;
    reset(undefined, { keepValues: true });

    expect(control._names.disabled.has('title')).toBe(false);
    expect(await handleSubmit((data) => data)()).toEqual({
      title: 'kept',
      enabled: 'yes',
    });
  });

  it('records disabled on a field first registration after reset', async () => {
    const { register, reset, handleSubmit } = createFormControl({
      defaultValues: { title: 'hidden', enabled: 'yes' },
    });
    register('title');
    register('title', { disabled: true });
    register('enabled');

    expect(await handleSubmit((data) => data)()).toEqual({ enabled: 'yes' });

    reset({ title: 'hidden2', enabled: 'no' });

    register('title', { disabled: true });
    register('enabled');

    expect(await handleSubmit((data) => data)()).toEqual({ enabled: 'no' });
  });

  it('records form level disabled on first registrations after reset', async () => {
    const { register, reset, handleSubmit } = createFormControl({
      defaultValues: { title: 'hidden', enabled: 'yes' },
      disabled: true,
    });
    register('title');
    register('enabled');

    expect(await handleSubmit((data) => data)()).toEqual({});

    reset({ title: 'hidden2', enabled: 'no' });

    register('title');
    register('enabled');

    expect(await handleSubmit((data) => data)()).toEqual({});
  });

  it('omits a disabled useController field from submit data after reset (#14027)', async () => {
    type FormValues = { a: string; b: string };
    const onSubmit = jest.fn();

    function Input({
      control,
      name,
      disabled,
    }: {
      control: Control<FormValues>;
      name: 'a' | 'b';
      disabled?: boolean;
    }) {
      const { field } = useController({ control, name, disabled });
      return <input {...field} />;
    }

    function App() {
      const { control, reset, handleSubmit } = useForm<FormValues>({
        defaultValues: { a: 'x', b: 'y' },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Input control={control} name="a" disabled />
          <Input control={control} name="b" />
          <button type="button" onClick={() => reset({ a: 'x2', b: 'y2' })}>
            reset
          </button>
          <button>submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ b: 'y' });

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0]).toEqual({ b: 'y2' });
  });

  it('reset the form and re-render the form', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());

    result.current.register('test');
    result.current.setValue('test', 'data');

    expect(result.current.formState.isSubmitted).toBeFalsy();
    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: 'data',
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(result.current.formState.isSubmitted).toBeTruthy();
    act(() => result.current.reset());
    expect(result.current.formState.isSubmitted).toBeFalsy();
  });

  it('reset form value', () => {
    let methods: any;
    const App = () => {
      methods = useForm<{
        test: string;
      }>();
      return (
        <form>
          <input {...methods.register('test')} />
        </form>
      );
    };
    render(<App />);

    act(() =>
      methods.reset({
        test: 'test',
      }),
    );

    expect(methods.getValues()).toEqual({
      test: 'test',
    });
  });

  it('reset the form with callback action', () => {
    const App = () => {
      const { register, reset } = useForm({
        defaultValues: {
          test: '',
        },
      });

      React.useEffect(() => {
        reset((formValues) => {
          return {
            ...formValues,
            test: 'test',
          };
        });
      }, [reset]);

      return (
        <form>
          <input {...register('test')} />
        </form>
      );
    };

    render(<App />);

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'test',
    );
  });

  it('set array value of multiple checkbox inputs correctly', async () => {
    const App = () => {
      const { register } = useForm<{
        test: string[];
      }>({
        defaultValues: {
          test: ['1', '2'],
        },
      });

      return (
        <>
          <input type="checkbox" value={'1'} {...register('test')} />
          <input type="checkbox" value={'2'} {...register('test')} />
        </>
      );
    };

    render(<App />);

    screen
      .getAllByRole('checkbox')
      .forEach((checkbox) =>
        expect((checkbox as HTMLInputElement).checked).toBeTruthy(),
      );
  });

  it('reset the form if ref is HTMLElement and parent element is not form', async () => {
    const mockReset = jest.spyOn(window.HTMLFormElement.prototype, 'reset');
    let methods: UseFormReturn<{
      test: string;
    }>;
    const App = () => {
      methods = useForm<{
        test: string;
      }>();
      return <input {...methods.register('test')} />;
    };
    render(<App />);

    act(() => methods.reset());

    expect(mockReset).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'resets when a form control shadows the native reset method (iframe: %s)',
    (insideFrame) => {
      const App = () => {
        const { register, reset, watch } = useForm({
          defaultValues: { reset: 'initial' },
        });

        return (
          <form>
            <input {...register('reset')} />
            <button type="button" onClick={() => reset()}>
              Reset
            </button>
            <output>{watch('reset')}</output>
          </form>
        );
      };
      const iframe = document.createElement('iframe');
      if (insideFrame) {
        document.body.append(iframe);
      }
      const { container, getByRole, unmount } = render(<App />, {
        container: insideFrame ? iframe.contentDocument!.body : undefined,
      });
      const input = getByRole('textbox');

      // jsdom does not implement named properties on forms.
      Object.defineProperty(container.querySelector('form'), 'reset', {
        value: input,
      });

      for (const value of ['edited', 'edited again']) {
        fireEvent.change(input, { target: { value } });
        expect(getByRole('status')).toHaveTextContent(value);

        fireEvent.click(getByRole('button', { name: 'Reset' }));

        expect(input).toHaveValue('initial');
        expect(getByRole('status')).toHaveTextContent('initial');
      }

      unmount();
      iframe.remove();
    },
  );

  it('preserves a callable reset method on the form', () => {
    const { register, reset } = createFormControl();
    const form = document.createElement('form');
    const input = document.createElement('input');
    form.append(input);
    register('test').ref(input);
    const nativeReset = form.reset;
    const resetMethod = jest.fn(function (this: HTMLFormElement) {
      nativeReset.call(this);
    });
    form.reset = resetMethod;

    reset();

    expect(resetMethod).toHaveBeenCalledTimes(1);
    expect(resetMethod.mock.contexts[0]).toBe(form);
  });

  it('set default value if values is specified to first argument', async () => {
    const { result } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );

    result.current.register('test');

    act(() => result.current.reset({ test: 'test' }));

    expect(result.current.control._defaultValues).toEqual({
      test: 'test',
    });
  });

  it('reset unmountFieldsState value when shouldUnregister set to false', () => {
    const { result } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );

    result.current.register('test');

    act(() => result.current.reset({ test: 'test' }));
  });

  it('not reset unmountFieldsState value by default', () => {
    const { result } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );

    result.current.register('test');

    act(() => result.current.reset({ test: 'test' }));
  });

  it('keep dirtyFields in sync with isDirty when reset with keepValues', () => {
    const { result } = renderHook(() => {
      const form = useForm({ defaultValues: { test: 'test1' } });
      form.formState.isDirty;
      form.formState.dirtyFields;
      return form;
    });

    result.current.register('test');

    act(() => {
      result.current.setValue('test', 'test', { shouldDirty: true });
    });

    act(() => {
      result.current.reset(undefined, { keepValues: true });
    });

    expect(result.current.formState.isDirty).toBeTruthy();
    expect(result.current.formState.dirtyFields).toEqual({ test: true });
  });

  it('derive dirtyFields from retained values when keeping both values and defaults', () => {
    const defaultValues = { firstName: 'Ada', lastName: 'Lovelace' };
    const { result } = renderHook(() => {
      const form = useForm({ defaultValues });
      form.formState.dirtyFields;
      return form;
    });

    act(() => {
      result.current.setValue('firstName', 'Grace', { shouldDirty: true });
    });

    act(() => {
      result.current.reset(
        { ...defaultValues, lastName: 'Hopper' },
        { keepValues: true, keepDefaultValues: true },
      );
    });

    expect(result.current.formState.dirtyFields).toEqual({ firstName: true });
    expect(result.current.getValues(undefined, { dirtyFields: true })).toEqual({
      firstName: 'Grace',
    });
  });

  it('preserve dirtyFields when keepValues, keepDefaultValues, and keepDirty are all enabled', () => {
    const defaultValues = { firstName: 'Ada', lastName: 'Lovelace' };
    const { result } = renderHook(() => {
      const form = useForm({ defaultValues });
      form.formState.isDirty;
      form.formState.dirtyFields;
      return form;
    });

    act(() => {
      result.current.setValue('firstName', 'Grace');
    });

    act(() => {
      result.current.reset(
        { ...defaultValues, lastName: 'Hopper' },
        { keepValues: true, keepDefaultValues: true, keepDirty: true },
      );
    });

    expect(result.current.formState.isDirty).toBe(false);
    expect(result.current.formState.dirtyFields).toEqual({});
    expect(result.current.getValues(undefined, { dirtyFields: true })).toEqual(
      {},
    );
  });

  it('derive isDirty and dirtyFields when calling reset({}) with keepValues', () => {
    const snapshots: Array<{ isDirty?: boolean; dirtyFields?: unknown }> = [];
    const { result } = renderHook(() => {
      const form = useForm({ defaultValues: { name: 'Ada' } });
      form.formState.dirtyFields;
      return form;
    });

    const unsubscribe = result.current.subscribe({
      formState: { isDirty: true, dirtyFields: true },
      callback: ({ isDirty, dirtyFields }) => {
        snapshots.push({ isDirty, dirtyFields });
      },
    });

    act(() => {
      result.current.setValue('name', 'Grace', { shouldDirty: true });
    });

    snapshots.length = 0;

    act(() => {
      result.current.reset({}, { keepValues: true });
    });

    unsubscribe();

    expect(snapshots).toEqual([{ isDirty: true, dirtyFields: { name: true } }]);
    expect(result.current.formState.dirtyFields).toEqual({ name: true });
    expect(result.current.getValues(undefined, { dirtyFields: true })).toEqual({
      name: 'Grace',
    });
  });

  it('preserve isDirty and dirtyFields when calling reset({}) with keepDirty', () => {
    const { result } = renderHook(() => {
      const form = useForm({ defaultValues: { name: 'Ada' } });
      form.formState.isDirty;
      form.formState.dirtyFields;
      return form;
    });

    act(() => {
      result.current.setValue('name', 'Grace', { shouldDirty: true });
    });

    act(() => {
      result.current.reset({}, { keepDirty: true });
    });

    expect(result.current.formState.isDirty).toBe(true);
    expect(result.current.formState.dirtyFields).toEqual({ name: true });
  });

  it('preserve isDirty and dirtyFields when calling reset({}) with keepDirtyValues', () => {
    const { result } = renderHook(() => {
      const form = useForm({
        defaultValues: { first: 'Ada', last: 'Lovelace' },
      });
      form.formState.isDirty;
      form.formState.dirtyFields;
      return form;
    });

    act(() => {
      result.current.setValue('first', 'Grace', { shouldDirty: true });
    });

    act(() => {
      result.current.reset({}, { keepDirtyValues: true });
    });

    expect(result.current.formState.isDirty).toBe(true);
    expect(result.current.formState.dirtyFields).toEqual({ first: true });
    expect(result.current.getValues(undefined, { dirtyFields: true })).toEqual({
      first: 'Grace',
    });
  });

  it('derive isDirty and dirtyFields when calling reset({}) with keepDefaultValues', () => {
    const { result } = renderHook(() => {
      const form = useForm({
        defaultValues: { first: 'Ada', last: 'Lovelace' },
      });
      form.formState.isDirty;
      form.formState.dirtyFields;
      return form;
    });

    act(() => {
      result.current.reset({}, { keepDefaultValues: true });
    });

    expect(result.current.formState.isDirty).toBe(true);
    expect(result.current.formState.dirtyFields).toEqual({
      first: true,
      last: true,
    });
  });

  it('clear isDirty and dirtyFields when calling reset({}) without keep options', () => {
    const { result } = renderHook(() => {
      const form = useForm({ defaultValues: { name: 'Ada' } });
      form.formState.isDirty;
      form.formState.dirtyFields;
      return form;
    });

    act(() => {
      result.current.setValue('name', 'Grace', { shouldDirty: true });
    });

    act(() => {
      result.current.reset({});
    });

    expect(result.current.formState.isDirty).toBe(false);
    expect(result.current.formState.dirtyFields).toEqual({});
  });

  it('not reset form values when keepValues is specified', () => {
    const App = () => {
      const { register, reset } = useForm();

      return (
        <>
          <input {...register('test')} />
          <button
            type={'button'}
            onClick={() =>
              reset(undefined, {
                keepValues: true,
              })
            }
          >
            reset
          </button>
        </>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test',
      },
    });

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'test',
    );
  });

  it('not reset form defaultValues when keepDefaultValues is specified', async () => {
    const App = () => {
      const {
        register,
        reset,
        formState: { isDirty },
      } = useForm({
        defaultValues: {
          test: 'test1',
        },
      });

      return (
        <>
          <input {...register('test')} />
          <p>{isDirty ? 'dirty' : ''}</p>
          <button
            type={'button'}
            onClick={() =>
              reset(undefined, {
                keepValues: true,
              })
            }
          >
            reset
          </button>
        </>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test',
      },
    });

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'test',
    );

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test2',
      },
    });

    expect(await screen.findByText('dirty')).toBeVisible();

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test1',
      },
    });

    expect(screen.queryByText('dirty')).not.toBeInTheDocument();
  });

  it('update dirty and dirtyFields when keepDefaultValues and updatedValues is provided', async () => {
    function App() {
      const {
        register,
        reset,
        formState: { isDirty, dirtyFields },
      } = useForm({
        defaultValues: {
          firstName: 'test',
        },
      });

      return (
        <form>
          <input {...register('firstName')} placeholder="First Name" />
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <p>{JSON.stringify(dirtyFields)}</p>

          <button
            type="button"
            onClick={() => {
              reset(
                {
                  firstName: 'other',
                },
                {
                  keepDefaultValues: true,
                },
              );
            }}
          >
            test
          </button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('dirty')).toBeVisible();
    expect(screen.getByText('{"firstName":true}')).toBeVisible();
  });

  it('not be dirty after reset without values when keepDefaultValues is set', async () => {
    function App() {
      const {
        register,
        reset,
        formState: { isDirty, dirtyFields },
      } = useForm({
        defaultValues: {
          firstName: 'test',
        },
      });

      return (
        <form>
          <input {...register('firstName')} placeholder="First Name" />
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <p>{JSON.stringify(dirtyFields)}</p>

          <button
            type="button"
            onClick={() => reset(undefined, { keepDefaultValues: true })}
          >
            reset
          </button>
        </form>
      );
    }

    render(<App />);

    fireEvent.input(screen.getByRole('textbox'), {
      target: { value: 'changed' },
    });

    expect(await screen.findByText('dirty')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('pristine')).toBeVisible();
    expect(screen.getByText('{}')).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveValue('test');
  });

  it('not reset if keepStateOption is specified', async () => {
    let formState = {};
    const onSubmit = jest.fn();

    const App = () => {
      const {
        register,
        handleSubmit,
        reset,
        formState: { touchedFields, errors, isDirty },
      } = useForm<{ test: string }>({
        defaultValues: {
          test: '',
        },
      });

      formState = { touchedFields, errors, isDirty };

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <input {...register('test', { required: true, minLength: 3 })} />
          <button>submit</button>
          <button
            onClick={() => {
              reset(
                { test: '' },
                {
                  keepErrors: true,
                  keepDirty: true,
                  keepIsSubmitted: true,
                  keepIsSubmitSuccessful: true,
                  keepTouched: true,
                  keepSubmitCount: true,
                },
              );
            }}
            type={'button'}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test',
      },
    });

    fireEvent.blur(screen.getByRole('textbox'));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    await waitFor(() =>
      expect(formState).toEqual({
        errors: {},
        isDirty: true,
        touchedFields: {
          test: true,
        },
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    expect(formState).toEqual({
      errors: {},
      isDirty: true,
      touchedFields: {
        test: true,
      },
    });
  });

  it('reset field array fine with empty value', async () => {
    let data: unknown;
    const App = () => {
      const { control, register, reset, handleSubmit } = useForm<{
        test: {
          firstName: string;
          lastName: string;
        }[];
      }>();
      const { fields } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form
          onSubmit={handleSubmit((d) => {
            data = d;
          })}
        >
          {fields.map((field, index) => (
            <div key={field.id}>
              <input {...register(`test.${index}.firstName` as const)} />
              <Controller
                control={control}
                name={`test.${index}.lastName` as const}
                render={({ field }) => <input {...field} />}
              />
            </div>
          ))}

          <button>submit</button>

          <button type={'button'} onClick={() => reset()}>
            reset
          </button>
          <button
            type={'button'}
            onClick={() =>
              reset({
                test: [{ firstName: 'test', lastName: 'test' }],
              })
            }
          >
            reset with value
          </button>
        </form>
      );
    };

    render(<App />);

    const resetButton = screen.getByRole('button', { name: 'reset' });
    const submitButton = screen.getByRole('button', { name: 'submit' });

    fireEvent.click(resetButton);
    fireEvent.click(submitButton);

    await waitFor(() => expect(data).toEqual({}));

    fireEvent.click(screen.getByRole('button', { name: 'reset with value' }));
    fireEvent.click(submitButton);

    await waitFor(() =>
      expect(data).toEqual({
        test: [{ firstName: 'test', lastName: 'test' }],
      }),
    );
  });

  it('return reset nested value', () => {
    const getValuesResult: unknown[] = [];

    function App() {
      const [, update] = React.useState({});
      const { register, reset, getValues } = useForm<{
        names: { name: string }[];
      }>({
        defaultValues: {
          names: [{ name: 'test' }],
        },
      });

      React.useEffect(() => {
        reset({ names: [{ name: 'Bill' }, { name: 'Luo' }] });
      }, [reset]);

      getValuesResult.push(getValues());

      return (
        <form>
          <input {...register('names.0.name')} placeholder="Name" />
          <button type={'button'} onClick={() => update({})}>
            update
          </button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(getValuesResult).toEqual([
      {
        names: [
          {
            name: 'test',
          },
        ],
      },
      {
        names: [
          {
            name: 'Bill',
          },
          {
            name: 'Luo',
          },
        ],
      },
      {
        names: [
          {
            name: 'Bill',
          },
          {
            name: 'Luo',
          },
        ],
      },
    ]);
  });

  it('keep defaultValues after reset with shouldKeepDefaultValues', async () => {
    type FormValues = { test: string; test1: string };
    const ControlledInput = ({ control }: { control: Control<FormValues> }) => {
      const { field } = useController({
        name: 'test',
        control,
      });

      return <input {...field} />;
    };

    function App() {
      const { control, register, reset } = useForm<FormValues>({
        defaultValues: { test: 'test', test1: 'test1' },
      });
      const resetData = () => {
        reset(undefined, { keepDefaultValues: true });
      };

      return (
        <form>
          <ControlledInput control={control} />
          <input {...register('test1')} />
          <input type="button" onClick={resetData} value="Reset" />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'data' },
    });

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'data' },
    });

    fireEvent.click(screen.getByRole('button'));

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('test');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('test1');
  });

  describe('when reset optional props set to keepDirtyValues', () => {
    describe('with uncontrolled components', () => {
      let updatedDirtyFields: Record<string, boolean> = {};
      let updatedDirty = false;
      let submittedValue: unknown = {};

      function App() {
        const [showButton, setShowButton] = React.useState(false);
        const {
          reset,
          register,
          handleSubmit,
          formState: { dirtyFields, isDirty },
        } = useForm();

        updatedDirtyFields = dirtyFields;
        updatedDirty = isDirty;

        React.useEffect(() => {
          setTimeout(() => {
            reset(
              {
                firstName: 'bill',
                lastName: 'luo',
              },
              { keepDirtyValues: true },
            );
            setShowButton(true);
          }, 500);
        }, [reset]);

        return (
          <form
            onSubmit={handleSubmit((data) => {
              submittedValue = data;
            })}
          >
            <input {...register('firstName')} placeholder="First Name" />
            <input {...register('lastName')} placeholder="Last Name" />

            {showButton && (
              <button
                type="button"
                onClick={() => {
                  reset();
                }}
              >
                reset
              </button>
            )}
            <button>submit</button>
          </form>
        );
      }

      it('only update new reset values', async () => {
        render(<App />);

        await waitFor(() =>
          expect(
            (screen.getByPlaceholderText('First Name') as HTMLInputElement)
              .value,
          ).toEqual('bill'),
        );

        fireEvent.click(screen.getByRole('button', { name: 'reset' }));

        expect(updatedDirtyFields).toEqual({});
        expect(updatedDirty).toBeFalsy();

        expect(
          (screen.getByPlaceholderText('First Name') as HTMLInputElement).value,
        ).toEqual('bill');

        expect(updatedDirtyFields).toEqual({});
        expect(updatedDirty).toBeFalsy();

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(submittedValue).toEqual({
            firstName: 'bill',
            lastName: 'luo',
          }),
        );
      });

      it('only update none dirty fields and keep other values updated', async () => {
        render(<App />);

        fireEvent.change(screen.getByPlaceholderText('First Name'), {
          target: {
            value: 'test',
          },
        });

        await waitFor(() =>
          expect(
            (screen.getByPlaceholderText('Last Name') as HTMLInputElement)
              .value,
          ).toEqual('luo'),
        );

        expect(updatedDirtyFields).toEqual({
          firstName: true,
        });
        expect(updatedDirty).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(submittedValue).toEqual({
            firstName: 'test',
            lastName: 'luo',
          }),
        );

        fireEvent.click(screen.getByRole('button', { name: 'reset' }));

        expect(
          (screen.getByPlaceholderText('First Name') as HTMLInputElement).value,
        ).toEqual('bill');

        expect(updatedDirtyFields).toEqual({});
        expect(updatedDirty).toBeFalsy();

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(submittedValue).toEqual({
            firstName: 'bill',
            lastName: 'luo',
          }),
        );
      });

      it('treat previously-undirty fields as dirty when keepDefaultValues is set', async () => {
        let updatedDirtyFields: Record<string, boolean> = {};
        let updatedDirty = false;

        function App() {
          const {
            reset,
            register,
            handleSubmit,
            formState: { dirtyFields, isDirty },
          } = useForm({ defaultValues: { firstName: '', lastName: '' } });

          function resetKeepDefaults() {
            reset(
              {
                firstName: 'bill',
                lastName: 'luo',
              },
              {
                keepDefaultValues: true,
                keepDirtyValues: true,
              },
            );
          }

          updatedDirtyFields = dirtyFields;
          updatedDirty = isDirty;

          return (
            <form
              onSubmit={handleSubmit((data) => {
                submittedValue = data;
              })}
            >
              <input {...register('firstName')} placeholder="First Name" />
              <input {...register('lastName')} placeholder="Last Name" />

              <button
                type="button"
                onClick={() => {
                  resetKeepDefaults();
                }}
              >
                reset keep defaults
              </button>
              <button>submit</button>
            </form>
          );
        }

        render(<App />);

        fireEvent.click(
          screen.getByRole('button', { name: 'reset keep defaults' }),
        );

        await waitFor(() =>
          expect(
            (screen.getByPlaceholderText('Last Name') as HTMLInputElement)
              .value,
          ).toEqual('luo'),
        );

        expect(
          (screen.getByPlaceholderText('First Name') as HTMLInputElement).value,
        ).toEqual('bill');

        // Both fields were updated, the defaults were kept, so both should be dirty
        expect(updatedDirtyFields).toEqual({
          firstName: true,
          lastName: true,
        });

        expect(updatedDirty).toBeTruthy();
      });
    });

    describe('with controlled components', () => {
      let updatedDirtyFields: Record<string, boolean> = {};
      let updatedDirty = false;
      let submittedValue: unknown = {};

      function App() {
        const [showButton, setShowButton] = React.useState(false);
        const {
          reset,
          control,
          handleSubmit,
          formState: { dirtyFields, isDirty },
        } = useForm({
          defaultValues: {
            firstName: '',
            lastName: '',
          },
        });

        updatedDirtyFields = dirtyFields;
        updatedDirty = isDirty;

        React.useEffect(() => {
          setTimeout(() => {
            reset(
              {
                firstName: 'bill',
                lastName: 'luo',
              },
              { keepDirtyValues: true },
            );
            setShowButton(true);
          }, 500);
        }, [reset]);

        return (
          <form
            onSubmit={handleSubmit((data) => {
              submittedValue = data;
            })}
          >
            <Controller
              control={control}
              render={({ field }) => {
                return <input {...field} placeholder="First Name" />;
              }}
              name={'firstName'}
            />
            <Controller
              control={control}
              render={({ field }) => {
                return <input {...field} placeholder="Last Name" />;
              }}
              name={'lastName'}
            />

            {showButton && (
              <button
                type="button"
                onClick={() => {
                  reset();
                }}
              >
                reset
              </button>
            )}

            <button>submit</button>
          </form>
        );
      }

      it('only update new reset values', async () => {
        render(<App />);

        await waitFor(() =>
          expect(
            (screen.getByPlaceholderText('First Name') as HTMLInputElement)
              .value,
          ).toEqual('bill'),
        );

        fireEvent.click(screen.getByRole('button', { name: 'reset' }));

        expect(updatedDirtyFields).toEqual({});
        expect(updatedDirty).toBeFalsy();

        expect(
          (screen.getByPlaceholderText('First Name') as HTMLInputElement).value,
        ).toEqual('bill');

        expect(updatedDirtyFields).toEqual({});
        expect(updatedDirty).toBeFalsy();

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(submittedValue).toEqual({
            firstName: 'bill',
            lastName: 'luo',
          }),
        );
      });

      it('only update none dirty fields and keep other values updated', async () => {
        render(<App />);

        fireEvent.change(screen.getByPlaceholderText('First Name'), {
          target: {
            value: 'test',
          },
        });

        await waitFor(() =>
          expect(
            (screen.getByPlaceholderText('Last Name') as HTMLInputElement)
              .value,
          ).toEqual('luo'),
        );

        expect(updatedDirtyFields).toEqual({
          firstName: true,
        });
        expect(updatedDirty).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(submittedValue).toEqual({
            firstName: 'test',
            lastName: 'luo',
          }),
        );

        fireEvent.click(screen.getByRole('button', { name: 'reset' }));

        expect(
          (screen.getByPlaceholderText('First Name') as HTMLInputElement).value,
        ).toEqual('bill');

        expect(updatedDirtyFields).toEqual({});
        expect(updatedDirty).toBeFalsy();

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(submittedValue).toEqual({
            firstName: 'bill',
            lastName: 'luo',
          }),
        );
      });
    });

    it('merge nested object at leaf granularity, keeping only the dirty leaf and updating a clean sibling that is not bound to an input (#13627)', async () => {
      type FormValues = {
        user: { name: string; email: string };
      };

      let submittedValue: FormValues | undefined = undefined;
      let doReset: (() => void) | undefined;

      function App() {
        const { register, handleSubmit, reset, getValues } =
          useForm<FormValues>({
            values: {
              user: { name: 'bill', email: 'bill@old.com' },
            },
            resetOptions: { keepDirtyValues: true },
          });

        doReset = () =>
          reset(
            { user: { name: getValues('user.name'), email: 'bill@new.com' } },
            { keepDirtyValues: true },
          );

        return (
          <form
            onSubmit={handleSubmit((data) => {
              submittedValue = data;
            })}
          >
            <input {...register('user.name')} placeholder="Name" />
            <button>submit</button>
          </form>
        );
      }

      render(<App />);

      fireEvent.change(screen.getByPlaceholderText('Name'), {
        target: { value: 'edited-name' },
      });

      act(() => doReset!());

      expect(
        (screen.getByPlaceholderText('Name') as HTMLInputElement).value,
      ).toEqual('edited-name');

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(submittedValue).toEqual({
          user: { name: 'edited-name', email: 'bill@new.com' },
        }),
      );
    });

    function DirtyState({ control }: { control: Control<any> }) {
      const { isDirty } = useFormState({ control });

      return <p>{isDirty ? 'dirty' : 'pristine'}</p>;
    }

    function ServerForm({
      next,
      useValuesProp,
    }: {
      next: { first: string; last: string };
      useValuesProp?: boolean;
    }) {
      const [values, setValues] = React.useState({ first: 'a', last: 'b' });
      const { control, register, reset } = useForm({
        defaultValues: { first: 'a', last: 'b' },
        ...(useValuesProp
          ? { values, resetOptions: { keepDirtyValues: true } }
          : {}),
      });

      return (
        <form>
          <input {...register('first')} aria-label="first" />
          <input {...register('last')} aria-label="last" />
          <DirtyState control={control} />
          <button
            type="button"
            onClick={() =>
              useValuesProp
                ? setValues(next)
                : reset(next, { keepDirtyValues: true })
            }
          >
            update
          </button>
        </form>
      );
    }

    const editAndUpdate = () => {
      fireEvent.change(screen.getByLabelText('first'), {
        target: { value: 'edited' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'update' }));
    };

    it.each([false, true])(
      'keep isDirty for a child subscriber (values prop: %s)',
      (useValuesProp) => {
        render(
          <ServerForm
            next={{ first: 'a', last: 'new' }}
            useValuesProp={useValuesProp}
          />,
        );

        editAndUpdate();

        expect(screen.getByLabelText('first')).toHaveValue('edited');
        expect(screen.getByLabelText('last')).toHaveValue('new');
        expect(screen.getByText('dirty')).toBeInTheDocument();
      },
    );

    it('report dirty again when a later reset differs from the kept value', () => {
      const { rerender } = render(
        <ServerForm next={{ first: 'edited', last: 'b' }} />,
      );

      editAndUpdate();
      expect(screen.getByText('pristine')).toBeInTheDocument();

      rerender(<ServerForm next={{ first: 'server', last: 'b' }} />);
      fireEvent.click(screen.getByRole('button', { name: 'update' }));

      expect(screen.getByLabelText('first')).toHaveValue('edited');
      expect(screen.getByText('dirty')).toBeInTheDocument();
    });

    it('report pristine when the new value matches the edit', () => {
      render(<ServerForm next={{ first: 'edited', last: 'b' }} />);

      editAndUpdate();

      expect(screen.getByText('pristine')).toBeInTheDocument();
    });

    it('keep a pristine form with shouldUnregister pristine', () => {
      const defaultValues = { first: 'a', hidden: 'h' };

      function App() {
        const { control, register, reset } = useForm({
          defaultValues,
          shouldUnregister: true,
        });

        return (
          <form>
            <input {...register('first')} />
            <DirtyState control={control} />
            <button
              type="button"
              onClick={() => reset(defaultValues, { keepDirtyValues: true })}
            >
              update
            </button>
          </form>
        );
      }

      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: 'update' }));

      expect(screen.getByText('pristine')).toBeInTheDocument();
    });
  });

  it('allow resetting unmounted field array', () => {
    type FormValues = {
      test: { name: string }[];
    };

    const FieldArray = ({
      control,
      register,
    }: {
      control: Control<FormValues>;
      register: UseFormRegister<FormValues>;
    }) => {
      const { fields, append } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <div>
          {fields.map((field, index) => {
            return (
              <input
                key={field.id}
                {...register(`test.${index}.name` as const)}
              />
            );
          })}
          <button
            onClick={() => {
              append({ name: '' });
            }}
          >
            append
          </button>
        </div>
      );
    };

    const App = () => {
      const [show, setShow] = React.useState(true);
      const { control, register, reset } = useForm<FormValues>();

      return (
        <div>
          {show && <FieldArray control={control} register={register} />}
          <button
            onClick={() => {
              setShow(!show);
            }}
          >
            toggle
          </button>
          <button
            onClick={() => {
              reset({
                test: [{ name: 'test' }],
              });
            }}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    expect(screen.getAllByRole('textbox').length).toEqual(2);

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    expect(screen.getAllByRole('textbox').length).toEqual(1);
  });

  it('only return register input when reset is invoked with shouldUnregister:true', async () => {
    let submittedData = {};

    const App = () => {
      const { reset, handleSubmit } = useForm({
        defaultValues: {
          test: 'bill',
        },
        shouldUnregister: true,
      });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            submittedData = data;
          })}
        >
          <button>submit</button>
          <button
            type={'button'}
            onClick={() => {
              reset({
                test: '1234',
              });
            }}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(submittedData).toEqual({});

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(submittedData).toEqual({});
  });

  it('update controlled input correctly with shouldUnregister set to true', () => {
    function App() {
      const { register, reset, control } = useForm({
        defaultValues: { uncontrolled: '', control: '' },
        shouldUnregister: true,
      });

      return (
        <form>
          <input {...register('uncontrolled')} />
          <Controller
            render={({ field }) => (
              <input
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
              />
            )}
            name="control"
            control={control}
          />

          <button
            type="button"
            onClick={() => {
              reset({ uncontrolled: 'uncontrolled', control: 'control' });
            }}
          >
            reset
          </button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('uncontrolled');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('control');
  });

  it('keep reset value for conditionally mounted controlled fields with shouldUnregister', async () => {
    let submittedData = {};

    const App = () => {
      const { control, watch, handleSubmit, reset } = useForm<{
        name: string;
        age: string;
      }>({
        shouldUnregister: true,
        defaultValues: {
          name: '',
        },
      });
      const showAge = !!watch('name');

      return (
        <form
          onSubmit={handleSubmit((data) => {
            submittedData = data;
          })}
        >
          <Controller
            name="name"
            control={control}
            render={({ field: { onChange, name, ref, value } }) => (
              <input
                ref={ref}
                name={name}
                value={value || ''}
                onChange={onChange}
              />
            )}
          />
          {showAge && (
            <Controller
              name="age"
              control={control}
              render={({ field: { onChange, name, ref, value } }) => (
                <input
                  ref={ref}
                  name={name}
                  value={value || ''}
                  onChange={onChange}
                />
              )}
            />
          )}
          <button
            type="button"
            onClick={() => {
              reset({ name: 'name', age: '3' });
            }}
          >
            reset with values
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'reset with values' }));

    await waitFor(() =>
      expect(
        (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
      ).toBe('3'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(submittedData).toEqual({ name: 'name', age: '3' }),
    );
  });

  it('keep input values when keepValues is set to true', () => {
    function App() {
      const { register, handleSubmit, reset } = useForm();
      const [show, setShow] = React.useState(true);

      return (
        <form onSubmit={handleSubmit(noop)}>
          <input {...register('firstName')} placeholder="First Name" />
          {show && <input {...register('lastName')} placeholder="Last Name" />}
          <button
            type="button"
            onClick={() => {
              reset({}, { keepValues: true });
            }}
          >
            reset
          </button>
          <button
            type="button"
            onClick={() => {
              setShow(!show);
            }}
          >
            toggle
          </button>
          <input type="submit" />
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'test' },
    });
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'test' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('test');
  });

  it('not update isMounted when isValid is subscribed', async () => {
    const mounted: unknown[] = [];

    const App = () => {
      const { control, reset } = useForm();

      mounted.push(control._state.mount);

      React.useEffect(() => {
        reset({});
      }, [reset]);

      return <form />;
    };

    render(<App />);

    expect(mounted).toEqual([false, true]);
  });

  it('update isMounted when isValid is subscribed', async () => {
    const mounted: unknown[] = [];
    let tempControl: Control = {} as Control;

    const App = () => {
      const {
        control,
        reset,
        formState: { isValid },
      } = useForm();

      mounted.push(control._state.mount);
      tempControl = control;

      React.useEffect(() => {
        reset({});
      }, [reset]);

      return (
        <form>
          <p>{isValid ? 'true' : 'false'}</p>
        </form>
      );
    };

    render(<App />);

    expect(await screen.findByText('false')).toBeVisible();

    // With fix for #13088, mount is set based on conditions including !isEmptyObject(_formValues)
    // When reset({}) is called, _formValues becomes {}, so mount becomes true
    expect(mounted).toEqual([false, false]);

    expect(tempControl._state.mount).toBeTruthy();
  });

  it('reset values but keep defaultValues', async () => {
    const App = () => {
      const { register, control, reset } = useForm({
        defaultValues: {
          test: 'test',
          test1: 'test1',
        },
      });

      return (
        <>
          <input {...register('test')} />
          <Controller
            control={control}
            render={({ field }) => <input {...field} />}
            name={'test1'}
          />
          <button
            onClick={() => {
              reset(
                {
                  test: 'changed1',
                  test1: 'changed2',
                },
                { keepDefaultValues: true },
              );
            }}
          >
            reset
          </button>
          <p>{JSON.stringify(control._defaultValues)}</p>
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(
      await screen.findByText('{"test":"test","test1":"test1"}'),
    ).toBeVisible();
    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('changed1');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('changed2');
  });

  it('reset field array async', () => {
    let tempFields: unknown[] = [];

    function App() {
      const { control, reset } = useForm<{
        names: {
          test: string;
        }[];
      }>({
        defaultValues: {
          names: [],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'names',
      });

      tempFields = fields;

      return (
        <form>
          <button
            type="button"
            onClick={() => {
              setTimeout(() => {
                reset();
              }, 100);
            }}
          >
            reset
          </button>
          <button
            type="button"
            onClick={() =>
              append({
                test: '1',
              })
            }
          >
            append
          </button>
          <ul>
            {fields.map((item, index) => (
              <Controller
                key={item.id}
                render={({ field }) => <input {...field} />}
                name={`names.${index}.test`}
                control={control}
              />
            ))}
          </ul>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(tempFields).toEqual([]);
  });

  it('reset the form after submitted', async () => {
    function App() {
      const {
        register,
        control,
        handleSubmit,
        reset,
        formState: { isDirty, dirtyFields },
      } = useForm({
        defaultValues: {
          something: 'anything',
          test: [{ firstName: 'Bill', lastName: 'Luo' }],
        },
      });
      const { fields } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            reset({ ...data });
          })}
        >
          <p>is dirty? {isDirty ? 'yes' : 'no'}</p>
          <p>{JSON.stringify(dirtyFields)}</p>
          <input {...register('something')} />
          <ul>
            {fields.map((item, index) => {
              return (
                <li key={item.id}>
                  <input
                    defaultValue={`${item.firstName}`}
                    {...register(`test.${index}.firstName`)}
                  />

                  <Controller
                    render={({ field }) => <input {...field} />}
                    name={`test.${index}.lastName`}
                    control={control}
                    defaultValue={item.lastName}
                  />
                </li>
              );
            })}
          </ul>

          <button>Submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: '1' },
    });
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: '2' },
    });
    fireEvent.change(screen.getAllByRole('textbox')[2], {
      target: { value: '3' },
    });

    expect(screen.getByText(/yes/i)).toBeVisible();
    expect(
      screen.getByText(
        `{"something":true,"test":[{"firstName":true,"lastName":true}]}`,
      ),
    ).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText(/no/i)).toBeVisible();

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('1');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('2');
    expect(
      (screen.getAllByRole('textbox')[2] as HTMLInputElement).value,
    ).toEqual('3');
  });

  it('keep isSubmitted and isSubmitSuccessful value when flags are set', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());

    expect(result.current.formState.isSubmitted).toBeFalsy();
    expect(result.current.formState.isSubmitSuccessful).toBeFalsy();

    await act(() =>
      result.current.reset(undefined, {
        keepIsSubmitted: true,
        keepIsSubmitSuccessful: true,
      }),
    );
    expect(result.current.formState.isSubmitted).toBeFalsy();
    expect(result.current.formState.isSubmitSuccessful).toBeFalsy();

    result.current.register('test');
    result.current.setValue('test', 'data');

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: 'data',
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(result.current.formState.isSubmitted).toBeTruthy();
    expect(result.current.formState.isSubmitSuccessful).toBeTruthy();

    act(() =>
      result.current.reset(undefined, {
        keepIsSubmitted: true,
        keepIsSubmitSuccessful: true,
      }),
    );

    expect(result.current.formState.isSubmitted).toBeTruthy();
    expect(result.current.formState.isSubmitSuccessful).toBeTruthy();
  });

  it('keep track on updated defaultValues', async () => {
    function App() {
      const {
        handleSubmit,
        reset,
        formState: { defaultValues },
      } = useForm({
        defaultValues: { firstName: 'Bill', lastName: 'Luo' },
      });

      return (
        <form
          onSubmit={handleSubmit(() => {
            reset({ firstName: 'Bill1', lastName: 'Luo1' });
          })}
        >
          <button>Submit</button>
          <p>{defaultValues?.firstName}</p>
          <p>{defaultValues?.lastName}</p>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(screen.getByText('Bill1')).toBeVisible();
      expect(screen.getByText('Luo1')).toBeVisible();
    });
  });

  it('reset to empty values in useWatch and watch when calling reset with empty object', async () => {
    const defaultValues = {
      something: 'anything',
    };

    function App() {
      const { control, reset, register, watch } = useForm({
        defaultValues,
      });
      const watchValue = watch('something');
      const useWatchValue = useWatch({
        control,
        name: 'something',
      });

      return (
        <form>
          <input {...register('something')} />
          <button
            type="button"
            onClick={() => {
              reset({});
            }}
          >
            reset
          </button>
          <p>watch: {watchValue}</p>
          <p>useWatch: {useWatchValue}</p>
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: '1' },
    });

    expect(screen.getByText('watch: 1')).toBeVisible();
    expect(screen.getByText('useWatch: 1')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByText('watch:')).toBeVisible();
    expect(screen.getByText('useWatch:')).toBeVisible();
  });

  it('use values passed to reset({}) as new defaultValues on submit', async () => {
    let submittedData: unknown;

    function App() {
      const { reset, handleSubmit } = useForm({
        defaultValues: {
          name: {
            firstName: 'John',
            lastName: 'Doe',
          },
        },
      });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            submittedData = data;
          })}
        >
          <button type="submit">submit</button>
          <button
            type="button"
            onClick={() => {
              reset({});
            }}
          >
            reset
          </button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(submittedData).toEqual({}));
  });

  it('set _formValues to empty object after reset({})', () => {
    const { result } = renderHook(() =>
      useForm({
        defaultValues: {
          name: {
            firstName: 'John',
            lastName: 'Doe',
          },
        },
      }),
    );

    act(() => result.current.reset({}));

    expect(result.current.getValues()).toEqual({});
    expect(result.current.control._defaultValues).toEqual({});
  });

  it('keep mounted value after reset with keep dirty values', async () => {
    function App() {
      const {
        getValues,
        reset,
        register,
        formState: { isValid },
      } = useForm({
        mode: 'onChange',
      });

      return (
        <form>
          <input
            {...register('value', { required: true })}
            defaultValue="Any default value!"
          />
          <p>{getValues().test}</p>
          <p>isValid = {isValid ? 'true' : 'false'}</p>
          <button
            type="button"
            onClick={() => reset({ test: '34' }, { keepDirtyValues: true })}
          >
            reset
          </button>
        </form>
      );
    }

    render(<App />);

    expect(await screen.findByText('isValid = true')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      screen.getByText('34');
    });
  });

  it('keep dirty array value after reset with keepDirtyValues', async () => {
    function App() {
      const {
        getValues,
        reset,
        setValue,
        formState: { isDirty },
      } = useForm<{
        array: string[];
      }>({
        mode: 'onChange',
        defaultValues: {
          array: [],
        },
      });

      return (
        <form>
          <input defaultValue="users#0" />
          <p>{`users#${getValues().array.length}`}</p>
          <p>isDirty = {isDirty ? 'true' : 'false'}</p>
          <button
            data-testid="dirtyButton"
            type="button"
            onClick={() => setValue('array', ['1'], { shouldDirty: true })}
          >
            dirty
          </button>
          <button
            data-testid="resetButton"
            type="button"
            onClick={() => reset({ array: [] }, { keepDirtyValues: true })}
          >
            reset
          </button>
        </form>
      );
    }

    render(<App />);

    expect(await screen.findByText('isDirty = false')).toBeVisible();
    await waitFor(() => {
      screen.getByText('users#0');
    });

    fireEvent.click(screen.getByTestId('dirtyButton'));
    expect(await screen.findByText('isDirty = true')).toBeVisible();
    await waitFor(() => {
      screen.getByText('users#1');
    });

    fireEvent.click(screen.getByTestId('resetButton'));

    await waitFor(() => {
      screen.getByText('users#1');
    });
  });

  it('keep a dirty undefined value after reset with keepDirtyValues', () => {
    type FormValues = {
      name?: string;
      other: string;
    };

    let form: UseFormReturn<FormValues>;

    function App() {
      form = useForm<FormValues>({
        defaultValues: { name: 'a', other: 'x' },
      });
      const { dirtyFields, isDirty } = form.formState;

      return (
        <form>
          <input {...form.register('name')} placeholder="name" />
          <input {...form.register('other')} placeholder="other" />
          <p>
            {JSON.stringify(dirtyFields)} {String(isDirty)}
          </p>
        </form>
      );
    }

    render(<App />);

    act(() => {
      form.setValue('name', undefined, { shouldDirty: true });
    });
    act(() => {
      form.reset({ name: 'b', other: 'y' }, { keepDirtyValues: true });
    });

    expect(form.getValues()).toEqual({ name: undefined, other: 'y' });
    expect(screen.getByPlaceholderText('name')).toHaveValue('');
    expect(screen.getByPlaceholderText('other')).toHaveValue('y');
    expect(form.formState.dirtyFields).toEqual({ name: true });
    expect(form.formState.isDirty).toBe(true);
  });

  it('clear a field reset to undefined with keepDirtyValues', () => {
    type FormValues = {
      name?: string;
      other: string;
    };

    let form: UseFormReturn<FormValues>;

    function App() {
      form = useForm<FormValues>({
        defaultValues: { name: 'a', other: 'x' },
      });
      void form.formState.dirtyFields;

      return (
        <form>
          <input {...form.register('name')} placeholder="name" />
          <input {...form.register('other')} placeholder="other" />
        </form>
      );
    }

    render(<App />);

    act(() => {
      form.reset({ other: 'y' }, { keepDirtyValues: true });
    });

    expect(screen.getByPlaceholderText('name')).toHaveValue('a');
    expect(screen.getByPlaceholderText('other')).toHaveValue('y');

    act(() => {
      form.reset({ name: undefined, other: 'z' }, { keepDirtyValues: true });
    });

    expect(form.getValues()).toEqual({ name: undefined, other: 'z' });
    expect(screen.getByPlaceholderText('name')).toHaveValue('');
    expect(screen.getByPlaceholderText('other')).toHaveValue('z');
  });

  it('keep dirty fields for dynamic controller name when keepDirty and keepDirtyValues are true', async () => {
    type FormValues = {
      name_es: string;
      name_en: string;
    };

    const defaultValues: FormValues = {
      name_es: 'Espanol',
      name_en: 'English',
    };

    function App() {
      const {
        control,
        reset,
        formState: { dirtyFields },
      } = useForm<FormValues>({
        defaultValues,
      });
      const [language, setLanguage] = React.useState<'es' | 'en'>('en');

      return (
        <form>
          <Controller
            control={control}
            name={`name_${language}`}
            render={({ field }) => <input {...field} />}
          />
          <button
            type="button"
            onClick={() => {
              setLanguage((prev) => (prev === 'en' ? 'es' : 'en'));
              reset(defaultValues, { keepDirty: true, keepDirtyValues: true });
            }}
          >
            toggle
          </button>
          <p data-testid="dirtyFields">{JSON.stringify(dirtyFields)}</p>
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'Test 1',
      },
    });

    expect(screen.getByTestId('dirtyFields').textContent).toBe(
      '{"name_en":true}',
    );

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    await waitFor(() =>
      expect(screen.getByTestId('dirtyFields').textContent).toBe(
        '{"name_en":true}',
      ),
    );
  });

  it('not mutate data outside of library', () => {
    const defaultValues = {
      test: 'ok',
    };

    const App = () => {
      const { register, reset, resetField } = useForm();

      return (
        <form>
          <input {...register('test')} />
          <button type="button" onClick={() => reset(defaultValues)}>
            reset
          </button>
          <button
            type="button"
            onClick={() => resetField('test', { defaultValue: 'error' })}
          >
            resetField
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'resetField' }));

    expect(defaultValues.test).toBe('ok');
  });

  it('not reset value to undefined with onSubmit data', async () => {
    const onSubmit = jest.fn();
    const App = () => {
      const { handleSubmit, reset, register } = useForm({
        defaultValues: {
          test: 'test' as string | undefined,
        },
      });

      return (
        <form onSubmit={handleSubmit((data) => onSubmit(data))}>
          <button
            onClick={() => {
              reset(
                {
                  test: undefined,
                },
                {
                  keepDefaultValues: true,
                },
              );
            }}
          >
            reset
          </button>
          <input {...register('test')} />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        test: 'test',
      }),
    );
  });

  it('clear validation errors after reset to prevent false errors on subsequent submissions (Next.js 16 Server Actions fix)', async () => {
    const resolver = jest.fn(
      async (data: { name: string; description?: string }) => {
        const errors: FieldErrors<{ name: string; description?: string }> = {};

        if (!data.name || data.name.length < 2) {
          errors.name = {
            type: 'min',
            message: 'Name must be at least 2 characters',
          };
        }

        if (data.description && data.description.length < 5) {
          errors.description = {
            type: 'min',
            message: 'Description must be at least 5 characters',
          };
        }

        return {
          values: isEmptyObject(errors) ? data : {},
          errors,
        };
      },
    );

    const onSubmit = jest.fn();
    let methods: UseFormReturn<{ name: string; description?: string }>;

    const App = () => {
      methods = useForm<{ name: string; description?: string }>({
        resolver,
        defaultValues: {
          name: '',
          description: '',
        },
      });

      return (
        <form
          onSubmit={methods.handleSubmit(async (data) => {
            // Simulate Next.js Server Action
            await new Promise((resolve) => setTimeout(resolve, 100));
            onSubmit(data);
            // Call reset after successful submission
            methods.reset();
          })}
        >
          <input {...methods.register('name')} />
          {methods.formState.errors.name && (
            <p>{methods.formState.errors.name.message}</p>
          )}
          <input {...methods.register('description')} />
          {methods.formState.errors.description && (
            <p>{methods.formState.errors.description.message}</p>
          )}
          <button type="submit">Submit</button>
        </form>
      );
    };

    render(<App />);

    // First submission with valid data
    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'validname' },
    });
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'validdescription' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'validname',
      description: 'validdescription',
    });

    // Wait for reset to complete
    await waitFor(() => {
      expect(methods.formState.errors).toEqual({});
    });

    // Second submission with valid data after reset
    // This should not show validation errors
    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'newname' },
    });
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'newdescription' },
    });

    // Clear previous calls
    onSubmit.mockClear();
    resolver.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'newname',
      description: 'newdescription',
    });

    // Verify no error messages are displayed
    expect(
      screen.queryByText('Name must be at least 2 characters'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Description must be at least 5 characters'),
    ).not.toBeInTheDocument();
  });

  it('keep isValid value when reset is called with keepIsValid option', async () => {
    let formState: { isValid: boolean } = { isValid: false };

    const App = () => {
      const {
        register,
        reset,
        formState: { isValid },
      } = useForm({
        defaultValues: { name: 'Mike' },
        mode: 'onChange',
      });

      formState = { isValid };

      return (
        <div>
          <p>
            <input {...register('name', { required: true })} />
          </p>
          <button
            onClick={() => {
              reset({ name: '' }, { keepIsValid: true });
            }}
          >
            reset with keepIsValid
          </button>
          <button
            onClick={() => {
              reset({ name: '' });
            }}
          >
            reset without keepIsValid
          </button>
          <p>is valid: {isValid ? 'true' : 'false'}</p>
        </div>
      );
    };

    render(<App />);

    const input = screen.getByRole('textbox') as HTMLInputElement;

    await waitFor(() => {
      expect(screen.getByText('is valid: true')).toBeInTheDocument();
    });

    expect(formState).toEqual({ isValid: true });
    expect(input.value).toBe('Mike');

    // Reset with keepIsValid
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'reset with keepIsValid' }),
      );
    });

    await waitFor(() => {
      expect(input.value).toBe('');
    });

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    expect(screen.getByText('is valid: true')).toBeInTheDocument();
    expect(formState).toEqual({ isValid: true });

    // Reset without keepIsValid
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'reset without keepIsValid' }),
      );
    });

    await waitFor(() => {
      expect(input.value).toBe('');
    });

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    // Verify isValid value is false after reset without keepIsValid
    expect(screen.getByText('is valid: false')).toBeInTheDocument();
    expect(formState).toEqual({ isValid: false });
  });

  it.each([
    {
      initialValue: '',
      resetValue: 'value',
      otherValue: 'value',
      expectedTrigger: true,
      expectedValid: true,
    },
    {
      initialValue: 'value',
      resetValue: '',
      otherValue: 'value',
      expectedTrigger: false,
      expectedValid: false,
    },
    {
      initialValue: 'value',
      resetValue: 'value',
      otherValue: '',
      expectedTrigger: true,
      expectedValid: false,
    },
  ])(
    'recompute preserved isValid after triggering a field ($expectedTrigger, $expectedValid)',
    async ({
      initialValue,
      resetValue,
      otherValue,
      expectedTrigger,
      expectedValid,
    }) => {
      const { result } = renderHook(() => {
        const methods = useForm({
          defaultValues: { test: initialValue, other: 'value' },
          mode: 'onChange',
        });

        methods.register('test', { required: true });
        methods.register('other', { required: true });
        methods.formState.isValid;

        return methods;
      });

      await waitFor(() =>
        expect(result.current.formState.isValid).toBe(!expectedValid),
      );

      act(() => {
        result.current.reset(
          { test: resetValue, other: otherValue },
          { keepIsValid: true },
        );
      });

      expect(result.current.formState.isValid).toBe(!expectedValid);

      await act(async () => {
        expect(await result.current.trigger('test')).toBe(expectedTrigger);
      });

      await waitFor(() =>
        expect(result.current.formState.isValid).toBe(expectedValid),
      );
    },
  );

  it('keep isValid value when form has resetOptions.keepIsValid configured', async () => {
    let formState: { isValid: boolean } = { isValid: false };

    const App = () => {
      const {
        register,
        reset,
        formState: { isValid },
      } = useForm({
        defaultValues: { name: 'Mike' },
        mode: 'onChange',
        resetOptions: {
          keepIsValid: true,
        },
      });

      formState = { isValid };

      return (
        <div>
          <p>
            <input {...register('name', { required: true })} />
          </p>
          <button
            onClick={() => {
              reset({ name: '' });
            }}
          >
            reset
          </button>
          <p>is valid: {isValid ? 'true' : 'false'}</p>
        </div>
      );
    };

    render(<App />);

    const input = screen.getByRole('textbox') as HTMLInputElement;

    await waitFor(() => {
      expect(screen.getByText('is valid: true')).toBeInTheDocument();
    });

    expect(formState).toEqual({ isValid: true });
    expect(input.value).toBe('Mike');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    await waitFor(() => {
      expect(input.value).toBe('');
    });

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    expect(screen.getByText('is valid: true')).toBeInTheDocument();
    expect(formState).toEqual({ isValid: true });
  });

  it('cancel a pending delayError timer so the reset error does not come back', async () => {
    jest.useFakeTimers();

    const message = 'too long.';

    const App = () => {
      const {
        register,
        reset,
        formState: { errors },
      } = useForm<{ test: string }>({
        delayError: 500,
        mode: 'onChange',
      });

      return (
        <div>
          <input {...register('test', { maxLength: 4 })} />
          <button type="button" onClick={() => reset()}>
            reset
          </button>
          {errors.test && <p>{message}</p>}
        </div>
      );
    };

    render(<App />);

    // Schedule a delayed error, then reset the form before the delay elapses.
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

    // The delay itself must still work, otherwise the assertion above would
    // pass even if no timer had been scheduled in the first place.
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '654321' },
      });
    });

    expect(screen.queryByText(message)).not.toBeInTheDocument();

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    expect(screen.getByText(message)).toBeVisible();

    jest.useRealTimers();
  });

  it('clear isValidating when reset is called while a validation is pending', async () => {
    let resolveResolver: (() => void) | undefined;

    const App = () => {
      const [visible, setVisible] = React.useState(true);
      const {
        register,
        reset,
        formState: { isValid, isValidating, validatingFields },
      } = useForm<{ test: string }>({
        defaultValues: { test: '' },
        resolver: async (values) => {
          await new Promise<void>((resolve) => {
            resolveResolver = resolve;
          });
          return { values, errors: {} };
        },
      });

      return (
        <div>
          {visible && <input {...register('test')} />}
          <p>{`valid:${isValid}`}</p>
          <p>{`status:${isValidating ? 'validating' : 'idle'}`}</p>
          <p>{`tracked:${Object.keys(validatingFields).join(',')}`}</p>
          <button
            type="button"
            onClick={() => {
              reset();
              setVisible(false);
            }}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      resolveResolver && resolveResolver();
    });

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });
    });

    expect(screen.getByText(/^status:/).textContent).toEqual(
      'status:validating',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    expect(screen.getByText(/^status:/).textContent).toEqual('status:idle');
    expect(screen.getByText(/^tracked:/).textContent).toEqual('tracked:');

    // The field is gone, so the in-flight resolver has no mounted name left to
    // clear and cannot undo a stale flag on its own.
    await act(async () => {
      resolveResolver && resolveResolver();
    });

    expect(screen.getByText(/^status:/).textContent).toEqual('status:idle');
    expect(screen.getByText(/^tracked:/).textContent).toEqual('tracked:');
  });

  it('keep isValidating when reset is called with keepIsValidating option', async () => {
    let resolveResolver: (() => void) | undefined;

    const App = () => {
      const [visible, setVisible] = React.useState(true);
      const {
        register,
        reset,
        formState: { isValid, isValidating, validatingFields },
      } = useForm<{ test: string }>({
        defaultValues: { test: '' },
        resolver: async (values) => {
          await new Promise<void>((resolve) => {
            resolveResolver = resolve;
          });
          return { values, errors: {} };
        },
      });

      return (
        <div>
          {visible && <input {...register('test')} />}
          <p>{`valid:${isValid}`}</p>
          <p>{`status:${isValidating ? 'validating' : 'idle'}`}</p>
          <p>{`tracked:${Object.keys(validatingFields).join(',')}`}</p>
          <button
            type="button"
            onClick={() => {
              reset(undefined, { keepIsValidating: true });
              setVisible(false);
            }}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      resolveResolver && resolveResolver();
    });

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    expect(screen.getByText(/^status:/).textContent).toEqual(
      'status:validating',
    );
    expect(screen.getByText(/^tracked:/).textContent).toEqual('tracked:test');
  });

  // #13714/#13715 clear `isValidating`/`validatingFields` on reset, but the
  // resolver call started by the earlier trigger() is never cancelled or
  // invalidated. When it finally settles after reset() has already restored
  // clean values, executeSchemaAndUpdateState() still writes its (stale)
  // result into `_formState.errors`, resurrecting an error that belongs to
  // input the user no longer has on screen.
  it('not resurrect a resolver error that settles after reset() clears the field', async () => {
    let resolveResolver:
      | ((result: { values: unknown; errors: unknown }) => void)
      | undefined;
    const receivedValues: Array<{ test: string }> = [];

    const App = () => {
      const {
        register,
        reset,
        trigger,
        formState: { errors },
      } = useForm<{ test: string }>({
        defaultValues: { test: '' },
        resolver: (values) => {
          receivedValues.push(values);
          return new Promise((resolve) => {
            resolveResolver = resolve;
          });
        },
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
          <button type="button" onClick={() => void trigger('test')}>
            trigger
          </button>
          <button type="button" onClick={() => reset({ test: '' })}>
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'invalid' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    });

    // Sanity check: the resolver actually ran against the invalid input and
    // is still pending.
    expect(receivedValues).toEqual([{ test: 'invalid' }]);
    expect(resolveResolver).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
    expect(screen.getByRole('textbox')).toHaveValue('');

    // The stale trigger()/resolver call — still validating the discarded
    // 'invalid' input — settles only now, after reset() already restored a
    // clean form.
    await act(async () => {
      resolveResolver!({
        values: {},
        errors: {
          test: { type: 'manual', message: 'stale error' },
        },
      });
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
  });

  // Control for the regression above: without an intervening reset(), the
  // same delayed resolver result must still be applied as usual.
  it('apply a delayed resolver error normally when reset() is not called', async () => {
    let resolveResolver:
      | ((result: { values: unknown; errors: unknown }) => void)
      | undefined;

    const App = () => {
      const {
        register,
        trigger,
        formState: { errors },
      } = useForm<{ test: string }>({
        defaultValues: { test: '' },
        resolver: () =>
          new Promise((resolve) => {
            resolveResolver = resolve;
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
          <button type="button" onClick={() => void trigger('test')}>
            trigger
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'invalid' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    });

    expect(resolveResolver).toBeDefined();

    await act(async () => {
      resolveResolver!({
        values: {},
        errors: {
          test: { type: 'manual', message: 'stale error' },
        },
      });
    });

    expect(screen.getByText(/^error:/).textContent).toEqual(
      'error:stale error',
    );
  });

  // A stale resolver settling after reset() must not clear validatingFields
  // for a field that a newer, still-pending trigger() call is validating.
  it('keep a newer trigger validation marked as validating when a stale resolver from before reset settles', async () => {
    const resolveCalls: Array<
      (result: { values: unknown; errors: unknown }) => void
    > = [];

    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: 'old' },
        resolver: () =>
          new Promise((resolve) => {
            resolveCalls.push(resolve);
          }),
      });
      form.formState.isValidating;
      form.formState.validatingFields;
      return form;
    });

    let staleTrigger!: Promise<boolean>;
    let freshTrigger!: Promise<boolean>;

    await act(async () => {
      staleTrigger = result.current.trigger('test');
    });

    await act(async () => {
      result.current.reset({ test: 'new' });
    });

    await act(async () => {
      freshTrigger = result.current.trigger('test');
    });

    expect(resolveCalls).toHaveLength(2);
    expect(result.current.formState.isValidating).toBe(true);

    // The pre-reset resolver settles first; the post-reset one is still
    // pending and must keep validatingFields set.
    await act(async () => {
      resolveCalls[0]({
        values: {},
        errors: { test: { type: 'manual', message: 'stale error' } },
      });
      await staleTrigger;
    });

    expect(result.current.formState.isValidating).toBe(true);
    expect(result.current.formState.validatingFields).toEqual({
      test: true,
    });

    await act(async () => {
      resolveCalls[1]({ values: { test: 'new' }, errors: {} });
      await freshTrigger;
    });

    expect(result.current.formState.isValidating).toBe(false);
  });

  // A stale resolver settling after reset({ keepIsValid: true }) must not
  // overwrite the isValid value that keepIsValid deliberately preserved:
  // an empty `errors` object from a discarded validation pass is not the
  // same thing as the form actually being valid.
  it('not overwrite a keepIsValid-preserved isValid when a stale resolver settles after reset', async () => {
    const invalidResult = {
      values: {},
      errors: { test: { type: 'manual', message: 'invalid' } },
    };
    let resolveStale: ((result: typeof invalidResult) => void) | undefined;
    let callCount = 0;

    const { result } = renderHook(() =>
      useForm<{ test: string }>({
        defaultValues: { test: 'invalid' },
        resolver: () => {
          callCount += 1;
          return callCount === 1
            ? Promise.resolve(invalidResult)
            : new Promise<typeof invalidResult>((resolve) => {
                resolveStale = resolve;
              });
        },
      }),
    );

    const observedIsValid: Array<boolean | undefined> = [];
    const unsubscribe = result.current.subscribe({
      formState: { isValid: true },
      callback: (formState) => observedIsValid.push(formState.isValid),
    });

    // First trigger establishes a real, current isValid: false.
    await act(async () => {
      await result.current.trigger('test');
    });
    expect(observedIsValid.at(-1)).toBe(false);

    let staleTrigger!: Promise<boolean>;
    await act(async () => {
      staleTrigger = result.current.trigger('test');
    });

    // keepIsValid explicitly preserves the current isValid across reset,
    // even though errors are cleared.
    await act(async () => {
      result.current.reset({ test: 'still invalid' }, { keepIsValid: true });
    });
    expect(observedIsValid.at(-1)).toBe(false);

    // The pre-reset resolver settles after reset — its (still-invalid)
    // result must not flip the preserved isValid back to true.
    await act(async () => {
      resolveStale!(invalidResult);
      await staleTrigger;
    });

    expect(observedIsValid.at(-1)).toBe(false);
    unsubscribe();
  });

  it('not overwrite a keepIsValid-preserved isValid when a stale built-in trigger() settles after reset', async () => {
    const resolvers: Array<(result: string | boolean) => void> = [];
    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: 'invalid' },
      });
      form.formState.isValid;
      return form;
    });
    result.current.register('test', {
      validate: () =>
        new Promise<string | boolean>((resolve) => {
          resolvers.push(resolve);
        }),
    });

    let first!: Promise<boolean>;
    await act(async () => {
      first = result.current.trigger();
    });
    await act(async () => {
      resolvers.splice(0).forEach((resolve) => resolve('invalid'));
      await first;
    });
    expect(result.current.formState.isValid).toBe(false);

    let stale!: Promise<boolean>;
    await act(async () => {
      stale = result.current.trigger();
    });
    await act(async () => {
      result.current.reset({ test: 'still invalid' }, { keepIsValid: true });
    });
    await act(async () => {
      resolvers.splice(0).forEach((resolve) => resolve('invalid'));
      await stale;
    });

    expect(result.current.formState.isValid).toBe(false);
  });

  // Control: with no intervening reset(), a slow built-in trigger() result is
  // still applied as usual.
  it('apply a delayed built-in trigger() result when reset() is not called', async () => {
    const resolvers: Array<(result: string | boolean) => void> = [];
    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: '' },
      });
      form.formState.isValid;
      form.formState.touchedFields;
      return form;
    });
    result.current.register('test', {
      validate: () =>
        new Promise<string | boolean>((resolve) => {
          resolvers.push(resolve);
        }),
    });

    let pending!: Promise<boolean>;
    await act(async () => {
      pending = result.current.trigger(undefined, { shouldTouch: true });
    });
    await act(async () => {
      resolvers.splice(0).forEach((resolve) => resolve('invalid'));
      await pending;
    });

    expect(result.current.formState.isValid).toBe(false);
    expect(result.current.formState.touchedFields).toEqual({ test: true });
  });

  it('keep isValidating true after keepIsValidating reset even once the stale resolver settles', async () => {
    // keepIsValidating intentionally skips the reset-time clear; nothing
    // re-derives isValidating from a resolver call discarded by reset(), so
    // it stays true until a fresh trigger()/validation for the field runs.
    type Result = {
      values: { test: string };
      errors: FieldErrors<{ test: string }>;
    };
    const completions: Array<(value: Result) => void> = [];
    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: 'old' },
        resolver: () =>
          new Promise<Result>((resolve) => completions.push(resolve)),
      });
      form.register('test');
      form.formState.isValidating;
      form.formState.validatingFields;
      return form;
    });
    let old!: Promise<boolean>;
    await act(async () => {
      old = result.current.trigger('test');
    });
    await act(async () => {
      result.current.reset({ test: 'new' }, { keepIsValidating: true });
    });
    expect(result.current.formState.isValidating).toBe(true);
    await act(async () => {
      completions[0]({ values: { test: 'old' }, errors: {} });
      expect(await old).toBe(true);
    });
    expect(result.current.formState.isValidating).toBe(true);
    expect(result.current.formState.validatingFields).toEqual({
      test: true,
    });

    let fresh!: Promise<boolean>;
    await act(async () => {
      fresh = result.current.trigger('test');
    });
    await act(async () => {
      completions[1]({ values: { test: 'new' }, errors: {} });
      await fresh;
    });
    expect(result.current.formState.isValidating).toBe(false);
  });

  it('return the discarded validation result without touching or focusing reset fields', async () => {
    const invalid = {
      values: {},
      errors: { test: { type: 'manual', message: 'old error' } },
    };
    let complete!: (value: typeof invalid) => void;
    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: 'old' },
        resolver: () =>
          new Promise<typeof invalid>((resolve) => {
            complete = resolve;
          }),
      });
      form.formState.touchedFields;
      form.formState.errors;
      return form;
    });
    const focus = jest.fn();
    result.current.register('test').ref({ name: 'test', value: 'old', focus });
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = result.current.trigger('test', {
        shouldTouch: true,
        shouldFocus: true,
      });
    });
    await act(async () => {
      result.current.reset({ test: 'new' });
    });
    await act(async () => {
      complete(invalid);
      expect(await pending).toBe(false);
    });
    expect(result.current.formState.touchedFields).toEqual({});
    expect(result.current.formState.errors).toEqual({});
    expect(focus).not.toHaveBeenCalled();
  });

  it('not touch or focus reset fields when a stale built-in trigger settles', async () => {
    const resolvers: Array<(result: string | boolean) => void> = [];
    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: 'old' },
      });
      form.formState.touchedFields;
      form.formState.errors;
      return form;
    });
    const focus = jest.fn();
    result.current
      .register('test', {
        validate: () =>
          new Promise<string | boolean>((resolve) => {
            resolvers.push(resolve);
          }),
      })
      .ref({ name: 'test', value: 'old', focus });
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = result.current.trigger('test', {
        shouldTouch: true,
        shouldFocus: true,
      });
    });
    await act(async () => {
      result.current.reset({ test: 'new' });
    });
    await act(async () => {
      resolvers.splice(0, 1)[0]('old error');
      await pending;
    });
    expect(result.current.formState.touchedFields).toEqual({});
    expect(result.current.formState.errors).toEqual({});
    expect(focus).not.toHaveBeenCalled();
  });

  it('not delay a current error when a pre-reset trigger settles', async () => {
    jest.useFakeTimers();

    type Result = {
      values: { test: string };
      errors: FieldErrors<{ test: string }>;
    };
    let complete!: (value: Result) => void;
    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: 'old' },
        delayError: 100,
        resolver: () =>
          new Promise<Result>((resolve) => {
            complete = resolve;
          }),
      });
      form.formState.errors;
      return form;
    });
    let pending!: Promise<boolean>;
    // delayError is an internal trigger option used by validation flows.
    const options = { delayError: true, shouldFocus: false };
    await act(async () => {
      pending = result.current.trigger('test', options);
    });
    await act(async () => {
      result.current.reset({ test: 'new' });
    });
    await act(async () => {
      result.current.setError('test', {
        type: 'server',
        message: 'current error',
      });
    });
    await act(async () => {
      complete({ values: { test: 'old' }, errors: {} });
      await pending;
    });
    expect(result.current.formState.errors.test?.message).toBe('current error');
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(result.current.formState.errors.test?.message).toBe('current error');
  });

  it('not delay a current error when a pre-reset built-in trigger settles', async () => {
    let complete!: (result: string | boolean) => void;
    const { result } = renderHook(() => {
      const form = useForm<{ test: string }>({
        defaultValues: { test: 'old' },
        delayError: 100,
      });
      form.formState.errors;
      return form;
    });
    result.current.register('test', {
      validate: () =>
        new Promise<string | boolean>((resolve) => {
          complete = resolve;
        }),
    });
    let pending!: Promise<boolean>;
    const options = { delayError: true, shouldFocus: false };
    await act(async () => {
      pending = result.current.trigger('test', options);
    });
    await act(async () => {
      result.current.reset({ test: 'new' });
    });
    await act(async () => {
      result.current.setError('test', {
        type: 'server',
        message: 'current error',
      });
    });
    await act(async () => {
      complete(true);
      await pending;
    });
    expect(result.current.formState.errors.test?.message).toBe('current error');
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(result.current.formState.errors.test?.message).toBe('current error');
  });

  // #13722 and #13733 added a _resetCallId guard to executeSchemaAndUpdateState
  // and handleSubmit, but the resolver call started by a keystroke was left
  // unguarded, so it still writes its discarded result into a form that
  // reset() has already cleaned. _updateIsFieldValueUpdated normally masks
  // this by bailing when the in-flight value no longer matches the current
  // one, which is why a reset that keeps or restores the same value is needed
  // to see it.
  it('not resurrect an onChange resolver error that settles after reset({ keepValues: true })', async () => {
    let resolveResolver:
      | ((result: { values: unknown; errors: unknown }) => void)
      | undefined;

    const App = () => {
      const {
        register,
        reset,
        formState: { errors },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
        resolver: () =>
          new Promise((resolve) => {
            resolveResolver = resolve;
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
          <button
            type="button"
            onClick={() => reset(undefined, { keepValues: true })}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'invalid' },
      });
    });

    // Sanity check: the keystroke really did start a resolver call that is
    // still pending.
    expect(resolveResolver).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');

    await act(async () => {
      resolveResolver!({
        values: {},
        errors: { test: { type: 'manual', message: 'stale error' } },
      });
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
  });

  it('not resurrect an onChange resolver error when reset() restores the same value', async () => {
    let resolveResolver:
      | ((result: { values: unknown; errors: unknown }) => void)
      | undefined;

    const App = () => {
      const {
        register,
        reset,
        formState: { errors },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
        resolver: () =>
          new Promise((resolve) => {
            resolveResolver = resolve;
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
          <button type="button" onClick={() => reset({ test: 'invalid' })}>
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'invalid' },
      });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    await act(async () => {
      resolveResolver!({
        values: {},
        errors: { test: { type: 'manual', message: 'stale error' } },
      });
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
  });

  // The discarded call must not clear validatingFields either, or a newer
  // keystroke that is still waiting on the resolver reports itself as done.
  it('keep a newer onChange validation marked as validating when a stale resolver from before reset settles', async () => {
    const resolveCalls: Array<
      (result: { values: unknown; errors: unknown }) => void
    > = [];

    const App = () => {
      const {
        register,
        reset,
        formState: { errors, isValidating, validatingFields },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
        resolver: () =>
          new Promise((resolve) => {
            resolveCalls.push(resolve);
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
          <p>{`validating:${isValidating}`}</p>
          <p>{`validatingFields:${JSON.stringify(validatingFields)}`}</p>
          <button
            type="button"
            onClick={() => reset(undefined, { keepValues: true })}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'stale' },
      });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'fresh' },
      });
    });

    expect(resolveCalls).toHaveLength(2);
    expect(screen.getByText(/^validating:/).textContent).toEqual(
      'validating:true',
    );

    await act(async () => {
      resolveCalls[0]({
        values: {},
        errors: { test: { type: 'manual', message: 'stale error' } },
      });
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
    expect(screen.getByText(/^validating:/).textContent).toEqual(
      'validating:true',
    );
    expect(screen.getByText(/^validatingFields:/).textContent).toEqual(
      'validatingFields:{"test":true}',
    );

    await act(async () => {
      resolveCalls[1]({ values: { test: 'fresh' }, errors: {} });
    });

    expect(screen.getByText(/^validating:/).textContent).toEqual(
      'validating:false',
    );
  });

  // Control: with no intervening reset(), a slow onChange resolver result is
  // still applied as usual.
  it('apply a delayed onChange resolver error when reset() is not called', async () => {
    let resolveResolver:
      | ((result: { values: unknown; errors: unknown }) => void)
      | undefined;

    const App = () => {
      const {
        register,
        formState: { errors },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
        resolver: () =>
          new Promise((resolve) => {
            resolveResolver = resolve;
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'invalid' },
      });
    });

    await act(async () => {
      resolveResolver!({
        values: {},
        errors: { test: { type: 'manual', message: 'stale error' } },
      });
    });

    expect(screen.getByText(/^error:/).textContent).toEqual(
      'error:stale error',
    );
  });
  // #13744 guarded the resolver branch of onChange, but the built-in
  // validation branch runs the same shape of async work and was left
  // unguarded, so a `validate` promise that settles after reset() still
  // writes its result into the cleaned form state.
  it('not resurrect an onChange validate error that settles after reset', async () => {
    let resolveValidate: ((result: string | boolean) => void) | undefined;

    const App = () => {
      const {
        register,
        reset,
        formState: { errors },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
      });

      return (
        <div>
          <input
            {...register('test', {
              validate: () =>
                new Promise<string | boolean>((resolve) => {
                  resolveValidate = resolve;
                }),
            })}
          />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
          <button
            type="button"
            onClick={() => reset(undefined, { keepValues: true })}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'invalid' },
      });
    });

    // Sanity check: the keystroke really did start a validate call that is
    // still pending.
    expect(resolveValidate).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');

    await act(async () => {
      resolveValidate!('stale error');
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
  });

  // The isValid pass that follows an error-free field validation is a second
  // suspension point, so a reset() landing there must discard its result too.
  it('not apply a stale isValid computed by an onChange validation that spans reset', async () => {
    const resolvers: Array<(result: string | boolean) => void> = [];

    const App = () => {
      const {
        register,
        reset,
        formState: { isValid },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: 'ok' },
      });

      return (
        <div>
          <input
            {...register('test', {
              validate: () =>
                new Promise<string | boolean>((resolve) => {
                  resolvers.push(resolve);
                }),
            })}
          />
          <p>{`valid:${isValid}`}</p>
          <button
            type="button"
            onClick={() => reset(undefined, { keepValues: true })}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      resolvers.splice(0).forEach((resolve) => resolve(true));
    });

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'changed' },
      });
    });

    // The keystroke's own field validation passes, which is what starts the
    // separate isValid pass this test is about.
    expect(resolvers).toHaveLength(1);

    await act(async () => {
      resolvers.splice(0, 1)[0](true);
    });

    expect(resolvers).toHaveLength(1);
    expect(screen.getByText(/^valid:/).textContent).toEqual('valid:true');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    await act(async () => {
      resolvers.splice(0, 1)[0]('stale error');
    });

    expect(screen.getByText(/^valid:/).textContent).toEqual('valid:true');
  });

  // Control: with no intervening reset(), a slow built-in validate result is
  // still applied as usual.
  it('apply a delayed onChange validate error when reset() is not called', async () => {
    let resolveValidate: ((result: string | boolean) => void) | undefined;

    const App = () => {
      const {
        register,
        formState: { errors },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
      });

      return (
        <div>
          <input
            {...register('test', {
              validate: () =>
                new Promise<string | boolean>((resolve) => {
                  resolveValidate = resolve;
                }),
            })}
          />
          <p>{`error:${errors.test ? errors.test.message : 'none'}`}</p>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'invalid' },
      });
    });

    await act(async () => {
      resolveValidate!('stale error');
    });

    expect(screen.getByText(/^error:/).textContent).toEqual(
      'error:stale error',
    );
  });

  it.each([
    ['a validate rule', false],
    ['a resolver', true],
  ])(
    'not apply a stale isValid pass from %s that spans a keepIsValid reset',
    async (_, withResolver) => {
      const checks: Array<(valid: boolean) => void> = [];
      const check = () =>
        new Promise<boolean>((resolve) => {
          checks.push(resolve);
        });

      const App = () => {
        const {
          register,
          reset,
          formState: { isValid },
        } = useForm<{ test: string }>({
          defaultValues: { test: 'invalid' },
          resolver: withResolver
            ? async (values) => {
                if (await check()) {
                  return { values, errors: {} };
                }
                return {
                  values: {},
                  errors: { test: { type: 'manual', message: 'invalid' } },
                };
              }
            : undefined,
        });

        return (
          <div>
            <input
              {...register('test', {
                validate: withResolver ? undefined : check,
              })}
            />
            <p>{`valid:${isValid}`}</p>
            <button
              type="button"
              onClick={() =>
                reset({ test: 'still invalid' }, { keepIsValid: true })
              }
            >
              reset
            </button>
          </div>
        );
      };

      render(<App />);

      await act(async () => {
        checks.splice(0).forEach((complete) => complete(false));
      });

      expect(screen.getByText(/^valid:/).textContent).toEqual('valid:false');

      // In onSubmit mode a keystroke only starts the isValid pass.
      await act(async () => {
        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'valid' },
        });
      });

      expect(checks).toHaveLength(1);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'reset' }));
      });

      await act(async () => {
        checks.splice(0, 1)[0](true);
      });

      expect(screen.getByText(/^valid:/).textContent).toEqual('valid:false');
    },
  );

  it('keep a newer trigger validation marked as validating when a stale isValid pass settles after reset', async () => {
    type Result = {
      values: { test: string };
      errors: FieldErrors<{ test: string }>;
    };
    const completions: Array<(value: Result) => void> = [];

    const App = () => {
      const {
        register,
        reset,
        trigger,
        formState: { isValid, validatingFields },
      } = useForm<{ test: string }>({
        defaultValues: { test: 'old' },
        resolver: () =>
          new Promise<Result>((resolve) => completions.push(resolve)),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`valid:${isValid}`}</p>
          <p>{`validating:${!!validatingFields.test}`}</p>
          <button type="button" onClick={() => void trigger('test')}>
            trigger
          </button>
          <button
            type="button"
            onClick={() => reset({ test: 'new' }, { keepIsValid: true })}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      completions
        .splice(0)
        .forEach((complete) =>
          complete({ values: { test: 'old' }, errors: {} }),
        );
    });

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'changed' },
      });
    });

    expect(completions).toHaveLength(1);
    const completeStale = completions.splice(0, 1)[0];

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    });

    await act(async () => {
      completeStale({ values: { test: 'changed' }, errors: {} });
    });

    expect(screen.getByText(/^validating:/).textContent).toEqual(
      'validating:true',
    );

    await act(async () => {
      completions.splice(0, 1)[0]({ values: { test: 'new' }, errors: {} });
    });

    expect(screen.getByText(/^validating:/).textContent).toEqual(
      'validating:false',
    );
  });

  // #13744 and #13745 guarded the resolver and per-field validation branches,
  // but the form level `validate` option runs its own await inside
  // validateForm() and still writes errors.form after reset() has cleaned up.
  it('not resurrect a form level validate error that settles after reset', async () => {
    let resolveValidate: ((result: string | boolean) => void) | undefined;

    const App = () => {
      const {
        register,
        reset,
        formState: { errors },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
        validate: () =>
          new Promise<string | boolean>((resolve) => {
            resolveValidate = resolve;
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.form ? errors.form.message : 'none'}`}</p>
          <button
            type="button"
            onClick={() => reset(undefined, { keepValues: true })}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'invalid' },
      });
    });

    // Sanity check: the keystroke really did start a form level validate call
    // that is still pending.
    expect(resolveValidate).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');

    await act(async () => {
      resolveValidate!('stale error');
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
  });

  it('not resurrect a form level validate error from trigger() that settles after reset', async () => {
    const resolvers: Array<(result: string | boolean) => void> = [];

    const App = () => {
      const {
        register,
        reset,
        trigger,
        formState: { errors, isValid },
      } = useForm<{ test: string }>({
        defaultValues: { test: '' },
        validate: () =>
          new Promise<string | boolean>((resolve) => {
            resolvers.push(resolve);
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.form ? errors.form.message : 'none'}`}</p>
          <p>{`valid:${isValid}`}</p>
          <button type="button" onClick={() => trigger()}>
            trigger
          </button>
          <button
            type="button"
            onClick={() => reset(undefined, { keepValues: true })}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    // Drain the isValid pass the mount kicks off so the only pending validate
    // left is the one trigger() starts below.
    await act(async () => {
      resolvers.splice(0).forEach((resolve) => resolve(true));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    });

    expect(resolvers).toHaveLength(1);
    expect(screen.getByText(/^valid:/).textContent).toEqual('valid:true');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    await act(async () => {
      resolvers.splice(0, 1)[0]('stale error');
    });

    expect(screen.getByText(/^error:/).textContent).toEqual('error:none');
    expect(screen.getByText(/^valid:/).textContent).toEqual('valid:true');
  });

  // A stale form level validate that passes must not wipe an error the form
  // picked up after reset() either.
  it('not clear a current form level error when a stale validate settles after reset', async () => {
    const resolvers: Array<(result: string | boolean) => void> = [];

    const App = () => {
      const {
        register,
        reset,
        setError,
        trigger,
        formState: { errors },
      } = useForm<{ test: string }>({
        defaultValues: { test: '' },
        validate: () =>
          new Promise<string | boolean>((resolve) => {
            resolvers.push(resolve);
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.form ? errors.form.message : 'none'}`}</p>
          <button type="button" onClick={() => trigger()}>
            trigger
          </button>
          <button
            type="button"
            onClick={() => {
              reset(undefined, { keepValues: true });
              setError('form', { message: 'current error' });
            }}
          >
            reset
          </button>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    });

    expect(resolvers).toHaveLength(1);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    });

    expect(screen.getByText(/^error:/).textContent).toEqual(
      'error:current error',
    );

    await act(async () => {
      resolvers.splice(0, 1)[0](true);
    });

    expect(screen.getByText(/^error:/).textContent).toEqual(
      'error:current error',
    );
  });

  // Control: with no intervening reset(), a slow form level validate result is
  // still applied as usual.
  it('apply a delayed form level validate error when reset() is not called', async () => {
    let resolveValidate: ((result: string | boolean) => void) | undefined;

    const App = () => {
      const {
        register,
        formState: { errors },
      } = useForm<{ test: string }>({
        mode: 'onChange',
        defaultValues: { test: '' },
        validate: () =>
          new Promise<string | boolean>((resolve) => {
            resolveValidate = resolve;
          }),
      });

      return (
        <div>
          <input {...register('test')} />
          <p>{`error:${errors.form ? errors.form.message : 'none'}`}</p>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'invalid' },
      });
    });

    await act(async () => {
      resolveValidate!('stale error');
    });

    expect(screen.getByText(/^error:/).textContent).toEqual(
      'error:stale error',
    );
  });

  it.each(['a resolver', 'a required rule', 'a form level validate'])(
    'update isValid after reset() in a mount effect when the field is memoised, with %s',
    async (validation) => {
      const record = { title: 'Loaded record' };
      const rules = { required: validation === 'a required rule' };

      const TitleField = React.memo(function TitleField({
        control,
      }: {
        control: Control<{ title: string }>;
      }) {
        const { field } = useController({ control, name: 'title', rules });
        return <input {...field} />;
      });

      const App = () => {
        const {
          control,
          reset,
          formState: { isValid },
        } = useForm<{ title: string }>({
          defaultValues: record,
          resolver:
            validation === 'a resolver'
              ? async (values) => ({ values, errors: {} })
              : undefined,
          validate:
            validation === 'a form level validate'
              ? async () => true
              : undefined,
        });

        React.useEffect(() => {
          reset(record);
        }, [reset]);

        return (
          <div>
            <TitleField control={control} />
            <p>{`valid:${isValid}`}</p>
          </div>
        );
      };

      render(<App />);

      expect(await screen.findByText('valid:true')).toBeVisible();
    },
  );

  it('keep isValid false after reset() in a mount effect sets an invalid value the memoised fields do not show', async () => {
    const settles: Array<() => void> = [];

    const TitleField = React.memo(function TitleField({
      control,
    }: {
      control: Control<{ title: string; id: string }>;
    }) {
      const { field } = useController({ control, name: 'title' });
      return <input {...field} />;
    });

    const App = () => {
      const {
        control,
        reset,
        formState: { isValid },
      } = useForm<{ title: string; id: string }>({
        defaultValues: { title: 'Loaded record', id: '1' },
        resolver: (values) => {
          const result = values.id
            ? { values, errors: {} }
            : {
                values: {},
                errors: { id: { type: 'required', message: 'required' } },
              };
          return new Promise((resolve) => {
            settles.push(() => resolve(result));
          });
        },
      });

      React.useEffect(() => {
        reset({ title: 'Loaded record', id: '' });
      }, [reset]);

      return (
        <div>
          <TitleField control={control} />
          <p>{`valid:${isValid}`}</p>
        </div>
      );
    };

    render(<App />);

    await act(async () => {
      settles.splice(0).forEach((settle) => settle());
    });
    // The pass run again for the reset values settles here.
    await act(async () => {
      settles.splice(0).forEach((settle) => settle());
    });

    expect(screen.getByText('valid:false')).toBeVisible();
  });

  describe('with keepFieldsRef and an input that does not re-render', () => {
    // A cached element, as useMemo or the React Compiler leaves it, never re-runs
    // register()'s ref callback, so it never re-adds its name to the mounted fields.
    const App = () => {
      const { register, reset, handleSubmit } = useForm<{ name: string }>({
        defaultValues: { name: 'Saved' },
        resetOptions: { keepFieldsRef: true },
      });
      const input = React.useMemo(
        () => (
          <input aria-label="name" {...register('name', { required: true })} />
        ),
        [register],
      );

      return (
        <form onSubmit={handleSubmit(noop)}>
          {input}
          <button type="button" onClick={() => reset()}>
            cancel
          </button>
          <button>save</button>
        </form>
      );
    };

    it('restore the input on every reset(), not only the first', () => {
      render(<App />);
      const input = screen.getByRole('textbox', { name: 'name' });
      const cancel = screen.getByRole('button', { name: 'cancel' });

      fireEvent.change(input, { target: { value: 'Edited' } });
      fireEvent.click(cancel);
      expect(input).toHaveValue('Saved');

      fireEvent.change(input, { target: { value: 'Edited again' } });
      fireEvent.click(cancel);
      expect(input).toHaveValue('Saved');
    });

    it('focus the invalid input on a failed submit after reset()', async () => {
      render(<App />);
      const input = screen.getByRole('textbox', { name: 'name' });

      fireEvent.change(input, { target: { value: 'Edited' } });
      fireEvent.click(screen.getByRole('button', { name: 'cancel' }));
      fireEvent.change(input, { target: { value: '' } });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'save' }));
      });

      expect(input).toHaveFocus();
    });
  });

  describe('isValid after a reset that keeps the fields', () => {
    const resolver = async (values: { name: string }) =>
      values.name
        ? { values, errors: {} }
        : { values: {}, errors: { name: { type: 'required' } } };

    const setup = async (
      name: string,
      options: UseFormProps<{ name: string }> = {},
    ) => {
      const App = () => {
        const {
          register,
          reset,
          formState: { isValid },
        } = useForm({ defaultValues: { name }, ...options });

        methods = { reset };

        return (
          <form>
            <input {...register('name', { required: !options.resolver })} />
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </form>
        );
      };

      let methods: Pick<UseFormReturn<{ name: string }>, 'reset'>;

      render(<App />);
      await screen.findByText(name ? 'valid' : 'invalid');

      return (...args: Parameters<typeof methods.reset>) =>
        act(async () => methods.reset(...args));
    };

    describe.each([
      ['rules', {}],
      ['a resolver', { resolver }],
      ['shouldUnregister', { shouldUnregister: true }],
    ])('with %s', (_, options) => {
      it.each([{ keepFieldsRef: true }, { keepDirtyValues: true }])(
        'follow the new values with %j',
        async (resetOptions) => {
          const reset = await setup('', options);

          await reset({ name: 'a' }, resetOptions);
          expect(screen.getByText('valid')).toBeVisible();

          await reset({ name: '' }, resetOptions);
          expect(screen.getByText('invalid')).toBeVisible();
        },
      );
    });

    it('follow the new values when the option comes from resetOptions', async () => {
      const reset = await setup('', { resetOptions: { keepFieldsRef: true } });

      await reset({ name: 'a' });

      expect(screen.getByText('valid')).toBeVisible();
    });

    it('stay the same with keepIsValid', async () => {
      const reset = await setup('a');

      await reset({ name: '' }, { keepFieldsRef: true, keepIsValid: true });

      expect(screen.getByText('valid')).toBeVisible();
    });
  });

  it('clear the native validation message of every input', async () => {
    const onValid = jest.fn();

    const App = () => {
      const { register, handleSubmit, reset } = useForm({
        shouldUseNativeValidation: true,
      });

      return (
        <form onSubmit={handleSubmit(onValid)}>
          <input
            type="radio"
            value="a"
            {...register('test', { required: 'required' })}
          />
          <input
            type="radio"
            value="b"
            {...register('test', { required: 'required' })}
          />
          <button>submit</button>
          <button type="button" onClick={() => reset()}>
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    const radios = screen.getAllByRole<HTMLInputElement>('radio');

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(radios[1].validationMessage).toBe('required'));

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    radios.forEach((radio) => expect(radio.validationMessage).toBe(''));

    fireEvent.click(radios[0]);
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(onValid).toHaveBeenCalledTimes(1));
  });

  it('clear the native validation message when reset follows a field array remove', async () => {
    const App = () => {
      const { register, control, handleSubmit, reset } = useForm({
        shouldUseNativeValidation: true,
        defaultValues: {
          test: [{ value: 'a' }, { value: '' }],
        },
      });
      const { fields, remove } = useFieldArray({ control, name: 'test' });

      return (
        <form onSubmit={handleSubmit(() => {})}>
          {fields.map((field, index) => (
            <div key={field.id}>
              <input
                type="radio"
                value="a"
                {...register(`test.${index}.value`, { required: 'required' })}
              />
              <input
                type="radio"
                value="b"
                {...register(`test.${index}.value`, { required: 'required' })}
              />
            </div>
          ))}
          <button>submit</button>
          <button
            type="button"
            onClick={() => {
              remove(0);
              reset(undefined, { keepValues: true });
            }}
          >
            reset
          </button>
        </form>
      );
    };

    render(<App />);

    const getRadios = () => screen.getAllByRole<HTMLInputElement>('radio');

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(getRadios()[3].validationMessage).toBe('required'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));

    expect(getRadios().map((radio) => radio.validationMessage)).toEqual([
      '',
      '',
    ]);
  });

  it.each([
    { label: 'without defaultValues', options: {} },
    {
      label: 'with shouldUnregister',
      options: { shouldUnregister: true, defaultValues: { test: 'default' } },
    },
  ])(
    'keep current values readable after reset with keepValues when isValid is subscribed ($label)',
    ({ options }) => {
      let methods: UseFormReturn<{ test: string }>;
      let watched: unknown;

      function App() {
        methods = useForm<{ test: string }>(options);
        methods.formState.isValid;
        methods.formState.isDirty;
        watched = methods.watch('test');

        return <input {...methods.register('test')} />;
      }

      render(<App />);

      fireEvent.input(screen.getByRole('textbox'), {
        target: { value: 'edited' },
      });

      let valuesAfterReset: unknown;

      act(() => {
        methods!.reset(undefined, { keepValues: true });
        valuesAfterReset = methods!.getValues();
      });

      expect(valuesAfterReset).toEqual({ test: 'edited' });
      expect(watched).toBe('edited');
      expect(screen.getByRole('textbox')).toHaveValue('edited');
      expect(methods!.formState.isDirty).toBe(true);
    },
  );

  it('apply reset values with keepDefaultValues when shouldUnregister is true', () => {
    let methods: UseFormReturn<{ firstName: string }>;

    function App() {
      methods = useForm({
        shouldUnregister: true,
        defaultValues: { firstName: 'default' },
      });
      methods.formState.isDirty;

      return <input {...methods.register('firstName')} />;
    }

    render(<App />);

    act(() => {
      methods!.reset({ firstName: 'reset' }, { keepDefaultValues: true });
    });

    expect(screen.getByRole('textbox')).toHaveValue('reset');
    expect(methods!.getValues()).toEqual({ firstName: 'reset' });
    expect(methods!.formState.defaultValues).toEqual({ firstName: 'default' });
    expect(methods!.formState.isDirty).toBe(true);
  });

  it('keep the form values after reset with keepDirtyValues when shouldUnregister is true', async () => {
    const onValid = jest.fn();
    let methods: UseFormReturn<{ name: string; email: string }>;

    function App() {
      methods = useForm({
        shouldUnregister: true,
        defaultValues: { name: 'Ada', email: 'ada@example.com' },
      });
      methods.formState.dirtyFields;

      return (
        <form onSubmit={methods.handleSubmit(onValid)}>
          <input {...methods.register('name')} placeholder="name" />
          <input {...methods.register('email')} placeholder="email" />
          <button>submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('name'), {
      target: { value: 'Ada Lovelace' },
    });

    act(() => {
      methods!.reset(
        { name: 'Ada (server)', email: 'ada@server.example' },
        { keepDirtyValues: true },
      );
    });

    expect(screen.getByPlaceholderText('name')).toHaveValue('Ada Lovelace');
    expect(screen.getByPlaceholderText('email')).toHaveValue(
      'ada@server.example',
    );
    expect(methods!.getValues()).toEqual({
      name: 'Ada Lovelace',
      email: 'ada@server.example',
    });

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(onValid).toHaveBeenCalledWith(
        { name: 'Ada Lovelace', email: 'ada@server.example' },
        expect.anything(),
      ),
    );
  });

  describe('reset with keepDirtyValues after removing a field array row', () => {
    const a = { name: 'a' };
    const b = { name: 'b', note: 'only on b' };
    const c = { name: 'c' };
    const d = { name: 'd' };
    const e = { name: 'e' };
    const items = [a, b, c];
    type Values = { title: string; items: { name: string; note?: string }[] };

    it.each([
      { remove: 1, incoming: items, expected: [a, c] },
      { remove: undefined, incoming: items, expected: [] },
      { remove: undefined, incoming: [d], expected: [] },
      {
        remove: undefined,
        incoming: [...items, d],
        expected: [d],
        rules: { maxLength: 5 },
      },
      { remove: 2, incoming: [a, b, c, d], expected: [a, b, d] },
      { remove: 2, incoming: [a, b, d], expected: [a, b, d] },
      { remove: 1, incoming: [a, c, d], expected: [a, c, d] },
    ])(
      'preserves the correct rows for %j',
      ({ remove, incoming, expected, rules }) => {
        const { result } = renderHook(() => {
          const form = useForm<Values>({
            defaultValues: { title: 'old', items },
          });
          const array = useFieldArray({
            control: form.control,
            name: 'items',
            rules,
          });
          return { form, array, dirtyFields: form.formState.dirtyFields };
        });

        act(() => result.current.array.remove(remove));
        act(() =>
          result.current.form.reset(
            { title: 'new', items: incoming },
            { keepDirtyValues: true },
          ),
        );

        expect(result.current.form.getValues()).toStrictEqual({
          title: 'new',
          items: expected,
        });
        expect(result.current.array.fields.map(({ name }) => name)).toEqual(
          expected.map(({ name }) => name),
        );
      },
    );

    it('keeps a removed row out of submitted values when retaining the original defaults', async () => {
      const { result } = renderHook(() => {
        const form = useForm({ defaultValues: { items } });
        const array = useFieldArray({ control: form.control, name: 'items' });
        return { form, array, dirtyFields: form.formState.dirtyFields };
      });

      act(() => result.current.array.remove(1));
      act(() =>
        result.current.form.reset(
          { items },
          { keepDirtyValues: true, keepDefaultValues: true },
        ),
      );

      const onSubmit = jest.fn();
      await act(async () => result.current.form.handleSubmit(onSubmit)());
      expect(onSubmit.mock.calls[0][0].items).toStrictEqual([a, c]);
      expect(result.current.form.formState.defaultValues?.items).toEqual(items);
    });

    it('registers the appended row at its shifted index', () => {
      const rows = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];
      let form: UseFormReturn<{ items: typeof rows }>;

      function App() {
        form = useForm({
          defaultValues: { items: rows },
          shouldUnregister: true,
        });
        const { fields, remove } = useFieldArray({
          control: form.control,
          name: 'items',
        });
        form.formState.dirtyFields;

        return (
          <>
            {fields.map((field, index) => (
              <input key={field.id} {...form.register(`items.${index}.name`)} />
            ))}
            <button onClick={() => remove(2)}>remove</button>
          </>
        );
      }

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      act(() => form.reset({ items: [...rows, d] }, { keepDirtyValues: true }));

      expect(screen.getAllByRole('textbox')[2]).toHaveValue('d');
      expect(form!.getValues('items')).toEqual([rows[0], rows[1], d]);
    });

    it('keeps an appended row once across repeated refetches', () => {
      const { result } = renderHook(() => {
        const form = useForm({ defaultValues: { items } });
        const array = useFieldArray({ control: form.control, name: 'items' });
        return { form, array, dirtyFields: form.formState.dirtyFields };
      });

      act(() => result.current.array.remove(1));
      for (const rows of [
        [a, b, c, d],
        [a, b, c, d],
        [a, b, c, d, e],
      ]) {
        act(() =>
          result.current.form.reset({ items: rows }, { keepDirtyValues: true }),
        );
      }

      expect(result.current.form.getValues('items')).toStrictEqual([
        a,
        c,
        d,
        e,
      ]);
    });
  });

  describe('reset with keepDirtyValues after adding a field array row', () => {
    type Row = { rowId?: number; name: string; tags: string[] };
    type Values = { title: string; items: Row[] };
    const a: Row = { rowId: 1, name: 'a', tags: ['x'] };
    const b: Row = { rowId: 2, name: 'b', tags: ['y'] };
    const added: Row = { name: 'added', tags: [] };
    const saved: Row = { ...added, rowId: 3 };

    const setup = () =>
      renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { title: 'old', items: [a, b] },
        });
        const array = useFieldArray({ control: form.control, name: 'items' });
        array.fields.forEach((_, index) =>
          form.register(`items.${index}.name`),
        );
        return { form, array, dirtyFields: form.formState.dirtyFields };
      }).result;

    it.each<
      [string, (array: UseFieldArrayReturn<Values, 'items'>) => void, Row[]]
    >([
      ['append', ({ append }) => append(added), [a, b, added]],
      ['prepend', ({ prepend }) => prepend(added), [added, a, b]],
      ['insert', ({ insert }) => insert(1, added), [a, added, b]],
      ['update', ({ update }) => update(0, added), [added, b]],
    ])(
      'keeps the rows as they are after %s when the incoming rows did not change',
      (_, change, expected) => {
        const result = setup();

        act(() => change(result.current.array));
        act(() =>
          result.current.form.reset(
            { title: 'new', items: [a, b] },
            { keepDirtyValues: true },
          ),
        );

        expect(result.current.form.getValues()).toStrictEqual({
          title: 'new',
          items: expected,
        });
      },
    );

    it('does not duplicate an added row that the incoming rows already have', () => {
      const result = setup();

      act(() => result.current.array.append(added));
      act(() =>
        result.current.form.reset(
          { title: 'new', items: [a, b, saved] },
          { keepDirtyValues: true },
        ),
      );

      expect(result.current.form.getValues('items')).toStrictEqual([
        a,
        b,
        saved,
      ]);
    });
  });

  describe('when a row is missing from the new values and shouldUnregister is true', () => {
    type FormValues = { items: { name: string }[] };

    const rules = { maxLength: 5 };

    it.each([
      ['the values prop', undefined, undefined],
      ['the values prop and field array rules', undefined, rules],
      ['reset with keepFieldsRef', { keepFieldsRef: true }, undefined],
      [
        'reset with keepFieldsRef and field array rules',
        { keepFieldsRef: true },
        rules,
      ],
      ['reset with keepDirtyValues', { keepDirtyValues: true }, undefined],
      [
        'reset with keepDirtyValues and field array rules',
        { keepDirtyValues: true },
        rules,
      ],
    ])('not bring the row back with %s', async (_, resetOptions, rules) => {
      const onValid = jest.fn();
      const current = { items: [{ name: 'a' }, { name: 'b' }] };
      const next = { items: [{ name: 'a' }] };
      let methods: UseFormReturn<FormValues>;

      function App({ values }: { values: FormValues }) {
        methods = useForm<FormValues>({
          shouldUnregister: true,
          ...(resetOptions ? { defaultValues: current } : { values }),
        });
        const { control, register, handleSubmit } = methods;
        const { fields } = useFieldArray({ control, name: 'items', rules });

        return (
          <form onSubmit={handleSubmit(onValid)}>
            {fields.map((field, index) => (
              <input key={field.id} {...register(`items.${index}.name`)} />
            ))}
            <button>submit</button>
          </form>
        );
      }

      const { rerender } = render(<App values={current} />);

      expect(screen.getAllByRole('textbox')).toHaveLength(2);

      if (resetOptions) {
        act(() => methods!.reset(next, resetOptions));
      } else {
        rerender(<App values={next} />);
      }

      expect(screen.getAllByRole('textbox')).toHaveLength(1);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(onValid).toHaveBeenCalled());
      expect(onValid.mock.calls[0][0]).toStrictEqual(next);
    });

    it.each([
      ['no rules', undefined],
      ['rules', rules],
    ])(
      'not bring the rows back when the array is missing with %s',
      (_, rules) => {
        type FormValues = { title: string; items?: { name: string }[] };

        const next = { title: 'next' };
        let methods: UseFormReturn<FormValues>;
        let valuesAfterReset;

        function App() {
          methods = useForm<FormValues>({
            shouldUnregister: true,
            defaultValues: {
              title: 'title',
              items: [{ name: 'a' }, { name: 'b' }],
            },
          });
          const { control, register, formState } = methods;
          const { fields } = useFieldArray({ control, name: 'items', rules });

          return (
            <>
              <input {...register('title')} />
              {fields.map((field, index) => (
                <input key={field.id} {...register(`items.${index}.name`)} />
              ))}
              <p>{formState.isDirty ? 'dirty' : 'pristine'}</p>
            </>
          );
        }

        render(<App />);

        act(() => {
          methods!.reset(next, { keepFieldsRef: true });
          valuesAfterReset = methods!.getValues();
        });

        expect(valuesAfterReset).toStrictEqual(next);
        expect(methods!.getValues()).toStrictEqual(next);
        expect(screen.getAllByRole('textbox')).toHaveLength(1);
        screen.getByText('pristine');
      },
    );

    describe.each([
      ['the values prop', undefined],
      ['reset with keepFieldsRef', { keepFieldsRef: true }],
      ['reset with keepDirtyValues', { keepDirtyValues: true }],
    ])('and the field array is nested, with %s', (_, resetOptions) => {
      type FormValues = {
        items: { name: string; tags?: { value: string }[] }[];
      };

      const createValues = (tags?: string[]): FormValues => ({
        items: [
          {
            name: 'a',
            ...(tags && { tags: tags.map((value) => ({ value })) }),
          },
        ],
      });

      const setup = (tags: string[]) => {
        let methods: UseFormReturn<FormValues>;

        function Tags({ index }: { index: number }) {
          const { control, register } = methods;
          const { fields } = useFieldArray({
            control,
            name: `items.${index}.tags`,
          });

          return (
            <>
              {fields.map((field, i) => (
                <input
                  key={field.id}
                  {...register(`items.${index}.tags.${i}.value`)}
                />
              ))}
            </>
          );
        }

        function App({ values }: { values: FormValues }) {
          methods = useForm<FormValues>({
            shouldUnregister: true,
            ...(resetOptions
              ? { defaultValues: createValues(tags) }
              : { values }),
          });
          const { control, register } = methods;
          const { fields } = useFieldArray({ control, name: 'items' });

          return (
            <>
              {fields.map((field, index) => (
                <div key={field.id}>
                  <input {...register(`items.${index}.name`)} />
                  <Tags index={index} />
                </div>
              ))}
            </>
          );
        }

        const { rerender } = render(<App values={createValues(tags)} />);

        return (nextTags?: string[]) => {
          const next = createValues(nextTags);

          if (resetOptions) {
            act(() => methods.reset(next, resetOptions));
          } else {
            rerender(<App values={next} />);
          }

          expect(
            screen
              .getAllByRole<HTMLInputElement>('textbox')
              .map(({ value }) => value),
          ).toEqual(['a', ...(nextTags || [])]);
          expect(methods.getValues()).toEqual(createValues(nextTags || []));
        };
      };

      it('not bring the rows back when the array is missing', () => {
        const update = setup(['1', '2']);

        update();
      });

      it('show a row that is new in the values', () => {
        const update = setup(['1']);

        update(['1', '2']);
      });

      it('show a row that is removed and then added again', () => {
        const update = setup(['1', '2']);

        update(['1']);
        update(['1', '2']);
      });
    });

    it('keep an edited row with keepDirtyValues', () => {
      let methods: UseFormReturn<FormValues>;

      function App() {
        methods = useForm<FormValues>({
          shouldUnregister: true,
          defaultValues: { items: [{ name: 'a' }, { name: 'b' }] },
        });
        const { control, register } = methods;
        const { fields } = useFieldArray({ control, name: 'items' });
        methods.formState.dirtyFields;

        return (
          <>
            {fields.map((field, index) => (
              <input key={field.id} {...register(`items.${index}.name`)} />
            ))}
          </>
        );
      }

      render(<App />);

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: { value: 'edited' },
      });

      act(() =>
        methods!.reset({ items: [{ name: 'a' }] }, { keepDirtyValues: true }),
      );

      expect(methods!.getValues()).toEqual({
        items: [{ name: 'a' }, { name: 'edited' }],
      });
    });

    it('keep the inputs registered without useFieldArray', async () => {
      const onValid = jest.fn();

      function App({ values }: { values: { phones: string[] } }) {
        const { register, handleSubmit } = useForm({
          shouldUnregister: true,
          values,
        });

        return (
          <form onSubmit={handleSubmit(onValid)}>
            <input {...register('phones.0')} />
            <input {...register('phones.1')} />
            <button>submit</button>
          </form>
        );
      }

      const { rerender } = render(<App values={{ phones: ['1', '2'] }} />);
      rerender(<App values={{ phones: [] }} />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(onValid).toHaveBeenCalled());
      expect(onValid.mock.calls[0][0].phones).toHaveLength(2);
    });
  });

  describe('trigger right after reset with async resolver', () => {
    const createGate = () => {
      const resolvers: Array<() => void> = [];

      return {
        wait: () => new Promise<void>((resolve) => resolvers.push(resolve)),
        release: (index = resolvers.length - 1) => resolvers[index](),
      };
    };

    it.each(['onChange', 'onSubmit'] as const)(
      'show resolver errors when trigger() runs right after reset() in %s mode (#14130)',
      async (mode) => {
        const gate = createGate();
        let pending!: Promise<boolean>;

        const App = () => {
          const {
            register,
            reset,
            trigger,
            formState: { errors },
          } = useForm<{ subject: string }>({
            mode,
            defaultValues: { subject: 'ok' },
            resolver: async (values) => {
              await gate.wait();

              if (values.subject.includes('{{bad}}')) {
                return {
                  values: {},
                  errors: {
                    subject: {
                      type: 'validate',
                      message: 'invalid variable',
                    },
                  },
                };
              }

              return { values, errors: {} };
            },
          });

          return (
            <form>
              <input {...register('subject')} />
              <p>{errors.subject?.message ?? 'no-error'}</p>
              <button
                type="button"
                onClick={() => {
                  reset({ subject: 'has {{bad}}' });
                  pending = trigger();
                }}
              >
                reset and trigger
              </button>
            </form>
          );
        };

        render(<App />);

        fireEvent.click(
          screen.getByRole('button', { name: 'reset and trigger' }),
        );

        await act(async () => {
          gate.release();
          expect(await pending).toBe(false);
        });

        expect(screen.getByText('invalid variable')).toBeInTheDocument();
      },
    );

    it('show resolver error and clear validating state when trigger(name) runs right after reset()', async () => {
      const gate = createGate();
      let pending!: Promise<boolean>;

      const App = () => {
        const {
          register,
          reset,
          trigger,
          formState: { errors, isValidating, validatingFields },
        } = useForm<{ subject: string }>({
          defaultValues: { subject: 'ok' },
          resolver: async (values) => {
            await gate.wait();

            if (values.subject.includes('{{bad}}')) {
              return {
                values: {},
                errors: {
                  subject: {
                    type: 'validate',
                    message: 'invalid variable',
                  },
                },
              };
            }

            return { values, errors: {} };
          },
        });

        return (
          <form>
            <input {...register('subject')} />
            <p data-testid="error">{errors.subject?.message ?? 'no-error'}</p>
            <p data-testid="validating">{String(isValidating)}</p>
            <p data-testid="validatingFields">
              {JSON.stringify(validatingFields)}
            </p>
            <button
              type="button"
              onClick={() => {
                reset({ subject: 'has {{bad}}' });
                pending = trigger('subject');
              }}
            >
              reset and trigger
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(
        screen.getByRole('button', { name: 'reset and trigger' }),
      );

      expect(screen.getByTestId('validating')).toHaveTextContent('true');
      expect(screen.getByTestId('validatingFields')).toHaveTextContent(
        JSON.stringify({ subject: true }),
      );

      await act(async () => {
        gate.release();
        expect(await pending).toBe(false);
      });

      expect(screen.getByTestId('error')).toHaveTextContent('invalid variable');
      expect(screen.getByTestId('validating')).toHaveTextContent('false');
      expect(screen.getByTestId('validatingFields')).toHaveTextContent('{}');
    });

    it('show resolver error for nested field when trigger() runs right after reset()', async () => {
      const gate = createGate();
      let pending!: Promise<boolean>;

      const App = () => {
        const {
          register,
          reset,
          trigger,
          formState: { errors },
        } = useForm<{ user: { subject: string } }>({
          defaultValues: { user: { subject: 'ok' } },
          resolver: async (values) => {
            await gate.wait();

            if (values.user.subject.includes('{{bad}}')) {
              return {
                values: {},
                errors: {
                  user: {
                    subject: {
                      type: 'validate',
                      message: 'invalid variable',
                    },
                  },
                },
              };
            }

            return { values, errors: {} };
          },
        });

        return (
          <form>
            <input {...register('user.subject')} />
            <p>{errors.user?.subject?.message ?? 'no-error'}</p>
            <button
              type="button"
              onClick={() => {
                reset({ user: { subject: 'has {{bad}}' } });
                pending = trigger();
              }}
            >
              reset and trigger
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(
        screen.getByRole('button', { name: 'reset and trigger' }),
      );

      await act(async () => {
        gate.release();
        expect(await pending).toBe(false);
      });

      expect(screen.getByText('invalid variable')).toBeInTheDocument();
    });

    it('show resolver error for Controller when trigger() runs right after reset()', async () => {
      const gate = createGate();
      let pending!: Promise<boolean>;

      const App = () => {
        const { control, reset, trigger } = useForm<{ subject: string }>({
          defaultValues: { subject: 'ok' },
          resolver: async (values) => {
            await gate.wait();

            if (values.subject.includes('{{bad}}')) {
              return {
                values: {},
                errors: {
                  subject: {
                    type: 'validate',
                    message: 'invalid variable',
                  },
                },
              };
            }

            return { values, errors: {} };
          },
        });

        return (
          <form>
            <Controller
              control={control}
              name="subject"
              render={({ field, fieldState }) => (
                <div>
                  <input {...field} />
                  <p>{fieldState.error?.message ?? 'no-error'}</p>
                </div>
              )}
            />
            <button
              type="button"
              onClick={() => {
                reset({ subject: 'has {{bad}}' });
                pending = trigger();
              }}
            >
              reset and trigger
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(
        screen.getByRole('button', { name: 'reset and trigger' }),
      );

      await act(async () => {
        gate.release();
        expect(await pending).toBe(false);
      });

      expect(screen.getByText('invalid variable')).toBeInTheDocument();
    });

    it('show resolver error for useFieldArray item when trigger() runs right after reset()', async () => {
      const gate = createGate();
      let pending!: Promise<boolean>;

      const App = () => {
        const {
          control,
          register,
          reset,
          trigger,
          formState: { errors },
        } = useForm<{ items: { subject: string }[] }>({
          defaultValues: { items: [{ subject: 'ok' }] },
          resolver: async (values) => {
            await gate.wait();

            if (values.items[0]?.subject.includes('{{bad}}')) {
              return {
                values: {},
                errors: {
                  items: [
                    {
                      subject: {
                        type: 'validate',
                        message: 'invalid variable',
                      },
                    },
                  ],
                },
              };
            }

            return { values, errors: {} };
          },
        });
        const { fields } = useFieldArray({ control, name: 'items' });

        return (
          <form>
            {fields.map((field, index) => (
              <div key={field.id}>
                <input {...register(`items.${index}.subject`)} />
                <p>{errors.items?.[index]?.subject?.message ?? 'no-error'}</p>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                reset({ items: [{ subject: 'has {{bad}}' }] });
                pending = trigger();
              }}
            >
              reset and trigger
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(
        screen.getByRole('button', { name: 'reset and trigger' }),
      );

      await act(async () => {
        gate.release();
        expect(await pending).toBe(false);
      });

      expect(screen.getByText('invalid variable')).toBeInTheDocument();
    });

    it('discard stale field error when resetField() runs after reset() and form-wide trigger() while pending', async () => {
      const gate = createGate();
      let methods!: UseFormReturn<{ subject: string; other: string }>;

      const App = () => {
        methods = useForm<{ subject: string; other: string }>({
          defaultValues: { subject: 'ok', other: 'ok' },
          resolver: async () => {
            await gate.wait();

            return {
              values: {},
              errors: {
                subject: { type: 'validate', message: 'invalid variable' },
                other: { type: 'validate', message: 'other error' },
              },
            };
          },
        });
        const { errors } = methods.formState;

        return (
          <form>
            <input {...methods.register('subject')} />
            <input {...methods.register('other')} />
            <p data-testid="subject-error">
              {errors.subject?.message ?? 'no-error'}
            </p>
            <p data-testid="other-error">
              {errors.other?.message ?? 'no-error'}
            </p>
          </form>
        );
      };

      render(<App />);

      let pending!: Promise<boolean>;

      act(() => {
        methods.reset({ subject: 'has {{bad}}', other: 'bad' });
        pending = methods.trigger();
      });

      act(() => {
        methods.resetField('subject');
      });

      await act(async () => {
        gate.release();
        expect(await pending).toBe(false);
      });

      expect(methods.formState.errors.subject).toBeUndefined();
      expect(methods.formState.errors.other?.message).toBe('other error');
    });

    it('discard stale field error when resetField() runs after reset() and named trigger() while pending', async () => {
      const gate = createGate();
      let methods!: UseFormReturn<{ subject: string; other: string }>;

      const App = () => {
        methods = useForm<{ subject: string; other: string }>({
          defaultValues: { subject: 'ok', other: 'ok' },
          resolver: async () => {
            await gate.wait();

            return {
              values: {},
              errors: {
                subject: { type: 'validate', message: 'invalid variable' },
              },
            };
          },
        });
        const { errors } = methods.formState;

        return (
          <form>
            <input {...methods.register('subject')} />
            <input {...methods.register('other')} />
            <p data-testid="subject-error">
              {errors.subject?.message ?? 'no-error'}
            </p>
          </form>
        );
      };

      render(<App />);

      let pending!: Promise<boolean>;

      act(() => {
        methods.reset({ subject: 'has {{bad}}', other: 'bad' });
        pending = methods.trigger('subject');
      });

      act(() => {
        methods.resetField('subject');
      });

      await act(async () => {
        gate.release();
        expect(await pending).toBe(true);
      });

      expect(methods.formState.errors.subject).toBeUndefined();
    });
  });

  describe('field array registrations', () => {
    type Row = { name: string };
    const original = [{ name: 'original' }];
    const twoRows = [{ name: 'first' }, { name: 'second' }];
    const newDefaults = { items: [{ name: 'server' }] };
    const arrayRules = { minLength: 2 };

    const renderItems = (
      items: Row[],
      rules?: typeof arrayRules,
      shouldUnregister = false,
    ) => {
      const { result } = renderHook(() => {
        const form = useForm({ defaultValues: { items }, shouldUnregister });
        const { errors, dirtyFields } = form.formState;
        return { ...form, errors, dirtyFields };
      });
      const { control } = result.current;

      // Render separately so a form state update cannot re-register the array.
      const Items = () => {
        const { fields } = useFieldArray({ control, name: 'items', rules });
        return <p>{fields.map((field) => field.name).join(', ')}</p>;
      };
      render(<Items />);
      return result;
    };

    it('update fields with setValue and setValues after reset with keepValues', () => {
      const { reset, setValue, setValues } = renderItems([]).current;
      act(() => reset(newDefaults, { keepValues: true }));

      act(() => setValue('items', [{ name: 'from setValue' }]));
      expect(screen.getByText('from setValue')).toBeVisible();

      act(() => setValues({ items: [{ name: 'from setValues' }] }));
      expect(screen.getByText('from setValues')).toBeVisible();
    });

    it('validate array rules and keep row errors after reset with keepValues', async () => {
      const result = renderItems(original, arrayRules);
      const { reset, handleSubmit, setError, trigger } = result.current;
      const onValid = jest.fn();

      act(() => reset(newDefaults, { keepValues: true }));
      await act(async () => handleSubmit(onValid)());
      expect(onValid).not.toHaveBeenCalled();
      expect(result.current.errors.items?.root?.type).toBe('minLength');

      act(() => setError('items.0.name', { type: 'manual' }));
      await act(async () => {
        expect(await trigger('items')).toBe(false);
      });
      const { items } = result.current.errors;
      expect(items?.root?.type).toBe('minLength');
      expect(items?.[0]?.name?.type).toBe('manual');
    });

    it('keep isValid false when values prop changes with keepValues', async () => {
      const { result, rerender } = renderHook(
        (values: { items: Row[] }) => {
          const { control, formState } = useForm({
            values,
            mode: 'onChange',
            resetOptions: { keepValues: true },
          });
          useFieldArray({ control, name: 'items', rules: arrayRules });
          return formState.isValid;
        },
        { initialProps: { items: original } },
      );

      await act(async () => rerender({ items: twoRows }));

      expect(result.current).toBe(false);
    });

    it('update untouched rows of an array with rules when values prop changes with keepDirtyValues', async () => {
      const App = ({ values }: { values: { items: Row[] } }) => {
        const { control, register } = useForm({
          values,
          resetOptions: { keepDirtyValues: true },
        });
        const { fields } = useFieldArray({
          control,
          name: 'items',
          rules: arrayRules,
        });

        return (
          <form>
            {fields.map((field, index) => (
              <input key={field.id} {...register(`items.${index}.name`)} />
            ))}
          </form>
        );
      };

      const { rerender } = render(<App values={{ items: twoRows }} />);

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: { value: 'edited' },
      });

      rerender(
        <App
          values={{ items: [{ name: 'server 1' }, { name: 'server 2' }] }}
        />,
      );

      await waitFor(() =>
        expect(screen.getAllByRole('textbox')[1]).toHaveValue('server 2'),
      );
      expect(screen.getAllByRole('textbox')[0]).toHaveValue('edited');
    });

    it.each([
      { cleared: [], rules: arrayRules, shouldUnregister: false },
      { cleared: null, rules: arrayRules, shouldUnregister: false },
      { cleared: [], rules: undefined, shouldUnregister: false },
      { cleared: null, rules: undefined, shouldUnregister: false },
      { cleared: null, rules: undefined, shouldUnregister: true },
    ])(
      'keep a cleared array after reset with keepDirtyValues (%j)',
      ({ cleared, rules, shouldUnregister }) => {
        const result = renderItems(twoRows, rules, shouldUnregister);

        act(() =>
          result.current.setValue('items', cleared as unknown as Row[], {
            shouldDirty: true,
          }),
        );
        act(() => result.current.reset(newDefaults, { keepDirtyValues: true }));

        expect(result.current.getValues('items')).toEqual(cleared);
        expect(screen.queryByText('server')).not.toBeInTheDocument();
      },
    );

    it('keep dirtyFields per row for an array with rules after reset with keepValues', () => {
      const result = renderItems(twoRows, arrayRules);
      const { reset, setValue } = result.current;

      act(() => {
        reset({ items: [{ name: 'a' }, { name: 'b' }] }, { keepValues: true });
      });
      act(() => setValue('items.0.name', 'a', { shouldDirty: true }));

      expect(result.current.dirtyFields.items).toEqual([
        undefined,
        { name: true },
      ]);
    });

    it.each([{ keepDirtyValues: true }, { keepFieldsRef: true }])(
      'update fields synchronously after reset with %j',
      (options) => {
        const { reset, setValue } = renderItems(original).current;

        act(() => {
          reset(newDefaults, options);
          setValue('items', [{ name: 'updated' }]);
        });

        expect(screen.getByText('updated')).toBeVisible();
      },
    );

    it('unregister the array on unmount after reset with keepValues', () => {
      const { control, reset } = createFormControl<{ items: Row[] }>();
      const { unmount } = renderHook(() =>
        useFieldArray({ control, name: 'items', shouldUnregister: true }),
      );

      act(() => reset(newDefaults, { keepValues: true }));
      expect(control._names.array.has('items')).toBe(true);

      unmount();
      expect(control._names.array.has('items')).toBe(false);
    });
  });

  it('keep the form pristine after resetting an empty field array with shouldUnregister', async () => {
    type FormValues = { name: string; items: { value: string }[] };

    const App = () => {
      const {
        register,
        reset,
        control,
        handleSubmit,
        formState: { isDirty },
      } = useForm<FormValues>({
        shouldUnregister: true,
        defaultValues: { name: 'a', items: [] },
      });
      const { fields } = useFieldArray({ control, name: 'items' });

      return (
        <form onSubmit={handleSubmit((data) => reset(data))}>
          <input {...register('name')} />
          {fields.map((field, index) => (
            <input key={field.id} {...register(`items.${index}.value`)} />
          ))}
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <button>save</button>
        </form>
      );
    };

    render(<App />);

    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: 'b' } });
    screen.getByText('dirty');

    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await screen.findByText('pristine');

    fireEvent.change(input, { target: { value: 'c' } });
    screen.getByText('dirty');

    fireEvent.change(input, { target: { value: 'b' } });
    screen.getByText('pristine');
  });

  it.each([
    ['the values prop', undefined],
    ['reset with keepFieldsRef', { keepFieldsRef: true }],
    ['reset with keepDirtyValues', { keepDirtyValues: true }],
  ])(
    'keep a field array that becomes empty with %s and shouldUnregister',
    async (_, resetOptions) => {
      type FormValues = { name: string; items: { value: string }[] };

      const onValid = jest.fn();
      const current: FormValues = { name: 'a', items: [{ value: '1' }] };
      const next: FormValues = { name: 'a', items: [] };
      let methods: UseFormReturn<FormValues>;

      function App({ values }: { values: FormValues }) {
        methods = useForm<FormValues>({
          shouldUnregister: true,
          ...(resetOptions ? { defaultValues: current } : { values }),
        });
        const { control, register, handleSubmit, formState } = methods;
        const { fields } = useFieldArray({ control, name: 'items' });

        return (
          <form onSubmit={handleSubmit((data) => onValid(data))}>
            <input {...register('name')} />
            {fields.map((field, index) => (
              <input key={field.id} {...register(`items.${index}.value`)} />
            ))}
            <p>{formState.isDirty ? 'dirty' : 'pristine'}</p>
            <button>submit</button>
          </form>
        );
      }

      const { rerender } = render(<App values={current} />);

      if (resetOptions) {
        act(() => methods!.reset(next, resetOptions));
      } else {
        rerender(<App values={next} />);
      }

      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: 'b' } });
      screen.getByText('dirty');

      fireEvent.change(input, { target: { value: 'a' } });
      screen.getByText('pristine');

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(onValid).toHaveBeenCalledWith(next));
    },
  );

  it.each([
    ['more', ['a'], ['b', 'c']],
    ['fewer', ['a', 'b', 'c'], ['d']],
  ])(
    'render the nested field array from the new values when it has %s rows with keepDefaultValues and shouldUnregister',
    async (_, current, next) => {
      type FormValues = { items: { tags: { value: string }[] }[] };

      const createValues = (tags: string[]): FormValues => ({
        items: [{ tags: tags.map((value) => ({ value })) }],
      });
      const onValid = jest.fn();
      let methods: UseFormReturn<FormValues>;

      function Tags({ index }: { index: number }) {
        const { control, register } = methods;
        const { fields } = useFieldArray({
          control,
          name: `items.${index}.tags`,
        });

        return (
          <>
            {fields.map((field, i) => (
              <input
                key={field.id}
                {...register(`items.${index}.tags.${i}.value`, {
                  required: true,
                })}
              />
            ))}
          </>
        );
      }

      function App() {
        methods = useForm<FormValues>({
          shouldUnregister: true,
          defaultValues: createValues(current),
        });
        const { control, handleSubmit, formState } = methods;
        const { fields } = useFieldArray({ control, name: 'items' });

        return (
          <form onSubmit={handleSubmit((data) => onValid(data))}>
            {fields.map((field, index) => (
              <Tags key={field.id} index={index} />
            ))}
            <p>{formState.isValid ? 'valid' : 'invalid'}</p>
            <button>submit</button>
          </form>
        );
      }

      render(<App />);

      await screen.findByText('valid');

      act(() =>
        methods!.reset(createValues(next), { keepDefaultValues: true }),
      );

      expect(
        screen
          .getAllByRole<HTMLInputElement>('textbox')
          .map(({ value }) => value),
      ).toEqual(next);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(onValid).toHaveBeenCalledWith(createValues(next)),
      );

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: { value: '' },
      });

      await screen.findByText('invalid');
    },
  );

  describe.each([
    ['with a resolver and registered fields', true, true],
    ['with a resolver and no registered fields', true, false],
    ['with built-in validation', false, true],
  ])(
    'isValid right after reset with keepDefaultValues and shouldUnregister %s',
    (_, hasResolver, hasFields) => {
      it.each([
        ['valid to invalid', 'a', ''],
        ['invalid to valid', '', 'a'],
      ])('should update from %s', async (_, current, next) => {
        type FormValues = { items: { value: string }[] };

        const createValues = (value: string): FormValues => ({
          items: [{ value }],
        });
        const getStatus = (value: string) => (value ? 'valid' : 'invalid');
        const resolver: Resolver<FormValues> = async (values) =>
          values.items && values.items.every(({ value }) => value)
            ? { values, errors: {} }
            : {
                values: {},
                errors: { items: { type: 'required', message: 'required' } },
              };
        let methods: UseFormReturn<FormValues>;

        function Items() {
          const { control, register } = methods;
          const { fields } = useFieldArray({ control, name: 'items' });

          return (
            <>
              {fields.map((field, index) => (
                <input
                  key={field.id}
                  {...register(`items.${index}.value`, {
                    required: !hasResolver,
                  })}
                />
              ))}
            </>
          );
        }

        function App() {
          methods = useForm<FormValues>({
            shouldUnregister: true,
            defaultValues: createValues('default'),
            resolver: hasResolver ? resolver : undefined,
          });

          return (
            <>
              {hasFields && <Items />}
              <p>{methods.formState.isValid ? 'valid' : 'invalid'}</p>
            </>
          );
        }

        render(<App />);

        for (const value of [current, next]) {
          await act(async () =>
            methods.reset(createValues(value), { keepDefaultValues: true }),
          );

          await screen.findByText(getStatus(value));
        }
      });
    },
  );

  it('should not add unregistered row values with keepDirtyValues and shouldUnregister', () => {
    const { result } = renderHook(() => {
      const form = useForm({
        shouldUnregister: true,
        defaultValues: { items: [{ name: 'a', note: 'a' }] },
      });
      const { fields } = useFieldArray({
        control: form.control,
        name: 'items',
      });

      form.formState.dirtyFields;
      fields.forEach((_, index) => form.register(`items.${index}.name`));

      return form;
    });

    act(() =>
      result.current.reset(
        { items: [{ name: 'b', note: 'b' }] },
        { keepDirtyValues: true },
      ),
    );

    expect(result.current.getValues()).toEqual({ items: [{ name: 'b' }] });
  });

  it.each([undefined, { keepDirtyValues: true }])(
    'keep reset values as the defaults of Controller rows with shouldUnregister and values (%p)',
    async (options) => {
      const values = { items: [{ name: 'a' }, { name: 'b' }] };
      const next = { items: [{ name: 'c' }, { name: 'd' }] };
      const { result } = renderHook(() =>
        useForm({ shouldUnregister: true, values }),
      );
      const { control, reset, getValues } = result.current;

      const Rows = () => {
        const { fields } = useFieldArray({ control, name: 'items' });

        return fields.map((field, index) => (
          <Controller
            key={field.id}
            control={control}
            name={`items.${index}.name`}
            render={({ field }) => <input {...field} />}
          />
        ));
      };

      render(<Rows />);

      await act(async () => reset(next, options));
      expect(getValues()).toEqual(next);
      expect(control._defaultValues).toEqual(next);

      await act(async () => reset());
      expect(getValues()).toEqual(next);
    },
  );
});
