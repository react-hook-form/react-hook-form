import React, { useEffect, useMemo, useState } from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import { Controller } from '../controller';
import type { Control, FieldPath, FieldValues, UseFormReturn } from '../types';
import { useController } from '../useController';
import { useFieldArray } from '../useFieldArray';
import { useForm } from '../useForm';
import { FormProvider, useFormContext } from '../useFormContext';
import { useWatch } from '../useWatch';
import isBoolean from '../utils/isBoolean';
import noop from '../utils/noop';

describe('useController', () => {
  it('render input correctly', () => {
    const Component = () => {
      const { control } = useForm<{
        test: string;
        test1: { test: string }[];
      }>();

      useController({
        name: 'test',
        control,
        defaultValue: '',
      });

      return null;
    };

    render(<Component />);
  });

  it('return a promise-like value from field.onChange', async () => {
    let onChangeResult: any;

    const Component = () => {
      const { control } = useForm<{ test: string }>();
      const { field } = useController({
        control,
        name: 'test',
        defaultValue: '',
      });

      return (
        <button
          type="button"
          onClick={() => {
            onChangeResult = field.onChange({
              target: {
                name: 'test',
                value: 'next',
              },
              type: 'change',
            });
          }}
        >
          change
        </button>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'change' }));

    expect(onChangeResult).toBeInstanceOf(Promise);
    await expect(onChangeResult).resolves.toBeDefined();
  });

  it('component using the hook can be memoized', async () => {
    function App() {
      const form = useForm({
        values: { login: 'john' },
      });

      return useMemo(() => <LoginField form={form} />, [form]);
    }

    function LoginField({ form }: { form: UseFormReturn<{ login: string }> }) {
      const ctrl = useController({
        name: 'login',
        control: form.control,
      });

      return <input {...ctrl.field} />;
    }

    render(<App />);

    const input = screen.getAllByRole<HTMLInputElement>('textbox')[0];
    expect(input.value).toBe('john');

    fireEvent.input(input, { target: { value: 'abc' } });
    expect(input.value).toBe('abc');
  });

  it("setting values doesn't cause fields to be unregistered", async () => {
    function App() {
      const [values, setValues] = useState<{ login: string } | undefined>();

      const form = useForm({
        values,
      });

      useEffect(() => {
        setTimeout(() => {
          setValues({ login: 'john' });
        }, 100);
      }, []);

      return useMemo(
        () => values?.login && <LoginField form={form} />,
        [values, form],
      );
    }

    function LoginField({ form }: { form: UseFormReturn<{ login: string }> }) {
      const ctrl = useController({
        name: 'login',
        control: form.control,
        defaultValue: 'john',
      });

      return <input value={ctrl.field.value} onChange={ctrl.field.onChange} />;
    }

    render(<App />);

    const input = await screen.findByRole<HTMLInputElement>('textbox');
    expect(input.value).toBe('john');

    fireEvent.input(input, { target: { value: 'jane' } });
    expect(input.value).toBe('jane');
  });

  it('only subscribe to formState at each useController level', async () => {
    const renderCounter = [0, 0];
    type FormValues = {
      test: string;
      test1: string;
    };

    const Test = ({ control }: { control: Control<FormValues> }) => {
      const { field } = useController({
        name: 'test',
        control,
      });

      renderCounter[0]++;

      return <input {...field} />;
    };

    const Test1 = ({ control }: { control: Control<FormValues> }) => {
      const {
        field,
        fieldState: { isDirty, isTouched },
      } = useController({
        name: 'test1',
        control,
      });

      renderCounter[1]++;

      return (
        <div>
          <input {...field} />
          {isDirty && <p>isDirty</p>}
          {isTouched && <p>isTouched</p>}
        </div>
      );
    };

    const Component = () => {
      const { control } = useForm<FormValues>({
        defaultValues: {
          test: '',
          test1: '',
        },
      });

      return (
        <div>
          <Test control={control} />
          <Test1 control={control} />
        </div>
      );
    };

    render(<Component />);

    expect(renderCounter).toEqual([2, 2]);

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: {
        value: '1232',
      },
    });

    expect(screen.getByText('isDirty')).toBeVisible();

    fireEvent.blur(screen.getAllByRole('textbox')[1]);

    expect(screen.getByText('isTouched')).toBeVisible();

    expect(renderCounter).toEqual([2, 4]);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: {
        value: '1232',
      },
    });

    fireEvent.blur(screen.getAllByRole('textbox')[0]);

    expect(renderCounter).toEqual([3, 4]);
  });

  describe('checkbox', () => {
    it('work for checkbox by spread the field object', async () => {
      const watchResult: unknown[] = [];
      const Component = () => {
        const { control, watch } = useForm<{
          test: string;
        }>();

        watchResult.push(watch());

        const { field } = useController({
          name: 'test',
          control,
          defaultValue: '',
        });

        return <input type="checkbox" {...field} />;
      };

      render(<Component />);

      expect(watchResult).toEqual([{}, { test: '' }]);

      fireEvent.click(screen.getByRole('checkbox'));

      expect(watchResult).toEqual([{}, { test: '' }, { test: true }]);

      fireEvent.click(screen.getByRole('checkbox'));

      expect(watchResult).toEqual([
        {},
        { test: '' },
        { test: true },
        { test: false },
      ]);
    });

    it('work for checkbox by assign checked', async () => {
      const watchResult: unknown[] = [];
      const Component = () => {
        const { control, watch } = useForm<{
          test: string;
        }>();

        watchResult.push(watch());

        const { field } = useController({
          name: 'test',
          control,
          defaultValue: '',
        });

        return (
          <input
            type="checkbox"
            checked={!!field.value}
            onChange={(e) => field.onChange(e.target.checked)}
          />
        );
      };

      render(<Component />);

      expect(watchResult).toEqual([{}, { test: '' }]);

      fireEvent.click(screen.getByRole('checkbox'));

      expect(watchResult).toEqual([{}, { test: '' }, { test: true }]);

      fireEvent.click(screen.getByRole('checkbox'));

      expect(watchResult).toEqual([
        {},
        { test: '' },
        { test: true },
        { test: false },
      ]);
    });

    it('work for checkbox by assign value manually', async () => {
      const watchResult: unknown[] = [];
      const Component = () => {
        const { control, watch } = useForm<{
          test: string;
        }>();

        watchResult.push(watch());

        const { field } = useController({
          name: 'test',
          control,
          defaultValue: '',
        });

        return (
          <input
            value="on"
            type="checkbox"
            checked={!!field.value}
            onChange={(e) =>
              field.onChange(e.target.checked ? e.target.value : false)
            }
          />
        );
      };

      render(<Component />);

      expect(watchResult).toEqual([{}, { test: '' }]);

      fireEvent.click(screen.getByRole('checkbox'));

      expect(watchResult).toEqual([{}, { test: '' }, { test: 'on' }]);

      fireEvent.click(screen.getByRole('checkbox'));

      expect(watchResult).toEqual([
        {},
        { test: '' },
        { test: 'on' },
        { test: false },
      ]);
    });
  });

  it('subscribe to formState update with trigger re-render at root', () => {
    type FormValues = {
      test: string;
    };
    let counter = 0;

    const Test = ({ control }: { control: Control<FormValues> }) => {
      const { field, formState } = useController({
        control,
        name: 'test',
      });

      return (
        <>
          <input {...field} />
          <p>{formState.dirtyFields.test && 'dirty'}</p>
          <p>{formState.touchedFields.test && 'touched'}</p>
        </>
      );
    };

    const Component = () => {
      const { control } = useForm<FormValues>({
        defaultValues: {
          test: '',
        },
      });
      counter++;

      return <Test control={control} />;
    };

    render(<Component />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'test',
      },
    });

    fireEvent.blur(screen.getByRole('textbox'));

    expect(counter).toEqual(2);

    expect(screen.getByText('dirty')).toBeVisible();
    expect(screen.getByText('touched')).toBeVisible();
  });

  it('not overwrite defaultValues with defaultValue', () => {
    const App = () => {
      const { control } = useForm({
        defaultValues: {
          test: 'bill',
        },
      });

      return (
        <Controller
          render={({ field }) => {
            return <input {...field} />;
          }}
          control={control}
          name={'test'}
          defaultValue={'luo'}
        />
      );
    };

    render(<App />);

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(
      'bill',
    );
  });

  it('be able to update input value without ref', () => {
    const App = () => {
      const { control, setValue } = useForm();
      const { field } = useController({
        control,
        name: 'test',
        defaultValue: '',
      });

      return (
        <div>
          <input value={field.value} onChange={field.onChange} />
          <button
            onClick={() => {
              setValue('test', 'data');
            }}
          >
            setValue
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'data',
    );
  });

  it('not change reference for onChange and onBlur on input value change', () => {
    let counter = 0;

    const App = () => {
      const { control } = useForm();
      const { field } = useController({
        control,
        name: 'test',
        defaultValue: '',
      });

      useEffect(() => {
        counter++;
        field.onBlur;
        field.onChange;
        field.ref;
      }, [field.onChange, field.onBlur, field.ref]);

      return (
        <div>
          <input value={field.value} onChange={field.onChange} />
          <button
            onClick={() => {
              field.onChange('data');
            }}
          >
            setValue
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'b',
      },
    });
    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'bi',
      },
    });
    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'bil',
      },
    });
    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'bill',
      },
    });

    expect(counter).toEqual(1);
  });

  it('be able to setValue after reset', async () => {
    let renderCount = 0;

    type FormValues = {
      name: string;
    };

    const Input = ({ control }: { control: Control<FormValues> }) => {
      renderCount++;
      const { field } = useController({
        name: 'name',
        control,
        defaultValue: '',
      });

      return <input {...field} />;
    };

    function App() {
      const { reset, control, setValue } = useForm<FormValues>();

      React.useEffect(() => {
        reset({ name: 'initial' });
      }, [reset]);

      return (
        <div>
          <Input control={control} />
          <button type="button" onClick={() => setValue('name', 'test', {})}>
            setValue
          </button>
        </div>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'test',
    );
    expect(renderCount).toEqual(3);
  });

  it('invoke native validation with Controller', async () => {
    const setCustomValidity = jest.fn();
    const reportValidity = jest.fn();
    const focus = jest.fn();
    const message = 'This is required';

    type FormValues = {
      test: string;
    };

    function Input({ control }: { control: Control<FormValues> }) {
      const { field } = useController({
        control,
        rules: { required: message },
        name: 'test',
      });

      return (
        <div>
          <input
            {...field}
            ref={() => {
              field.ref({
                focus,
                setCustomValidity,
                reportValidity,
              });
            }}
          />
        </div>
      );
    }

    function App() {
      const { handleSubmit, control } = useForm<FormValues>({
        defaultValues: {
          test: '',
        },
        mode: 'onChange',
        shouldUseNativeValidation: true,
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <Input control={control} />
          <input type="submit" />
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(setCustomValidity).toHaveBeenCalledWith(message);
    expect(reportValidity).toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'bill',
      },
    });

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(setCustomValidity).toHaveBeenCalledTimes(3));
    expect(reportValidity).toHaveBeenCalledTimes(3);
  });

  it('update with inline defaultValue', async () => {
    const onSubmit = jest.fn();
    const App = () => {
      const { control, handleSubmit } = useForm();
      useController({ control, defaultValue: 'test', name: 'test' });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            onSubmit(data);
          })}
        >
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        test: 'test',
      }),
    );
  });

  it('return defaultValues when component is not yet mounted', async () => {
    const defaultValues = {
      test: {
        deep: [
          {
            test: '0',
            test1: '1',
          },
        ],
      },
    };

    const App = () => {
      const { control, getValues } = useForm<{
        test: {
          deep: { test: string; test1: string }[];
        };
      }>({
        defaultValues,
      });

      const { field } = useController({
        control,
        name: 'test.deep.0.test',
      });

      return (
        <div>
          <input {...field} />
          <p>{JSON.stringify(getValues())}</p>
        </div>
      );
    };

    render(<App />);

    expect(true).toEqual(true);

    expect(
      await screen.findByText('{"test":{"deep":[{"test":"0","test1":"1"}]}}'),
    ).toBeVisible();
  });

  it('trigger extra re-render and update latest value when setValue called during mount', async () => {
    const Child = () => {
      const { setValue } = useFormContext();
      const {
        field: { value },
      } = useController({
        name: 'content',
      });

      React.useEffect(() => {
        setValue('content', 'expected value');
      }, [setValue]);

      return <p>{value}</p>;
    };

    function App() {
      const methods = useForm({
        defaultValues: {
          content: 'default',
        },
      });

      return (
        <FormProvider {...methods}>
          <form>
            <Child />
            <input type="submit" />
          </form>
        </FormProvider>
      );
    }

    render(<App />);

    expect(await screen.findByText('expected value')).toBeVisible();
  });

  it('remount with input with current formValue', () => {
    let data: unknown;

    function Input<T extends FieldValues>({
      control,
      name,
    }: {
      control: Control<T>;
      name: FieldPath<T>;
    }) {
      const {
        field: { value },
      } = useController({
        control,
        name,
        shouldUnregister: true,
      });

      data = value;

      return null;
    }

    const App = () => {
      const { control } = useForm<{
        test: string;
      }>({
        defaultValues: {
          test: 'test',
        },
      });
      const [toggle, setToggle] = React.useState(true);

      return (
        <div>
          {toggle && <Input control={control} name={'test'} />}
          <button onClick={() => setToggle(!toggle)}>toggle</button>
        </div>
      );
    };

    render(<App />);

    expect(data).toEqual('test');

    fireEvent.click(screen.getByRole('button'));

    fireEvent.click(screen.getByRole('button'));

    expect(data).toBeUndefined();
  });

  it.each([
    [false, true, undefined],
    [true, false, undefined],
    [false, false, undefined],
    [true, true, undefined],
    [false, true, false],
    [true, false, false],
    [false, true, true],
    [true, false, true],
  ])(
    'use the current shouldUnregister option on unmount (%s -> %s, field: %s)',
    (initial, next, shouldUnregister) => {
      const form = renderHook(
        ({ shouldUnregister }) =>
          useForm({
            defaultValues: { test: 'default' },
            shouldUnregister,
          }),
        { initialProps: { shouldUnregister: initial } },
      );
      const field = renderHook(() =>
        useController({
          name: 'test',
          control: form.result.current.control,
          shouldUnregister,
        }),
      );

      act(() => {
        field.result.current.field.onChange('updated');
      });

      form.rerender({ shouldUnregister: next });
      field.rerender();

      expect(form.result.current.getValues()).toEqual({ test: 'updated' });

      field.unmount();

      expect(form.result.current.getValues()).toEqual(
        next || shouldUnregister ? {} : { test: 'updated' },
      );
    },
  );

  it.each([
    [true, false, undefined],
    [true, undefined, undefined],
    [false, true, undefined],
    [undefined, true, undefined],
    [undefined, false, undefined],
    [true, false, true],
    [false, true, true],
  ])(
    'preserve a mounted field when shouldUnregister changes (%s -> %s, form: %s)',
    (initial, next, shouldUnregister) => {
      const form = renderHook(() =>
        useForm({
          defaultValues: { test: 'default' },
          shouldUnregister,
        }),
      );
      const field = renderHook(
        ({ shouldUnregister }) =>
          useController({
            name: 'test',
            control: form.result.current.control,
            shouldUnregister,
          }),
        { initialProps: { shouldUnregister: initial } },
      );

      act(() => {
        field.result.current.field.onChange('updated');
      });

      field.rerender({ shouldUnregister: next });

      expect(form.result.current.getValues()).toEqual({ test: 'updated' });
      expect(field.result.current.field.value).toBe('updated');

      field.unmount();

      expect(form.result.current.getValues()).toEqual(
        shouldUnregister || next ? {} : { test: 'updated' },
      );
    },
  );

  it('preserve field defaults when shouldUnregister is enabled', () => {
    const form = renderHook(() => useForm<{ test: string }>());
    const field = renderHook(
      ({ shouldUnregister }) =>
        useController({
          control: form.result.current.control,
          name: 'test',
          defaultValue: 'default',
          shouldUnregister,
        }),
      { initialProps: { shouldUnregister: false } },
    );

    act(() => {
      field.result.current.field.onChange('updated');
    });

    field.rerender({ shouldUnregister: true });

    expect(form.result.current.getValues('test')).toBe('updated');
    expect(field.result.current.field.value).toBe('updated');

    act(() => {
      form.result.current.reset();
    });

    expect(form.result.current.getValues('test')).toBe('default');
    expect(field.result.current.field.value).toBe('default');
  });

  it.each([true, false])(
    'preserve the previous unregistration option when name changes from %s',
    (initial) => {
      const form = renderHook(() =>
        useForm({
          defaultValues: {
            first: 'first default',
            second: 'second default',
          },
        }),
      );
      const field = renderHook(
        ({ name, shouldUnregister }) =>
          useController({
            name,
            control: form.result.current.control,
            shouldUnregister,
          }),
        {
          initialProps: {
            name: 'first' as 'first' | 'second',
            shouldUnregister: initial,
          },
        },
      );

      act(() => {
        field.result.current.field.onChange('first updated');
      });

      field.rerender({ name: 'second', shouldUnregister: !initial });

      expect(form.result.current.getValues()).toEqual(
        initial
          ? { second: 'second default' }
          : { first: 'first updated', second: 'second default' },
      );
      expect(field.result.current.field.value).toBe('second default');

      field.unmount();

      expect(form.result.current.getValues()).toEqual(
        initial ? { second: 'second default' } : { first: 'first updated' },
      );
    },
  );

  it.each([true, false])(
    'preserve the previous unregistration option when control changes from %s',
    (initial) => {
      const firstForm = renderHook(() =>
        useForm({ defaultValues: { test: 'first default' } }),
      );
      const secondForm = renderHook(() =>
        useForm({ defaultValues: { test: 'second default' } }),
      );
      const field = renderHook(
        ({ control, shouldUnregister }) =>
          useController({ name: 'test', control, shouldUnregister }),
        {
          initialProps: {
            control: firstForm.result.current.control,
            shouldUnregister: initial,
          },
        },
      );

      act(() => {
        field.result.current.field.onChange('first updated');
      });

      field.rerender({
        control: secondForm.result.current.control,
        shouldUnregister: !initial,
      });

      expect(firstForm.result.current.getValues()).toEqual(
        initial ? {} : { test: 'first updated' },
      );
      expect(secondForm.result.current.getValues()).toEqual({
        test: 'second default',
      });
      expect(field.result.current.field.value).toBe('second default');

      field.unmount();

      expect(secondForm.result.current.getValues()).toEqual(
        initial ? { test: 'second default' } : {},
      );
    },
  );

  it('always get the latest value for onBlur event', async () => {
    const watchResults: unknown[] = [];

    const App = () => {
      const { control, watch } = useForm();
      const { field } = useController({
        control,
        name: 'test',
        defaultValue: '',
      });

      watchResults.push(watch());

      return (
        <button
          onClick={() => {
            field.onChange('updated value');
            field.onBlur();
          }}
        >
          test
        </button>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'), {
      target: {
        value: 'test',
      },
    });

    expect(watchResults).toEqual([
      {},
      {
        test: '',
      },
      {
        test: 'updated value',
      },
    ]);
  });

  it('focus and select the input text', async () => {
    const select = jest.fn();
    const focus = jest.fn();

    const App = () => {
      const { control, setFocus } = useForm({
        defaultValues: {
          test: 'data',
        },
      });
      const { field } = useController({
        control,
        name: 'test',
      });

      field.ref({
        select,
        focus,
      });

      React.useEffect(() => {
        setFocus('test', { shouldSelect: true });
      }, [setFocus]);

      return null;
    };

    render(<App />);

    await waitFor(() => {
      expect(select).toHaveBeenCalled();
      expect(focus).toHaveBeenCalled();
    });
  });

  it('update isValid correctly with strict mode', async () => {
    const App = () => {
      const form = useForm({
        mode: 'onChange',
        defaultValues: {
          name: '',
        },
      });
      const { isValid } = form.formState;

      return (
        <FormProvider {...form}>
          <Controller
            render={({ field }) => (
              <input value={field.value} onChange={field.onChange} />
            )}
            name="name"
            rules={{
              required: true,
            }}
          />
          <p>{isValid ? 'valid' : 'not'}</p>
        </FormProvider>
      );
    };

    render(<App />, { reactStrictMode: true });

    await waitFor(() => {
      screen.getByText('not');
    });
  });

  it('restore defaultValue from Controller with react strict mode double useEffect', async () => {
    const onSubmit = jest.fn();

    function App() {
      const { handleSubmit, control } = useForm({
        shouldUnregister: true,
      });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            onSubmit(data);
          })}
        >
          <Controller
            control={control}
            name="firstName"
            defaultValue={'luo'}
            render={({ field }) => <input {...field} />}
          />

          <button>submit</button>
        </form>
      );
    }

    render(<App />, { reactStrictMode: true });

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        firstName: 'luo',
      });
    });
  });

  it('restore defaultValues with react strict mode double useEffect', () => {
    function Form() {
      return (
        <Controller
          name="lastName"
          shouldUnregister={true}
          render={({ field }) => <input {...field} />}
        />
      );
    }

    function App() {
      const methods = useForm({
        defaultValues: {
          lastName: 'luo',
        },
      });
      const {
        formState: { dirtyFields },
      } = methods;

      return (
        <FormProvider {...methods}>
          <form>
            <Form />
            {dirtyFields.lastName ? 'dirty' : 'pristine'}
          </form>
        </FormProvider>
      );
    }

    render(<App />, { reactStrictMode: true });

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'luo1',
      },
    });

    screen.getByText('dirty');

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'luo',
      },
    });

    screen.getByText('pristine');
  });

  it('preserve ref proxy methods on error when shouldUnregister is true in StrictMode', async () => {
    let capturedError: any;

    function Input() {
      const { control, handleSubmit, formState } = useForm();
      capturedError = formState.errors.myInput;

      const { field, fieldState } = useController({
        name: 'myInput',
        control,
        rules: { required: 'This field is required' },
        shouldUnregister: true,
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <input
            ref={field.ref}
            value={field.value ?? ''}
            onChange={field.onChange}
          />
          {fieldState.error && <p>{fieldState.error.message}</p>}
          <button type="submit">submit</button>
        </form>
      );
    }

    render(<Input />, { reactStrictMode: true });

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    await waitFor(() => screen.getByText('This field is required'));

    expect(capturedError).toBeDefined();
    expect(typeof capturedError.ref.focus).toBe('function');
    expect(typeof capturedError.ref.select).toBe('function');
    expect(typeof capturedError.ref.reportValidity).toBe('function');
    expect(typeof capturedError.ref.setCustomValidity).toBe('function');
  });

  it('reset isDirty when shouldUnregister fields remount after the form commits in StrictMode', async () => {
    const defaultValues = { period: '1', notes: '' };

    function MountAfterParentCommit({
      children,
    }: {
      children: React.ReactNode;
    }) {
      const [ready, setReady] = useState(false);

      useEffect(() => setReady(true), []);

      return ready ? <>{children}</> : null;
    }

    function App() {
      const [open, setOpen] = useState(false);
      const {
        control,
        reset,
        formState: { isDirty },
      } = useForm({ defaultValues, shouldUnregister: true });

      return (
        <>
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <button
            onClick={() => {
              setOpen(true);
              reset(defaultValues);
            }}
          >
            open
          </button>
          <button onClick={() => setOpen(false)}>close</button>
          {open && (
            <MountAfterParentCommit>
              {(['period', 'notes'] as const).map((name) => (
                <Controller
                  key={name}
                  control={control}
                  name={name}
                  shouldUnregister
                  render={({ field }) => <input aria-label={name} {...field} />}
                />
              ))}
            </MountAfterParentCommit>
          )}
        </>
      );
    }

    render(<App />, { reactStrictMode: true });

    fireEvent.click(screen.getByRole('button', { name: 'open' }));
    expect(await screen.findByText('pristine')).toBeVisible();

    fireEvent.change(await screen.findByRole('textbox', { name: 'period' }), {
      target: { value: '6' },
    });
    expect(await screen.findByText('dirty')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    await act(async () => {});

    fireEvent.click(screen.getByRole('button', { name: 'open' }));

    expect(await screen.findByRole('textbox', { name: 'period' })).toHaveValue(
      '1',
    );
    expect(screen.getByText('pristine')).toBeVisible();
  });

  it.each(['append', 'replace', 'setValue'] as const)(
    'keep the values of rows added by %s with shouldUnregister in StrictMode',
    async (action) => {
      type FormValues = { items: { name: string }[] };
      let watched: unknown;

      function App() {
        const { control, setValue } = useForm<FormValues>({
          shouldUnregister: true,
          defaultValues: { items: [{ name: 'a' }] },
        });
        const { fields, append, replace } = useFieldArray({
          control,
          name: 'items',
        });
        watched = useWatch({ control, name: 'items' });

        return (
          <>
            {fields.map((field, index) => (
              <Controller
                key={field.id}
                control={control}
                name={`items.${index}.name`}
                render={({ field }) => <input {...field} />}
              />
            ))}
            <button
              onClick={() =>
                action === 'append'
                  ? append({ name: 'b' })
                  : action === 'replace'
                    ? replace([{ name: 'b' }])
                    : setValue('items', [{ name: 'b' }])
              }
            >
              update
            </button>
          </>
        );
      }

      render(<App />, { reactStrictMode: true });
      await act(async () => {
        fireEvent.click(screen.getByRole('button'));
      });

      const names = action === 'append' ? ['a', 'b'] : ['b'];

      expect(
        screen
          .getAllByRole<HTMLInputElement>('textbox')
          .map(({ value }) => value),
      ).toEqual(names);
      expect(watched).toEqual(names.map((name) => ({ name })));
    },
  );

  it.each([false, true])(
    'unregister from the previous control when the control changes with reactStrictMode: %s',
    (reactStrictMode) => {
      let methods: UseFormReturn<{ name: string }>[] = [];

      function App({ index }: { index: number }) {
        methods = [
          useForm({ shouldUnregister: true, defaultValues: { name: 'a' } }),
          useForm({ shouldUnregister: true, defaultValues: { name: 'b' } }),
        ];

        return (
          <Controller
            control={methods[index].control}
            name="name"
            render={({ field }) => <input {...field} />}
          />
        );
      }

      const { rerender } = render(<App index={0} />, { reactStrictMode });
      rerender(<App index={1} />);

      expect(methods[0].getValues()).toEqual({});
      expect(methods[1].getValues()).toEqual({ name: 'b' });
      expect(screen.getByRole('textbox')).toHaveValue('b');
    },
  );

  it('reset isDirty when a shouldUnregister field remounts with a new key', async () => {
    function App() {
      const [key, setKey] = useState(0);
      const {
        control,
        formState: { isDirty },
      } = useForm({ defaultValues: { period: '1' }, shouldUnregister: true });

      return (
        <>
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <button onClick={() => setKey((current) => current + 1)}>
            remount
          </button>
          <Controller
            key={key}
            control={control}
            name="period"
            render={({ field }) => <input aria-label="period" {...field} />}
          />
        </>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox', { name: 'period' }), {
      target: { value: '6' },
    });
    expect(await screen.findByText('dirty')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'remount' }));

    expect(await screen.findByText('pristine')).toBeVisible();
  });

  it('validate a controlled value independently of the attached input value', async () => {
    type FormValues = {
      tags: string[];
    };

    const onValid = jest.fn();
    const onInvalid = jest.fn();

    function Input({ control }: { control: Control<FormValues> }) {
      const { field } = useController({
        control,
        name: 'tags',
        rules: { required: true },
      });

      return (
        <>
          <input ref={field.ref} value="" readOnly />
          <button type="button" onClick={() => field.onChange(['a', 'b'])}>
            add
          </button>
        </>
      );
    }

    function App() {
      const { control, handleSubmit } = useForm<FormValues>();

      return (
        <form onSubmit={handleSubmit(onValid, onInvalid)}>
          <Input control={control} />
          <button type="submit">submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'add' }));
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(onValid).toHaveBeenCalled());
    expect(onInvalid).not.toHaveBeenCalled();
  });

  it('should validate required checkbox and radio values with a DOM ref', async () => {
    const onValid = jest.fn();
    const onInvalid = jest.fn();

    function App() {
      const { control, handleSubmit } = useForm({
        defaultValues: { accepted: false, choice: '' },
      });
      const { field: checkbox } = useController({
        control,
        name: 'accepted',
        rules: { required: true },
      });
      const { field: radio } = useController({
        control,
        name: 'choice',
        rules: { required: true },
      });

      return (
        <form onSubmit={handleSubmit(onValid, onInvalid)}>
          <input
            type="checkbox"
            ref={checkbox.ref}
            checked={checkbox.value}
            onChange={(e) => checkbox.onChange(e.target.checked)}
          />
          {['first', 'second'].map((value) => (
            <input
              key={value}
              type="radio"
              name={radio.name}
              ref={radio.ref}
              value={value}
              checked={radio.value === value}
              onChange={(e) => radio.onChange(e.target.value)}
            />
          ))}
          <button type="submit">submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getAllByRole('radio')[0]);
    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(onValid).toHaveBeenCalledWith(
        { accepted: true, choice: 'first' },
        expect.anything(),
      ),
    );
    expect(onInvalid).not.toHaveBeenCalled();
  });

  it('should validate number bounds against the stored value with a DOM ref', async () => {
    const onValid = jest.fn();

    function App() {
      const { control, handleSubmit } = useForm({
        defaultValues: { amount: 15 },
      });
      const { field, fieldState } = useController({
        control,
        name: 'amount',
        rules: { min: 10, max: 20 },
      });

      return (
        <form onSubmit={handleSubmit(onValid)}>
          <input
            type="number"
            ref={field.ref}
            value={field.value * 100}
            onChange={(e) => field.onChange(+e.target.value / 100)}
          />
          {fieldState.error && <p role="alert">{fieldState.error.type}</p>}
          <button type="submit">submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('min')).toBeVisible();

    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '2500' },
    });
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('max')).toBeVisible();
    expect(onValid).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '1500' },
    });
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() =>
      expect(onValid).toHaveBeenCalledWith({ amount: 15 }, expect.anything()),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('should validate date bounds against the stored value with a DOM ref', async () => {
    const onValid = jest.fn();

    function App() {
      const { control, handleSubmit } = useForm({
        defaultValues: { arrival: '2024-01-15' },
      });
      const { field, fieldState } = useController({
        control,
        name: 'arrival',
        rules: { min: '2024-01-10', max: '2024-01-20' },
      });
      const departure = new Date(field.value);
      departure.setUTCDate(departure.getUTCDate() + 1);

      return (
        <form onSubmit={handleSubmit(onValid)}>
          <input
            aria-label="departure"
            type="date"
            ref={field.ref}
            value={departure.toISOString().slice(0, 10)}
            onChange={(e) => {
              const arrival = new Date(e.target.value);
              arrival.setUTCDate(arrival.getUTCDate() - 1);
              field.onChange(arrival.toISOString().slice(0, 10));
            }}
          />
          {fieldState.error && <p role="alert">{fieldState.error.type}</p>}
          <button type="submit">submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByLabelText('departure'), {
      target: { value: '2024-01-10' },
    });
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('min')).toBeVisible();

    fireEvent.change(screen.getByLabelText('departure'), {
      target: { value: '2024-01-22' },
    });
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('max')).toBeVisible();
    expect(onValid).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('departure'), {
      target: { value: '2024-01-21' },
    });
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() =>
      expect(onValid).toHaveBeenCalledWith(
        { arrival: '2024-01-20' },
        expect.anything(),
      ),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disable the controller input', async () => {
    function Form() {
      const { field } = useController({
        name: 'lastName',
      });
      return <p>{field.disabled ? 'disabled' : ''}</p>;
    }

    function App() {
      const methods = useForm({
        disabled: true,
      });

      return (
        <FormProvider {...methods}>
          <form>
            <Form />
          </form>
        </FormProvider>
      );
    }

    render(<App />);

    await waitFor(() => {
      screen.getByText('disabled');
    });
  });

  it('disable form input with disabled prop', async () => {
    const App = () => {
      const [disabled, setDisabled] = React.useState(false);
      const { control, watch } = useForm({
        defaultValues: {
          test: 'test',
        },
      });
      const {
        field: { disabled: disabledProps },
      } = useController({
        control,
        name: 'test',
        disabled,
      });

      const input = watch('test');

      return (
        <form>
          <p>{input}</p>
          <button
            onClick={() => {
              setDisabled(!disabled);
            }}
            type={'button'}
          >
            toggle
          </button>
          <p>{disabledProps ? 'disable' : 'notDisabled'}</p>
        </form>
      );
    };

    render(<App />);

    screen.getByText('test');
    screen.getByText('notDisabled');

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => screen.getByText('disable'));
  });

  it('disable form input field with disabled prop', async () => {
    const App = () => {
      const { control } = useForm();
      const {
        field,
        fieldState: { invalid, isTouched, isDirty },
      } = useController({
        name: 'test',
        control,
        disabled: true,
        rules: { required: true },
      });

      return (
        <form>
          <input {...field} />
          <button>submit</button>
          {invalid && <p>invalid</p>}
          {isTouched && <p>isTouched</p>}
          {isDirty && <p>isDirty</p>}
        </form>
      );
    };

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('textbox')).toBeDisabled();
    });
  });

  it('not disable form input field with disabled=false', async () => {
    const App = () => {
      const { control } = useForm();
      const {
        field,
        fieldState: { invalid, isTouched, isDirty },
      } = useController({
        name: 'test',
        control,
        disabled: false,
        rules: { required: true },
      });

      return (
        <form>
          <input {...field} />
          <button>submit</button>
          {invalid && <p>invalid</p>}
          {isTouched && <p>isTouched</p>}
          {isDirty && <p>isDirty</p>}
        </form>
      );
    };

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('textbox')).not.toBeDisabled();
    });
  });

  it('pass validation with disabled to set to true', async () => {
    const callback = jest.fn();

    const App = () => {
      const { handleSubmit, control } = useForm({
        defaultValues: {
          test: 'test',
        },
      });
      const { field } = useController({
        control,
        rules: {
          required: true,
        },
        name: 'test',
        disabled: true,
      });

      return (
        <form onSubmit={handleSubmit(callback)}>
          <input {...field} />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(callback).toHaveBeenCalled();
    });
  });

  it('not omit form value when disabled is not been presented', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const { handleSubmit, control } = useForm({
        defaultValues: {
          test: 'test',
        },
      });
      const [toggle, setToggle] = useState<boolean | undefined>(undefined);
      const { field } = useController({
        control,
        name: 'test',
        disabled: toggle,
      });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            onSubmit(data);
          })}
        >
          <input {...field} />
          <button>submit</button>
          <button
            type={'button'}
            onClick={() => {
              setToggle((value) => {
                if (isBoolean(value)) {
                  return false;
                }

                return !value;
              });
            }}
          >
            toggle
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        test: 'test',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        test: 'test',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        test: undefined,
      }),
    );
  });

  it('subscribe to exact form state update', async () => {
    type FormValues = {
      test: string;
      test_with_suffix: string;
    };

    const renderCounter: Record<keyof FormValues, number> = {
      test: 0,
      test_with_suffix: 0,
    };

    const ControlledInput = ({
      name,
      control,
    }: {
      name: keyof FormValues;
      control: Control<FormValues>;
    }) => {
      const {
        field,
        fieldState: { error, isDirty },
      } = useController({
        name,
        control,
        rules: { required: 'is required' },
      });

      renderCounter[name]++;

      return (
        <div>
          <input aria-label={name} {...field} />
          {error && (
            <p>
              {name} {error.message}
            </p>
          )}
          {isDirty && <p>{name} isDirty</p>}
        </div>
      );
    };

    const App = () => {
      const { control } = useForm<FormValues>({
        mode: 'onBlur',
        defaultValues: {
          test: '1234',
          test_with_suffix: '1234',
        },
      });
      return (
        <form>
          <ControlledInput name="test" control={control} />
          <ControlledInput name="test_with_suffix" control={control} />
        </form>
      );
    };

    render(<App />);

    expect(renderCounter).toEqual({ test: 2, test_with_suffix: 2 });
    expect(screen.queryByText('test is required')).toBeNull();
    expect(screen.queryByText('test_with_suffix is required')).toBeNull();

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'test' }), {
        target: {
          value: '',
        },
      });

      fireEvent.blur(screen.getByRole('textbox', { name: 'test' }));
    });

    expect(await screen.findByText('test isDirty')).toBeVisible();

    expect(renderCounter).toEqual({ test: 4, test_with_suffix: 2 });

    await act(async () => {
      fireEvent.change(
        screen.getByRole('textbox', { name: 'test_with_suffix' }),
        {
          target: {
            value: '',
          },
        },
      );

      fireEvent.blur(screen.getByRole('textbox', { name: 'test_with_suffix' }));
    });

    expect(await screen.findByText('test_with_suffix isDirty')).toBeVisible();

    expect(renderCounter).toEqual({ test: 4, test_with_suffix: 4 });
  });

  it('listen to similar fields with exact - false', async () => {
    type FormValues = {
      test: string;
      test_with_suffix: string;
    };

    const renderCounter: Record<keyof FormValues, number> = {
      test: 0,
      test_with_suffix: 0,
    };

    const ControlledInput = ({
      name,
      control,
    }: {
      name: keyof FormValues;
      control: Control<FormValues>;
    }) => {
      const {
        field,
        fieldState: { error, isDirty },
      } = useController({
        name,
        control,
        rules: { required: 'is required' },
        exact: false,
      });

      renderCounter[name]++;

      return (
        <div>
          <input aria-label={name} {...field} />
          {error && (
            <p>
              {name} {error.message}
            </p>
          )}
          {isDirty && <p>{name} isDirty</p>}
        </div>
      );
    };

    const App = () => {
      const { control } = useForm<FormValues>({
        mode: 'onBlur',
        defaultValues: {
          test: '1234',
          test_with_suffix: '1234',
        },
      });
      return (
        <form>
          <ControlledInput name="test" control={control} />
          <ControlledInput name="test_with_suffix" control={control} />
        </form>
      );
    };

    render(<App />);

    expect(renderCounter).toEqual({ test: 2, test_with_suffix: 2 });
    expect(screen.queryByText('test is required')).toBeNull();
    expect(screen.queryByText('test_with_suffix is required')).toBeNull();

    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'test' }), {
        target: {
          value: '',
        },
      });

      fireEvent.blur(screen.getByRole('textbox', { name: 'test' }));
    });

    expect(await screen.findByText('test isDirty')).toBeVisible();

    expect(renderCounter).toEqual({ test: 4, test_with_suffix: 4 });

    await act(async () => {
      fireEvent.change(
        screen.getByRole('textbox', { name: 'test_with_suffix' }),
        {
          target: {
            value: '',
          },
        },
      );

      fireEvent.blur(screen.getByRole('textbox', { name: 'test_with_suffix' }));
    });

    expect(await screen.findByText('test_with_suffix isDirty')).toBeVisible();

    expect(renderCounter).toEqual({ test: 6, test_with_suffix: 6 });
  });

  it('prevent value leakage and preserve previous field value when name changes', () => {
    type FormValues = {
      type: 'personal' | 'business';
      personalName: string;
      businessName: string;
    };

    const Component = () => {
      const { control, watch, setValue } = useForm<FormValues>({
        defaultValues: {
          type: 'personal',
          personalName: '',
          businessName: '',
        },
      });

      const type = watch('type');

      return (
        <div>
          <select
            value={type}
            onChange={(e) => setValue('type', e.target.value as any)}
          >
            <option value="personal">Personal</option>
            <option value="business">Business</option>
          </select>
          {type === 'personal' ? (
            <Controller
              name="personalName"
              control={control}
              render={({ field }) => <input {...field} />}
            />
          ) : (
            <Controller
              name="businessName"
              control={control}
              render={({ field }) => <input {...field} />}
            />
          )}
          <span data-testid="personal-name-value">{watch('personalName')}</span>
        </div>
      );
    };

    render(<Component />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'John Doe' },
    });

    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'business' },
    });

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('');
    expect(screen.getByTestId('personal-name-value').textContent).toBe(
      'John Doe',
    );
  });

  it('react to changing field name', () => {
    type FormValues = {
      field1: string;
      field2: string;
    };

    const { result: formResult } = renderHook(() =>
      useForm<FormValues>({
        defaultValues: {
          field1: 'value1',
          field2: 'value2',
        },
      }),
    );

    const { result, rerender } = renderHook(
      ({ fieldName }: { fieldName: 'field1' | 'field2' }) =>
        useController({
          control: formResult.current.control,
          name: fieldName,
        }),
      {
        initialProps: { fieldName: 'field1' },
      },
    );

    expect(result.current.field.value).toBe('value1');
    expect(result.current.field.name).toBe('field1');

    rerender({ fieldName: 'field2' });
    expect(result.current.field.name).toBe('field2');
    expect(result.current.field.value).toBe('value2');

    rerender({ fieldName: 'field1' });
    expect(result.current.field.name).toBe('field1');
    expect(result.current.field.value).toBe('value1');
  });

  it('not copy the previous field value into a new field name', async () => {
    const onSubmit = jest.fn();

    const Component = () => {
      const [name, setName] = React.useState<'field1' | 'field2'>('field1');
      const { control, handleSubmit } = useForm<{
        field1?: string;
        field2?: string;
      }>({
        defaultValues: { field1: 'value1' },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Controller
            control={control}
            name={name}
            render={({ field }) => (
              <input {...field} value={field.value ?? ''} />
            )}
          />
          <button type="button" onClick={() => setName('field2')}>
            switch
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'switch' }));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        { field1: 'value1' },
        expect.anything(),
      ),
    );
  });

  it('keep nested array values when useController and watch APIs switch dynamic names', async () => {
    type FormValues = {
      content: {
        children: {
          data: {
            setting: {
              visibility: string;
            };
          };
          type: string;
        }[];
      };
    };

    const getVisibilityName = (index: 0 | 1) =>
      `content.children.${index}.data.setting.visibility` as FieldPath<FormValues>;

    let latestValues: FormValues | undefined;

    const VisibilityField = ({ name }: { name: FieldPath<FormValues> }) => {
      const { control } = useFormContext<FormValues>();
      const { field } = useController({
        control,
        name,
      });

      return (
        <>
          <p>controller:{String(field.value)}</p>
          <button type="button" onClick={() => field.onChange('desktop')}>
            update-visibility
          </button>
        </>
      );
    };

    const VisibilityWatch = ({ name }: { name: FieldPath<FormValues> }) => {
      const { control, watch, getValues } = useFormContext<FormValues>();
      const useWatchValue = useWatch({
        control,
        name,
      });
      const watchValue = watch(name);

      latestValues = getValues();

      return (
        <>
          <p>useWatch:{String(useWatchValue)}</p>
          <p>watch:{String(watchValue)}</p>
        </>
      );
    };

    const App = () => {
      const methods = useForm<FormValues>({
        defaultValues: {
          content: {
            children: [
              {
                data: {
                  setting: {
                    visibility: 'mobile',
                  },
                },
                type: 'product',
              },
              {
                data: {
                  setting: {
                    visibility: 'both',
                  },
                },
                type: 'spacer',
              },
            ],
          },
        },
      });
      const [focusedIndex, setFocusedIndex] = useState<0 | 1>(0);
      const name = getVisibilityName(focusedIndex);

      return (
        <FormProvider {...methods}>
          <button type="button" onClick={() => setFocusedIndex(0)}>
            focus-0
          </button>
          <button type="button" onClick={() => setFocusedIndex(1)}>
            focus-1
          </button>
          <VisibilityField name={name} />
          <VisibilityWatch name={name} />
        </FormProvider>
      );
    };

    render(<App />);

    expect(screen.getByText('controller:mobile')).toBeVisible();
    expect(screen.getByText('useWatch:mobile')).toBeVisible();
    expect(screen.getByText('watch:mobile')).toBeVisible();
    expect(latestValues?.content.children[0].data.setting.visibility).toBe(
      'mobile',
    );
    expect(latestValues?.content.children[1].data.setting.visibility).toBe(
      'both',
    );

    fireEvent.click(screen.getByRole('button', { name: 'focus-1' }));

    await waitFor(() => {
      expect(screen.getByText('controller:both')).toBeVisible();
      expect(screen.getByText('useWatch:both')).toBeVisible();
      expect(screen.getByText('watch:both')).toBeVisible();
    });

    expect(latestValues?.content.children[0].data.setting.visibility).toBe(
      'mobile',
    );
    expect(latestValues?.content.children[1].data.setting.visibility).toBe(
      'both',
    );

    fireEvent.click(screen.getByRole('button', { name: 'update-visibility' }));

    await waitFor(() => {
      expect(screen.getByText('controller:desktop')).toBeVisible();
      expect(screen.getByText('useWatch:desktop')).toBeVisible();
      expect(screen.getByText('watch:desktop')).toBeVisible();
    });

    expect(latestValues?.content.children[0].data.setting.visibility).toBe(
      'mobile',
    );
    expect(latestValues?.content.children[1].data.setting.visibility).toBe(
      'desktop',
    );

    fireEvent.click(screen.getByRole('button', { name: 'focus-0' }));

    await waitFor(() => {
      expect(screen.getByText('controller:mobile')).toBeVisible();
      expect(screen.getByText('useWatch:mobile')).toBeVisible();
      expect(screen.getByText('watch:mobile')).toBeVisible();
    });

    expect(latestValues?.content.children[0].data.setting.visibility).toBe(
      'mobile',
    );
    expect(latestValues?.content.children[1].data.setting.visibility).toBe(
      'desktop',
    );
  });

  it('react to changing control', () => {
    type FormValues = {
      name: string;
    };

    const { result: form1Result } = renderHook(() =>
      useForm<FormValues>({
        defaultValues: {
          name: 'form1-value',
        },
      }),
    );

    const { result: form2Result } = renderHook(() =>
      useForm<FormValues>({
        defaultValues: {
          name: 'form2-value',
        },
      }),
    );

    const { result, rerender } = renderHook(
      ({ control }: { control: Control<FormValues> }) =>
        useController({
          control,
          name: 'name',
        }),
      {
        initialProps: { control: form1Result.current.control },
      },
    );

    expect(result.current.field.value).toBe('form1-value');

    rerender({ control: form2Result.current.control });
    expect(result.current.field.value).toBe('form2-value');

    rerender({ control: form1Result.current.control });
    expect(result.current.field.value).toBe('form1-value');
  });

  it('write onChange updates to the newly-passed control (#13163)', async () => {
    type FormValues = {
      name: string;
    };

    const { result: form1Result } = renderHook(() =>
      useForm<FormValues>({
        defaultValues: {
          name: '',
        },
      }),
    );

    const { result: form2Result } = renderHook(() =>
      useForm<FormValues>({
        defaultValues: {
          name: '',
        },
      }),
    );

    const { result, rerender } = renderHook(
      ({ control }: { control: Control<FormValues> }) =>
        useController({
          control,
          name: 'name',
        }),
      {
        initialProps: { control: form1Result.current.control },
      },
    );

    await act(async () => {
      result.current.field.onChange('form1-typed');
    });

    await waitFor(() => {
      expect(form1Result.current.getValues('name')).toBe('form1-typed');
    });

    rerender({ control: form2Result.current.control });

    await waitFor(() => {
      expect(result.current.field.value).toBe('');
    });

    await act(async () => {
      result.current.field.onChange('form2-typed');
    });

    await waitFor(() => {
      expect(form2Result.current.getValues('name')).toBe('form2-typed');
    });

    expect(form1Result.current.getValues('name')).toBe('form1-typed');
  });

  it('update isValid when Controller with required rule re-mounts via checkbox toggle', async () => {
    type FormValues = {
      items: { checked: boolean; input: string }[];
    };

    const InputField = ({
      control,
      index,
    }: {
      control: Control<FormValues>;
      index: number;
    }) => (
      <Controller
        control={control}
        rules={{ required: 'Input is required' }}
        name={`items.${index}.input`}
        render={({ field }) => <input placeholder="Enter" {...field} />}
      />
    );

    const App = () => {
      const { control, formState, handleSubmit } = useForm({
        mode: 'all',
        defaultValues: {
          items: [{ checked: false, input: '' }],
        },
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <Controller
            name="items.0.checked"
            control={control}
            render={({ field }) => (
              <>
                <input
                  type="checkbox"
                  checked={field.value}
                  onChange={(e) => field.onChange(e.target.checked)}
                />
                {field.value && <InputField control={control} index={0} />}
              </>
            )}
          />
          <p>{formState.isValid ? 'valid' : 'invalid'}</p>
        </form>
      );
    };

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('valid')).toBeVisible();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox'));
    });

    await waitFor(() => {
      expect(screen.getByText('invalid')).toBeVisible();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox'));
    });

    await waitFor(() => {
      expect(screen.getByText('valid')).toBeVisible();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox'));
    });

    await waitFor(() => {
      expect(screen.getByText('invalid')).toBeVisible();
    });
  });

  it('can register field array property before field array root', () => {
    const Component = () => {
      const { control } = useForm<{
        test: string;
        test1: { test: string }[];
      }>();

      useController({
        name: 'test1.0.test',
        control,
      });

      useController({
        name: 'test1',
        control,
      });

      return null;
    };

    render(<Component />);
  });

  it('update the field value when a parent object is cleared with setValue', async () => {
    function App() {
      const { control, setValue } = useForm<{
        data: { type: string };
      }>();

      const { field } = useController({ control, name: 'data.type' });
      const watched = useWatch({ control, name: 'data.type', exact: false });

      return (
        <div>
          <p>controller:{String(field.value)}</p>
          <p>watch:{String(watched)}</p>
          <button
            type="button"
            onClick={() => setValue('data', { type: 'foo' })}
          >
            set
          </button>
          <button type="button" onClick={() => setValue('data', null as never)}>
            clear
          </button>
        </div>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'set' }));
    await waitFor(() =>
      expect(screen.getByText('controller:foo')).toBeVisible(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'clear' }));

    // The controlled field must reflect the cleared parent object and stay in
    // sync with useWatch, instead of holding on to the stale 'foo' value.
    await waitFor(() =>
      expect(screen.getByText('controller:undefined')).toBeVisible(),
    );
    expect(screen.getByText('watch:undefined')).toBeVisible();
  });

  it('not mutate an externally-owned object passed to a parent field.onChange when a nested field later changes', async () => {
    const preset = { first: 'x' };

    function App() {
      const { control } = useForm<{ name: { first: string } }>({
        defaultValues: { name: { first: '' } },
      });

      const parent = useController({ name: 'name', control });
      const leaf = useController({ name: 'name.first', control });

      return (
        <div>
          <button type="button" onClick={() => parent.field.onChange(preset)}>
            set
          </button>
          <input
            data-testid="leaf"
            value={leaf.field.value}
            onChange={(e) => leaf.field.onChange(e.target.value)}
          />
        </div>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'set' }));
    fireEvent.change(screen.getByTestId('leaf'), { target: { value: 'a' } });

    await waitFor(() => expect(screen.getByTestId('leaf')).toHaveValue('a'));

    expect(preset.first).toBe('x');
  });

  it('submit null instead of undefined for a nested Controller field under a null parent default value (#13674)', async () => {
    const onSubmit = jest.fn();

    function App() {
      const { control, handleSubmit } = useForm<{
        address: { street?: string } | null;
      }>({
        defaultValues: {
          address: null,
        },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Controller
            control={control}
            name="address.street"
            render={({ field }) => (
              <input {...field} value={field.value ?? ''} />
            )}
          />
          <button type="submit">Submit</button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByText('Submit'));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        { address: { street: null } },
        expect.anything(),
      ),
    );
  });

  it.each([
    ['without', {}],
    ['with', { defaultValue: 'prop' }],
  ])(
    'remove an appended field array row on reset %s a Controller defaultValue and shouldUnregister',
    async (_, props) => {
      const onSubmit = jest.fn();

      const App = () => {
        const {
          control,
          reset,
          handleSubmit,
          formState: { isDirty },
        } = useForm({
          defaultValues: { list: [{ name: 'first' }] },
          shouldUnregister: true,
        });
        const { fields, append } = useFieldArray({ control, name: 'list' });

        return (
          <form onSubmit={handleSubmit((data) => onSubmit(data))}>
            {fields.map((item, index) => (
              <Controller
                key={item.id}
                control={control}
                name={`list.${index}.name`}
                {...props}
                render={({ field }) => <input {...field} />}
              />
            ))}
            <p>{isDirty ? 'dirty' : 'pristine'}</p>
            <button type="button" onClick={() => append({ name: 'second' })}>
              append
            </button>
            <button type="button" onClick={() => reset()}>
              reset
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      expect(await screen.findByText('dirty')).toBeVisible();
      expect(screen.getAllByRole('textbox')).toHaveLength(2);

      fireEvent.click(screen.getByRole('button', { name: 'reset' }));

      expect(screen.getAllByRole('textbox')).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({ list: [{ name: 'first' }] }),
      );
    },
  );

  it('submit the values set on a field array of Controllers with shouldUnregister', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const { control, setValue, handleSubmit } = useForm({
        defaultValues: { list: [{ name: 'old' }] },
        shouldUnregister: true,
      });
      const { fields } = useFieldArray({ control, name: 'list' });

      return (
        <form onSubmit={handleSubmit((data) => onSubmit(data))}>
          {fields.map((item, index) => (
            <Controller
              key={item.id}
              control={control}
              name={`list.${index}.name`}
              render={({ field }) => <input {...field} />}
            />
          ))}
          <button
            type="button"
            onClick={() =>
              setValue('list', [{ name: 'new' }, { name: 'second' }])
            }
          >
            set
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'set' }));

    expect(
      screen
        .getAllByRole('textbox')
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['new', 'second']);

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        list: [{ name: 'new' }, { name: 'second' }],
      }),
    );
  });

  it.each([
    ['name', 'name'],
    ['nested name', 'person.name'],
  ] as const)(
    'should keep the form pristine on reset when the %s of an existing field array row comes from the Controller defaultValue',
    async (_, field) => {
      const App = () => {
        const {
          control,
          reset,
          formState: { isDirty },
        } = useForm<{
          list: { name?: string; person?: { name: string } }[];
        }>({
          defaultValues: { list: [{}] },
          shouldUnregister: true,
        });
        const { fields } = useFieldArray({ control, name: 'list' });

        return (
          <>
            {fields.map((item, index) => (
              <Controller
                key={item.id}
                control={control}
                name={`list.${index}.${field}`}
                defaultValue="John"
                render={({ field }) => <input {...field} />}
              />
            ))}
            <p>{isDirty ? 'dirty' : 'pristine'}</p>
            <button type="button" onClick={() => reset()}>
              reset
            </button>
          </>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'reset' }));
      await act(async () => {});

      expect(screen.getByRole('textbox')).toHaveValue('John');
      expect(screen.getByText('pristine')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'Jane' },
      });
      expect(await screen.findByText('dirty')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'John' },
      });
      expect(await screen.findByText('pristine')).toBeVisible();
    },
  );

  it('should not restore the initial field array rows on reset after the default values were reset to an empty array with shouldUnregister', async () => {
    const App = () => {
      const { control, reset } = useForm({
        defaultValues: { list: [{ name: 'first' }] },
        shouldUnregister: true,
      });
      const { fields, append } = useFieldArray({ control, name: 'list' });

      return (
        <>
          {fields.map((item, index) => (
            <Controller
              key={item.id}
              control={control}
              name={`list.${index}.name`}
              render={({ field }) => <input {...field} />}
            />
          ))}
          <button type="button" onClick={() => reset({ list: [] })}>
            clear
          </button>
          <button type="button" onClick={() => append({ name: 'new' })}>
            append
          </button>
          <button type="button" onClick={() => reset()}>
            reset
          </button>
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'clear' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    expect(screen.getByRole('textbox')).toHaveValue('new');

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    await act(async () => {});
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('should keep defaultValues, isDirty, and reset() intact with shouldUnregister, values, and keepDefaultValues', () => {
    let form!: UseFormReturn<{ a?: string }>;

    const App = () => {
      form = useForm<{ a?: string }>({
        defaultValues: { a: 'orig' },
        values: { a: 'edited' },
        resetOptions: { keepDefaultValues: true },
        shouldUnregister: true,
      });
      void form.formState.isDirty;
      void form.formState.defaultValues;

      return (
        <Controller
          control={form.control}
          name="a"
          render={({ field }) => (
            <input value={field.value ?? ''} onChange={field.onChange} />
          )}
        />
      );
    };

    render(<App />);

    expect(form.formState.defaultValues?.a).toBe('orig');
    expect(form.formState.isDirty).toBe(true);

    act(() => form.reset());

    expect(form.getValues('a')).toBe('orig');
  });

  it('should keep defaultValues and isDirty intact when a Controller mounts after useForm effects with shouldUnregister, values, and keepDefaultValues', () => {
    let form!: UseFormReturn<{ a?: string }>;

    const App = ({ show }: { show: boolean }) => {
      form = useForm<{ a?: string }>({
        defaultValues: { a: 'orig' },
        values: { a: 'edited' },
        resetOptions: { keepDefaultValues: true },
        shouldUnregister: true,
      });
      void form.formState.isDirty;
      void form.formState.defaultValues;

      return show ? (
        <Controller
          control={form.control}
          name="a"
          render={({ field }) => (
            <input value={field.value ?? ''} onChange={field.onChange} />
          )}
        />
      ) : null;
    };

    const { rerender } = render(<App show={false} />);
    expect(form.formState.defaultValues?.a).toBe('orig');
    expect(form.formState.isDirty).toBe(true);

    rerender(<App show={true} />);

    expect(form.formState.defaultValues?.a).toBe('orig');
    expect(form.formState.isDirty).toBe(true);

    act(() => form.reset());

    expect(form.getValues('a')).toBe('orig');
  });

  it('should keep defaultValues and isDirty intact with Controller-level shouldUnregister, values, and keepDefaultValues', () => {
    let form!: UseFormReturn<{ a?: string }>;

    const App = () => {
      form = useForm<{ a?: string }>({
        defaultValues: { a: 'orig' },
        values: { a: 'edited' },
        resetOptions: { keepDefaultValues: true },
      });
      void form.formState.isDirty;
      void form.formState.defaultValues;

      return (
        <Controller
          control={form.control}
          name="a"
          shouldUnregister
          render={({ field }) => (
            <input value={field.value ?? ''} onChange={field.onChange} />
          )}
        />
      );
    };

    render(<App />);

    expect(form.formState.defaultValues?.a).toBe('orig');
    expect(form.formState.isDirty).toBe(true);

    act(() => form.reset());

    expect(form.getValues('a')).toBe('orig');
  });

  it('should preserve an own undefined value set via setValue when a Controller mounts with shouldUnregister', () => {
    let form!: UseFormReturn<{ a?: string }>;
    const renderedValues: unknown[] = [];

    const App = ({ show }: { show: boolean }) => {
      form = useForm<{ a?: string }>({
        defaultValues: { a: 'orig' },
        shouldUnregister: true,
      });

      return show ? (
        <Controller
          control={form.control}
          name="a"
          render={({ field }) => {
            renderedValues.push(field.value);
            return (
              <input value={field.value ?? ''} onChange={field.onChange} />
            );
          }}
        />
      ) : null;
    };

    const { rerender } = render(<App show={false} />);
    act(() => {
      form.setValue('a', 'temp');
      form.setValue('a', undefined);
    });

    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();

    rerender(<App show={true} />);

    expect(renderedValues[0]).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();
  });

  it('should preserve an own undefined value set via reset with keepDefaultValues when a Controller mounts with shouldUnregister', () => {
    let form!: UseFormReturn<{ a?: string }>;
    const renderedValues: unknown[] = [];

    const App = ({ show }: { show: boolean }) => {
      form = useForm<{ a?: string }>({
        defaultValues: { a: 'orig' },
        shouldUnregister: true,
      });

      return show ? (
        <Controller
          control={form.control}
          name="a"
          render={({ field }) => {
            renderedValues.push(field.value);
            return (
              <input value={field.value ?? ''} onChange={field.onChange} />
            );
          }}
        />
      ) : null;
    };

    const { rerender } = render(<App show={false} />);
    act(() => form.reset({ a: undefined }, { keepDefaultValues: true }));

    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();

    rerender(<App show={true} />);

    expect(renderedValues[0]).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();
  });

  it('should preserve an own undefined value when a Controller with local shouldUnregister mounts', () => {
    let form!: UseFormReturn<{ a?: string }>;
    const renderedValues: unknown[] = [];

    const App = ({ show }: { show: boolean }) => {
      form = useForm<{ a?: string }>({ defaultValues: { a: 'orig' } });

      return show ? (
        <Controller
          control={form.control}
          name="a"
          shouldUnregister
          render={({ field }) => {
            renderedValues.push(field.value);
            return (
              <input value={field.value ?? ''} onChange={field.onChange} />
            );
          }}
        />
      ) : null;
    };

    const { rerender } = render(<App show={false} />);
    act(() => form.setValue('a', undefined));

    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();

    rerender(<App show={true} />);

    expect(renderedValues[0]).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();
  });

  it('should preserve an own undefined value and dirty/watch behavior on non-Controller register()', async () => {
    const onWatch = jest.fn();
    let form!: UseFormReturn<{ a?: string }>;

    const App = () => {
      form = useForm<{ a?: string }>({
        defaultValues: { a: 'orig' },
        shouldUnregister: true,
      });
      void form.formState.isDirty;
      form.watch('a');

      useEffect(() => {
        const subscription = form.watch(onWatch);
        return () => subscription.unsubscribe();
      }, []);

      return null;
    };

    render(<App />);

    act(() => {
      form.setValue('a', 'temp', { shouldDirty: true });
      form.setValue('a', undefined, { shouldDirty: true });
    });

    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();
    expect(form.formState.isDirty).toBe(true);

    onWatch.mockClear();

    act(() => {
      form.register('a');
    });
    await act(async () => {});

    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      true,
    );
    expect(form.getValues().a).toBeUndefined();
    expect(form.watch('a')).toBeUndefined();
    expect(form.formState.isDirty).toBe(true);
    expect(onWatch).not.toHaveBeenCalled();

    act(() => form.setValue('a', 'next', { shouldDirty: true }));
    expect(onWatch).toHaveBeenCalledWith(
      { a: 'next' },
      expect.objectContaining({ name: 'a' }),
    );
    expect(form.getValues('a')).toBe('next');
    expect(form.formState.isDirty).toBe(true);

    act(() => form.setValue('a', 'orig', { shouldDirty: true }));
    expect(form.formState.isDirty).toBe(false);
  });

  it('should populate defaultValues and clear isDirty on non-Controller register() when key is absent', async () => {
    let form!: UseFormReturn<{ a?: string }>;

    const App = () => {
      form = useForm<{ a?: string }>({
        defaultValues: { a: 'orig' },
        shouldUnregister: true,
      });
      void form.formState.isDirty;

      return null;
    };

    render(<App />);

    act(() => {
      form.setValue('a', 'temp', { shouldDirty: true });
      form.unregister('a');
    });

    expect(Object.prototype.hasOwnProperty.call(form.getValues(), 'a')).toBe(
      false,
    );
    expect(form.formState.isDirty).toBe(true);

    act(() => {
      form.register('a');
    });
    await act(async () => {});

    expect(form.getValues('a')).toBe('orig');
    expect(form.formState.isDirty).toBe(false);
  });
});
