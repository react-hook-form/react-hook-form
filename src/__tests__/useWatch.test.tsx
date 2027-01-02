import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

import { Controller } from '../controller';
import type {
  Control,
  UseFieldArrayReturn,
  UseFormRegister,
  UseFormReturn,
} from '../types';
import { useController } from '../useController';
import { useFieldArray } from '../useFieldArray';
import { useForm } from '../useForm';
import { FormProvider, useFormContext } from '../useFormContext';
import { useWatch } from '../useWatch';
import noop from '../utils/noop';
import { Watch } from '../watch';

let i = 0;

jest.mock('../logic/generateId', () => () => String(i++));

// Activity is a React 19.2+ API. Only run Activity-dependent tests when the
// installed React actually provides it.
const Activity = (React as unknown as { Activity?: unknown })
  .Activity as React.ComponentType<{
  mode: 'hidden' | 'visible';
  children?: React.ReactNode;
}>;
const itWithActivity = Activity ? it : it.skip;

describe('useWatch', () => {
  beforeEach(() => {
    i = 0;
  });

  it('return default value in useForm', () => {
    let method;
    let watched;
    const Component = () => {
      method = useForm<{ test: string }>({ defaultValues: { test: 'test' } });
      watched = useWatch({ control: method.control });
      return <div />;
    };
    render(<Component />);

    expect(watched).toEqual({ test: 'test' });
  });

  it('return default value in useWatch', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string }>({
        defaultValues: {
          test: 'test',
        },
      });
      return useWatch({
        control,
        name: 'test',
      });
    });

    expect(result.current).toEqual('test');
  });

  it('return default value for single input', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string; test1: string }>({
        defaultValues: {
          test: 'test',
          test1: 'test1',
        },
      });
      return useWatch({
        control,
        name: 'test',
      });
    });

    expect(result.current).toEqual('test');
  });

  it('return default values for array of inputs', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string; test1: string }>({
        defaultValues: {
          test: 'test',
          test1: 'test1',
        },
      });
      return useWatch({
        control,
        name: ['test', 'test1'],
      });
    });

    expect(result.current).toEqual(['test', 'test1']);
  });

  it('return own default value for single input', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string; test1: string }>({});
      return useWatch({
        control,
        name: 'test',
        defaultValue: 'test',
      });
    });

    expect(result.current).toEqual('test');
  });

  it('prefer the form default value over its own default value for single input', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string }>({
        defaultValues: {
          test: 'form default',
        },
      });
      return useWatch({
        control,
        name: 'test',
        defaultValue: 'inline fallback',
      });
    });

    expect(result.current).toEqual('form default');
  });

  it('return own default value for array of inputs', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string; test1: string }>({});
      return useWatch({
        control,
        name: ['test', 'test1'],
        defaultValue: {
          test: 'test',
          test1: 'test1',
        },
      });
    });

    expect(result.current).toEqual(['test', 'test1']);
  });

  it('prefer the form default values over its own default value for array of inputs', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string; test1: string }>({
        defaultValues: {
          test: 'form default',
          test1: 'form default1',
        },
      });
      return useWatch({
        control,
        name: ['test', 'test1'],
        defaultValue: {
          test: 'inline fallback',
        },
      });
    });

    expect(result.current).toEqual(['form default', 'form default1']);
  });

  it('keep its own default value for array of inputs after a value change', async () => {
    const Form = () => {
      const { control, setValue } = useForm<{ test: string; test1: string }>(
        {},
      );
      const [test, test1] = useWatch({
        control,
        name: ['test', 'test1'],
        defaultValue: {
          test: 'test',
          test1: 'test1',
        },
      });

      React.useEffect(() => {
        setValue('test', 'changed');
      }, [setValue]);

      return <>{`${test},${test1}`}</>;
    };

    render(<Form />);

    await waitFor(() => {
      screen.getByText('changed,test1');
    });
  });

  it('return default value when name is undefined', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string; test1: string }>({
        defaultValues: {
          test: 'test',
          test1: 'test1',
        },
      });
      return useWatch({
        control,
      });
    });

    expect(result.current).toEqual({ test: 'test', test1: 'test1' });
  });

  it('return empty array when watch array fields', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string }>();
      return useWatch({
        control,
        name: ['test'],
      });
    });

    expect(result.current).toEqual([undefined]);
  });

  it('return undefined', () => {
    const { result } = renderHook(() => {
      const { control } = useForm<{ test: string }>();
      return useWatch({
        control,
        name: 'test',
      });
    });

    expect(result.current).toBeUndefined();
  });

  it('render with FormProvider', () => {
    const Provider = ({ children }: { children: React.ReactNode }) => {
      const methods = useForm<{ test: string }>();
      return <FormProvider {...methods}>{children}</FormProvider>;
    };
    expect(() =>
      renderHook(() => useWatch({ name: 'test' }), {
        wrapper: Provider,
      }),
    ).not.toThrow();
  });

  it('remove input with shouldUnregister: true and deeply nested', async () => {
    type FormValue = {
      test: string;
    };

    let submitData = {};

    const Child = ({
      control,
      register,
    }: {
      register: UseFormRegister<FormValue>;
      control: Control<FormValue>;
    }) => {
      const show = useWatch({
        control,
        name: 'test',
      });

      return <>{show && show !== 'test' && <input {...register('test')} />}</>;
    };

    const Component = () => {
      const { register, control, handleSubmit } = useForm<FormValue>({
        defaultValues: {
          test: 'bill',
        },
        shouldUnregister: true,
      });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            submitData = data;
          })}
        >
          <Child control={control} register={register} />
          <button>submit</button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'test' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(submitData).toEqual({});
  });

  it('return the value of an input registered again with shouldUnregister: true', () => {
    type FormValue = {
      test: string;
    };

    const Watcher = ({ control }: { control: Control<FormValue> }) => {
      const test = useWatch({
        control,
        name: 'test',
      });

      return <p>{test === undefined ? 'undefined' : test}</p>;
    };

    const Component = () => {
      const { register, control } = useForm<FormValue>({
        defaultValues: {
          test: 'bill',
        },
        shouldUnregister: true,
      });
      const [show, setShow] = React.useState(true);

      return (
        <form>
          {show && <input {...register('test')} />}
          <Watcher control={control} />
          <button type="button" onClick={() => setShow(!show)}>
            toggle
          </button>
        </form>
      );
    };

    render(<Component />);

    expect(screen.getByText('bill')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByText('undefined')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByText('bill')).toBeVisible();
  });

  it('return the same as watch for a field without an input and shouldUnregister: true', () => {
    function App() {
      const { register, control, watch } = useForm({
        defaultValues: { color: 'red', size: 'small' },
        shouldUnregister: true,
      });
      const watched = watch('size');
      const size = useWatch({ control, name: 'size' });

      return (
        <>
          <input {...register('color')} />
          <p>{`${watched}, ${size}`}</p>
        </>
      );
    }

    const { rerender } = render(<App />);
    expect(screen.getByRole('paragraph')).toHaveTextContent(
      'undefined, undefined',
    );

    rerender(<App />);
    expect(screen.getByRole('paragraph')).toHaveTextContent(
      'undefined, undefined',
    );
  });

  it('return defaultValue with shouldUnregister set to true and keepDefaultValues', () => {
    const output: unknown[] = [];

    function App() {
      const { register, reset, control } = useForm({
        defaultValues: { test: 'test' },
        shouldUnregister: true,
      });
      const inputs = useWatch({ control });

      output.push(inputs);

      return (
        <form>
          <input {...register('test')} />
          <button
            type="button"
            onClick={() => reset(undefined, { keepDefaultValues: true })}
          >
            Reset
          </button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'test' },
    });

    fireEvent.click(screen.getByRole('button'));

    expect(output).toEqual([
      { test: 'test' },
      { test: 'test' },
      { test: 'test' },
      { test: 'test' },
      { test: 'test' },
      { test: 'test' },
    ]);
  });

  it('subscribe to exact input change', () => {
    const App = () => {
      const { control, register } = useForm();
      const value = useWatch({
        name: 'test',
        control,
        exact: true,
        defaultValue: 'test',
      });

      return (
        <div>
          <input {...register('test.0.data')} />
          <p>{value}</p>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '1234',
      },
    });

    expect(screen.getByText('test')).toBeVisible();
  });

  it('return root object subscription', () => {
    function App() {
      const { register, control } = useForm({
        defaultValues: { field: { firstName: 'value' } },
      });
      const field = useWatch({ control, name: 'field' });

      return (
        <div>
          <form>
            <input {...register('field.firstName')} placeholder="First Name" />
            <p>{field.firstName}</p>
          </form>
        </div>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '123',
      },
    });

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '234',
      },
    });

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '345',
      },
    });

    expect(screen.getByText('345')).toBeVisible();
  });

  it('avoid triggering extra callbacks', () => {
    const onChange = jest.fn();
    type FormInputs = {
      firstName: string;
    };

    const App = () => {
      const {
        register,
        formState: { errors },
        clearErrors,
        watch,
      } = useForm<FormInputs>();

      React.useEffect(() => {
        const unsubscribe = watch(onChange)?.unsubscribe;
        return () => unsubscribe?.();
      }, [watch]);

      return (
        <form>
          <label>First Name</label>
          <input type="text" {...register('firstName', { required: true })} />
          {errors.firstName && <p>This Field is Required</p>}

          <button type="button" onClick={() => clearErrors('firstName')}>
            Clear First Name Errors
          </button>
          <button type="button" onClick={() => clearErrors()}>
            Clear All Errors
          </button>
          <input type="submit" />
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByText('Clear All Errors'));
    expect(onChange).toHaveBeenCalledTimes(0);
  });

  describe('when disabled prop is used', () => {
    it('be able to disabled subscription and started with true', async () => {
      type FormValues = {
        test: string;
      };

      const ChildComponent = ({
        control,
      }: {
        control: Control<FormValues>;
      }) => {
        const [disabled, setDisabled] = React.useState(true);
        const test = useWatch({
          control,
          name: 'test',
          disabled,
        });

        return (
          <div>
            <p>{test}</p>
            <button
              onClick={() => {
                setDisabled(!disabled);
              }}
              type={'button'}
            >
              toggle
            </button>
          </div>
        );
      };

      const App = () => {
        const { register, control } = useForm<FormValues>({
          defaultValues: {
            test: 'test',
          },
        });

        return (
          <div>
            <input {...register('test')} />
            <ChildComponent control={control} />
          </div>
        );
      };

      render(<App />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: 'what',
        },
      });

      expect(screen.getByText('test')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: 'what12345',
        },
      });

      expect(screen.getByText('what12345')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: '12345',
        },
      });

      expect(screen.getByText('what12345')).toBeVisible();
    });

    it('be able to toggle the subscription and started with false', async () => {
      type FormValues = {
        test: string;
      };

      const ChildComponent = ({
        control,
      }: {
        control: Control<FormValues>;
      }) => {
        const [disabled, setDisabled] = React.useState(false);
        const test = useWatch({
          control,
          name: 'test',
          disabled,
        });

        return (
          <div>
            <p>{test}</p>
            <button
              onClick={() => {
                setDisabled(!disabled);
              }}
              type={'button'}
            >
              toggle
            </button>
          </div>
        );
      };

      const WatchApp = () => {
        const { register, control } = useForm<FormValues>({
          defaultValues: {
            test: 'test',
          },
        });

        return (
          <div>
            <input {...register('test')} />
            <ChildComponent control={control} />
          </div>
        );
      };

      render(<WatchApp />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: 'what',
        },
      });

      expect(screen.getByText('what')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: 'what12345',
        },
      });

      expect(screen.getByText('what')).toBeVisible();
    });
  });

  describe('update', () => {
    it('partial re-render', async () => {
      type FormInputs = {
        child: string;
        parent: string;
      };

      let childCount = 0;
      const Child = ({
        register,
        control,
      }: Pick<UseFormReturn<FormInputs>, 'register' | 'control'>) => {
        useWatch({ name: 'child', control });
        childCount++;
        return <input {...register('child')} />;
      };

      let parentCount = 0;
      const Parent = () => {
        const {
          register,
          handleSubmit,
          control,
          formState: { errors },
        } = useForm<FormInputs>();
        parentCount++;
        return (
          <form onSubmit={handleSubmit(noop)}>
            <>
              <input {...register('parent')} />
              <Child register={register} control={control} />
              <p>{String(errors?.parent)}</p>
              <button>submit</button>
            </>
          </form>
        );
      };

      render(<Parent />);

      const childInput = screen.getAllByRole('textbox')[1];

      fireEvent.input(childInput, {
        target: { value: 'test' },
      });

      expect(parentCount).toBe(2);
      expect(childCount).toBe(3);

      parentCount = 0;
      childCount = 0;

      fireEvent.submit(screen.getByRole('button', { name: /submit/i }));

      await waitFor(() => expect(parentCount).toBe(1));
      expect(childCount).toBe(1);

      parentCount = 0;
      childCount = 0;

      fireEvent.input(childInput, { target: { value: 'test1' } });

      expect(parentCount).toBe(0);
      expect(childCount).toBe(1);
    });

    it('partial re-render with array name and exact option', async () => {
      type FormInputs = {
        child: string;
        childSecond: string;
        parent: string;
      };

      let childCount = 0;
      let childSecondCount = 0;
      const Child = ({
        register,
        control,
      }: Pick<UseFormReturn<FormInputs>, 'register' | 'control'>) => {
        useWatch({ name: ['childSecond'], control });
        childCount++;
        return <input {...register('child')} />;
      };

      const ChildSecond = ({
        register,
        control,
      }: Pick<UseFormReturn<FormInputs>, 'register' | 'control'>) => {
        useWatch({ name: ['childSecond'], control, exact: true });
        childSecondCount++;
        return <input {...register('childSecond')} />;
      };

      let parentCount = 0;
      const Parent = () => {
        const {
          register,
          handleSubmit,
          control,
          formState: { errors },
        } = useForm<FormInputs>();
        parentCount++;
        return (
          <form onSubmit={handleSubmit(noop)}>
            <>
              <input {...register('parent')} />
              <Child register={register} control={control} />
              <ChildSecond register={register} control={control} />
              <p>{String(errors.parent)}</p>
              <button>submit</button>
            </>
          </form>
        );
      };

      render(<Parent />);

      const childInput = screen.getAllByRole('textbox')[1];
      const childSecondInput = screen.getAllByRole('textbox')[2];

      fireEvent.input(childInput, {
        target: { value: 'test' },
      });

      expect(parentCount).toBe(2);
      expect(childCount).toBe(3);
      expect(childSecondCount).toBe(2);

      parentCount = 0;
      childCount = 0;
      childSecondCount = 0;

      fireEvent.submit(screen.getByRole('button', { name: /submit/i }));

      await waitFor(() => expect(parentCount).toBe(1));
      expect(childCount).toBe(1);
      expect(childSecondCount).toBe(1);

      parentCount = 0;
      childCount = 0;
      childSecondCount = 0;

      fireEvent.input(childInput, { target: { value: 'test1' } });

      expect(parentCount).toBe(0);
      expect(childCount).toBe(1);
      expect(childSecondCount).toBe(0);

      parentCount = 0;
      childCount = 0;
      childSecondCount = 0;

      fireEvent.input(childSecondInput, { target: { value: 'test2' } });

      expect(parentCount).toBe(0);
      expect(childCount).toBe(1);
      expect(childSecondCount).toBe(1);
    });

    it('not re-render useWatch when submit does not change watched values', async () => {
      type FormInputs = {
        firstName: string;
      };

      let watchCount = 0;
      let isSubmitted = false;
      const FirstNameWatched = ({
        control,
      }: Pick<UseFormReturn<FormInputs>, 'control'>) => {
        useWatch({ name: ['firstName'], control, exact: true });
        watchCount++;
        return null;
      };

      const Parent = () => {
        const { register, control, handleSubmit } = useForm<FormInputs>();
        return (
          <form
            onSubmit={handleSubmit(() => {
              isSubmitted = true;
            })}
          >
            <input {...register('firstName')} />
            <FirstNameWatched control={control} />
            <button>submit</button>
          </form>
        );
      };

      render(<Parent />);

      fireEvent.input(screen.getByRole('textbox'), {
        target: { value: 'test' },
      });

      watchCount = 0;

      fireEvent.submit(screen.getByRole('button', { name: /submit/i }));

      await waitFor(() => expect(isSubmitted).toBe(true));
      expect(watchCount).toBe(0);
    });

    it('only subscribe change at useWatch level instead of useForm', () => {
      type FormValues = {
        test: string;
        test1: string;
        test2: string;
      };

      let parentRenderCount = 0;
      let childRenderCount = 0;

      const Test = ({ control }: { control: Control<FormValues> }) => {
        useWatch({
          control,
        });

        childRenderCount++;

        return <div>test</div>;
      };

      const Component = () => {
        const { control, register } = useForm<FormValues>();

        parentRenderCount++;

        return (
          <div>
            <Test control={control} />
            <input {...register('test')} />
            <input {...register('test1')} />
            <input {...register('test2')} />
          </div>
        );
      };

      render(<Component />);

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: {
          value: '1234',
        },
      });

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: {
          value: '1234',
        },
      });

      fireEvent.change(screen.getAllByRole('textbox')[2], {
        target: {
          value: '1234',
        },
      });

      expect(parentRenderCount).toEqual(2);
      expect(childRenderCount).toEqual(5);
    });

    it("not re-render external component when field name don't match", async () => {
      type FormInputs = { test1: string; test2: string };

      const Child = ({ control }: { control: Control<FormInputs> }) => {
        useWatch({ name: 'test2', control });

        return <div />;
      };

      const Parent = () => {
        const { register, control } = useForm<FormInputs>();
        useWatch({ name: 'test1', control });

        return (
          <form>
            <input {...register('test1')} />
            <input {...register('test2')} />
            <Child control={control} />
          </form>
        );
      };

      render(<Parent />);

      fireEvent.input(screen.getAllByRole('textbox')[1], {
        target: {
          name: 'test2',
          value: 'value',
        },
      });
    });

    it('not throw error when null or undefined is set', () => {
      const watchedValue: Record<string, any> = {};
      const Component = () => {
        const { register, control } = useForm<{
          test: string;
          test1: string;
        }>();

        register('test');
        register('test1');

        watchedValue['test'] = useWatch({ name: 'test', control });
        watchedValue['test1'] = useWatch({ name: 'test1', control });

        return <div />;
      };

      render(<Component />);

      expect(watchedValue).toEqual({ test: undefined, test1: undefined });
    });

    it('return undefined when input gets unregistered', async () => {
      const Component = () => {
        const { register, control, unregister } = useForm<{ test: number }>();
        const [show, setShow] = React.useState(true);
        const data: any = useWatch({ name: 'test', control });

        return (
          <>
            {show && <input {...register('test')} />}
            <span>{data}</span>
            <button
              type="button"
              onClick={() => {
                unregister('test');
                setShow(false);
              }}
            >
              hide
            </button>
          </>
        );
      };

      render(<Component />);

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: 'test',
        },
      });

      expect(screen.getByText('test')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(screen.queryByText('test')).not.toBeInTheDocument();
    });

    it('return undefined when input get unregistered', () => {
      type FormValues = {
        test: string;
      };

      const Test = ({ control }: { control: Control<FormValues> }) => {
        const value = useWatch({
          control,
          name: 'test',
        });

        return <div>{value === undefined ? 'yes' : 'no'}</div>;
      };

      const Component = () => {
        const { register, control, unregister } = useForm<FormValues>({
          defaultValues: {
            test: 'test',
          },
        });

        React.useEffect(() => {
          register('test');
        }, [register]);

        return (
          <>
            <Test control={control} />
            <button onClick={() => unregister('test')}>unregister</button>
          </>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button'));

      expect(screen.getByText('yes')).toBeVisible();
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
        ({ fieldName }: { fieldName: 'field1' | 'field2' }) => {
          const watchedValue = useWatch({
            control: formResult.current.control,
            name: fieldName,
          });
          return watchedValue;
        },
        {
          initialProps: { fieldName: 'field1' },
        },
      );

      expect(result.current).toBe('value1');

      rerender({ fieldName: 'field2' });
      expect(result.current).toBe('value2');

      rerender({ fieldName: 'field1' });
      expect(result.current).toBe('value1');
    });

    it('return the defaultValue passed with the new name or control', () => {
      type FormValues = {
        field1: string;
        field2: string;
      };

      const { result: form1Result } = renderHook(() => useForm<FormValues>());
      const { result: form2Result } = renderHook(() => useForm<FormValues>());

      const { result, rerender } = renderHook(
        ({
          control,
          name,
          defaultValue,
        }: {
          control: Control<FormValues>;
          name: 'field1' | 'field2';
          defaultValue: string;
        }) => useWatch({ control, name, defaultValue }),
        {
          initialProps: {
            control: form1Result.current.control,
            name: 'field1',
            defaultValue: 'field1 default',
          },
        },
      );

      expect(result.current).toBe('field1 default');

      rerender({
        control: form1Result.current.control,
        name: 'field2',
        defaultValue: 'field2 default',
      });
      expect(result.current).toBe('field2 default');

      rerender({
        control: form2Result.current.control,
        name: 'field2',
        defaultValue: 'form2 default',
      });
      expect(result.current).toBe('form2 default');
    });

    it('return the new name defaultValue when re-enabled after the name changed while disabled', () => {
      type FormValues = {
        field1: string;
        field2: string;
      };

      const { result: formResult } = renderHook(() => useForm<FormValues>());

      const { result, rerender } = renderHook(
        ({
          name,
          defaultValue,
          disabled,
        }: {
          name: 'field1' | 'field2';
          defaultValue: string;
          disabled: boolean;
        }) =>
          useWatch({
            control: formResult.current.control,
            name,
            defaultValue,
            disabled,
          }),
        {
          initialProps: {
            name: 'field1',
            defaultValue: 'field1 default',
            disabled: false,
          },
        },
      );

      expect(result.current).toBe('field1 default');

      rerender({
        name: 'field1',
        defaultValue: 'field1 default',
        disabled: true,
      });
      rerender({
        name: 'field2',
        defaultValue: 'field2 default',
        disabled: true,
      });
      rerender({
        name: 'field2',
        defaultValue: 'field2 default',
        disabled: false,
      });
      expect(result.current).toBe('field2 default');
    });

    it('reads the new field when re-enabled after changing name and disabling together', () => {
      const { result, rerender } = renderHook(
        ({ name, disabled }: { name: 'home' | 'work'; disabled: boolean }) => {
          const { control } = useForm({
            defaultValues: { home: 'London', work: 'Paris' },
          });
          return useWatch({ control, name, disabled });
        },
        { initialProps: { name: 'home', disabled: false } },
      );

      rerender({ name: 'work', disabled: true });
      expect(result.current).toBe('London');

      rerender({ name: 'work', disabled: false });
      expect(result.current).toBe('Paris');
    });

    it('return the new field value synchronously on the same render even when that value is null', () => {
      type FormValues = {
        a: string;
        c: string | null;
      };

      const { result: formResult } = renderHook(() =>
        useForm<FormValues>({
          defaultValues: {
            a: 'x',
            c: null,
          },
        }),
      );

      const renders: (string | null)[] = [];

      const Test = ({ name }: { name: 'a' | 'c' }) => {
        const value = useWatch({
          control: formResult.current.control,
          name,
        });
        renders.push(value);
        return null;
      };

      const { rerender } = render(<Test name="a" />);
      rerender(<Test name="c" />);

      // The render triggered directly by the name change must already
      // reflect the new field's value (null), not the previous field's
      // stale value ('x').
      expect(renders[1]).toBe(null);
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
          useWatch({
            control,
            name: 'name',
          }),
        {
          initialProps: { control: form1Result.current.control },
        },
      );

      expect(result.current).toBe('form1-value');

      rerender({ control: form2Result.current.control });
      expect(result.current).toBe('form2-value');

      rerender({ control: form1Result.current.control });
      expect(result.current).toBe('form1-value');
    });

    itWithActivity(
      'should update a watched parent object after a nested change while its Activity subtree was hidden',
      () => {
        type FormValues = {
          steps: { image: { uri: string } }[];
        };

        const ActivityContent = React.memo(function ActivityContent({
          control,
        }: {
          control: Control<FormValues>;
        }) {
          const steps = useWatch({ control, name: 'steps' });

          return <span data-testid="watched-steps">{steps[0].image.uri}</span>;
        });

        const Component = () => {
          const { control } = useForm<FormValues>({
            defaultValues: {
              steps: [{ image: { uri: 'initial' } }],
            },
          });
          const [isMounted, setIsMounted] = React.useState(false);
          const [mode, setMode] = React.useState<'hidden' | 'visible'>(
            'visible',
          );

          return (
            <>
              <button type="button" onClick={() => setIsMounted(true)}>
                Mount
              </button>
              <button type="button" onClick={() => setMode('hidden')}>
                Hide
              </button>
              <Controller
                control={control}
                name="steps.0.image.uri"
                render={({ field }) => (
                  <button
                    type="button"
                    onClick={() => field.onChange('updated')}
                  >
                    Update
                  </button>
                )}
              />
              <button type="button" onClick={() => setMode('visible')}>
                Show
              </button>
              {isMounted && (
                <Activity mode={mode}>
                  <ActivityContent control={control} />
                </Activity>
              )}
            </>
          );
        };

        render(<Component />);

        fireEvent.click(screen.getByRole('button', { name: 'Mount' }));

        expect(screen.getByTestId('watched-steps')).toHaveTextContent(
          'initial',
        );

        fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
        fireEvent.click(screen.getByRole('button', { name: 'Update' }));
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByTestId('watched-steps')).toHaveTextContent(
          'updated',
        );
      },
    );
  });

  describe('fieldArray', () => {
    it('watch correct input update with single field array input', () => {
      const inputValues: string[] = [];

      type FormValues = {
        labels: {
          displayName: string;
          internalName: string;
        }[];
      };

      function Item({
        control,
        register,
        itemIndex,
        remove,
      }: {
        control: Control<FormValues>;
        register: UseFormReturn<FormValues>['register'];
        remove: UseFieldArrayReturn['remove'];
        itemIndex: number;
      }) {
        const actualValue = useWatch({
          control,
          name: `labels.${itemIndex}.displayName` as const,
        });
        inputValues.push(actualValue);

        return (
          <div>
            <input
              {...register(`labels.${itemIndex}.displayName` as const)}
              defaultValue={actualValue}
            />
            <button type="button" onClick={() => remove(itemIndex)}>
              Remove
            </button>
          </div>
        );
      }

      const Component = () => {
        const { control, register } = useForm<FormValues>({
          defaultValues: {
            labels: [
              {
                displayName: 'Type',
                internalName: 'type',
              },
              {
                displayName: 'Number',
                internalName: 'number',
              },
              {
                displayName: 'Totals',
                internalName: 'totals',
              },
            ],
          },
        });

        const { fields, remove } = useFieldArray({
          control,
          name: 'labels',
        });

        return (
          <form>
            {fields.map((item, itemIndex) => (
              <Item
                key={item.id}
                control={control}
                register={register}
                itemIndex={itemIndex}
                remove={remove}
              />
            ))}
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getAllByRole('button')[1]);

      expect(inputValues).toEqual([
        'Type',
        'Number',
        'Totals',
        'Type',
        'Number',
        'Totals',
        'Type',
        'Totals',
      ]);
    });

    it('return shallow merged watch values', () => {
      const watchedValue: unknown[] = [];

      function App() {
        const methods = useForm({
          defaultValues: {
            name: 'foo',
            arr: [],
          },
          mode: 'onSubmit',
          reValidateMode: 'onChange',
          criteriaMode: 'all',
          shouldUnregister: false,
        });

        return (
          <FormProvider {...methods}>
            <input {...methods.register('name')} placeholder="First Name" />
            <Preview />
            <FieldArray />
            <input type="submit" />
          </FormProvider>
        );
      }

      function Preview() {
        const form = useWatch({});
        watchedValue.push(form);

        return null;
      }

      function FieldArray() {
        useFieldArray({
          name: 'arr',
          shouldUnregister: false,
        });

        return null;
      }

      render(<App />);

      expect(watchedValue).toEqual([
        {
          arr: [],
          name: 'foo',
        },
        {
          arr: [],
          name: 'foo',
        },
      ]);
    });
  });

  describe('fieldArray with shouldUnregister true', () => {
    it('watch correct input update with single field array input', async () => {
      const watchData: unknown[] = [];

      type Unpacked<T> = T extends (infer U)[] ? U : T;

      type FormValues = {
        items: { prop: string }[];
      };

      function App() {
        const rhfProps = useForm<FormValues>({
          defaultValues: {
            items: [{ prop: 'test' }, { prop: 'test1' }],
          },
          shouldUnregister: true,
        });
        const { control } = rhfProps;

        const { fields, insert, remove } = useFieldArray({
          control,
          name: 'items',
        });

        return (
          <form>
            {fields.map((item, index) => {
              return (
                <div key={item.id}>
                  <Child control={control} index={index} itemDefault={item} />
                  <button
                    type="button"
                    onClick={() => {
                      insert(index + 1, { prop: 'ShouldBeTHere' });
                    }}
                  >
                    insert
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      remove(index);
                    }}
                  >
                    remove
                  </button>
                </div>
              );
            })}
            <Watcher itemsDefault={fields} control={control} />
            <input type="submit" />
          </form>
        );
      }

      function Watcher({
        itemsDefault,
        control,
      }: {
        itemsDefault: FormValues['items'];
        control: Control<FormValues>;
      }) {
        const useWatchedItems = useWatch({
          name: 'items',
          control,
          defaultValue: itemsDefault,
        });

        watchData.push(JSON.parse(JSON.stringify(useWatchedItems)));

        return (
          <div>
            {useWatchedItems.map((item, index) => {
              return (
                <p key={index}>
                  Value {index}: {item.prop}
                </p>
              );
            })}
          </div>
        );
      }

      function Child({
        index,
        itemDefault,
        control,
      }: {
        index: number;
        itemDefault: Unpacked<FormValues['items']>;
        control: Control<FormValues>;
      }) {
        const { field } = useController({
          name: `items.${index}.prop` as const,
          control,
          defaultValue: itemDefault.prop,
        });

        return <input {...field} />;
      }

      render(<App />);

      expect(screen.getByText('Value 0: test')).toBeVisible();
      expect(screen.getByText('Value 1: test1')).toBeVisible();
      expect(
        screen.queryByText('Value 1: ShouldBeTHere'),
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: 'insert' })[0]);

      expect(await screen.findByText('Value 1: ShouldBeTHere')).toBeVisible();
      expect(screen.getByText('Value 2: test1')).toBeVisible();

      fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[0]);

      expect(
        screen.queryByText('Value 2: ShouldBeTHere'),
      ).not.toBeInTheDocument();

      expect(watchData).toMatchSnapshot();
    });
  });

  describe('reset', () => {
    itWithActivity(
      'should synchronize watched and controlled values after Activity restoration',
      () => {
        type FormValues = {
          name: string;
        };

        let getName = (): string => {
          throw new Error('Form methods are not initialized.');
        };

        const ActivityContent = ({
          control,
        }: {
          control: Control<FormValues>;
        }) => {
          const name = useWatch({ control, name: 'name' });

          return (
            <>
              <span data-testid="watched-name">{name}</span>
              <Controller
                control={control}
                name="name"
                render={({ field }) => (
                  <input data-testid="controlled-name" {...field} />
                )}
              />
            </>
          );
        };

        const Component = () => {
          const { control, getValues, reset, setValue } = useForm<FormValues>({
            defaultValues: {
              name: 'initial',
            },
          });
          const [mode, setMode] = React.useState<'hidden' | 'visible'>(
            'visible',
          );

          getName = () => getValues('name');

          return (
            <>
              <button type="button" onClick={() => setMode('hidden')}>
                Hide
              </button>
              <button type="button" onClick={() => reset({ name: 'updated' })}>
                Reset
              </button>
              <button
                type="button"
                onClick={() => setValue('name', 'updated in place')}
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

        fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

        expect(getName()).toBe('updated');

        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByTestId('watched-name')).toHaveTextContent('updated');
        expect(screen.getByTestId('controlled-name')).toHaveValue('updated');

        fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
        fireEvent.click(screen.getByRole('button', { name: 'Update' }));

        expect(getName()).toBe('updated in place');

        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByTestId('watched-name')).toHaveTextContent(
          'updated in place',
        );
        expect(screen.getByTestId('controlled-name')).toHaveValue(
          'updated in place',
        );
      },
    );

    itWithActivity(
      'should synchronize watched values when an Activity subtree becomes visible for the first time',
      () => {
        type FormValues = {
          name: string;
        };

        let getName = (): string => {
          throw new Error('Form methods are not initialized.');
        };

        const ActivityContent = ({
          control,
        }: {
          control: Control<FormValues>;
        }) => {
          const name = useWatch({ control, name: 'name' });

          return <span data-testid="watched-name">{name}</span>;
        };

        const Component = () => {
          const { control, getValues, reset } = useForm<FormValues>({
            defaultValues: {
              name: 'initial',
            },
          });
          const [mode, setMode] = React.useState<'hidden' | 'visible'>(
            'hidden',
          );

          getName = () => getValues('name');

          return (
            <>
              <button type="button" onClick={() => reset({ name: 'updated' })}>
                Reset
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

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

        expect(getName()).toBe('updated');

        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.getByTestId('watched-name')).toHaveTextContent('updated');
      },
    );

    it('return updated default value with watched field after reset', async () => {
      type FormValues = {
        test: string;
        name: string;
      };

      function Watcher({ control }: { control: Control<FormValues> }) {
        const testField = useWatch<FormValues>({
          name: 'test',
          control: control,
        });

        return <div>{testField}</div>;
      }

      function Component() {
        const { reset, control } = useForm<FormValues>({
          defaultValues: {
            test: '',
            name: '',
          },
        });

        React.useEffect(() => {
          reset({
            test: 'test',
          });
        }, [reset]);

        return <Watcher control={control} />;
      }

      render(<Component />);

      expect(await screen.findByText('test')).toBeVisible();
    });

    it('return default value of reset method', async () => {
      const Component = () => {
        const { register, reset, control } = useForm<{
          test: string;
        }>();
        const test = useWatch<{
          test: string;
        }>({ name: 'test', control });

        React.useEffect(() => {
          reset({ test: 'default' });
        }, [reset]);

        return (
          <form>
            <input {...register('test')} />
            <span>{test}</span>
          </form>
        );
      };

      render(<Component />);

      expect(await screen.findByText('default')).toBeDefined();
    });

    it('re-register watched input after reset', async () => {
      type FormValues = {
        firstName: string;
      };

      function LivePreview({ control }: { control: Control<FormValues> }) {
        const value = useWatch({
          name: `firstName`,
          defaultValue: 'yes',
          control,
        });

        return <p>{value}</p>;
      }

      const Component = () => {
        const formMethods = useForm<FormValues>();
        const { control, reset, register } = formMethods;

        React.useEffect(() => {
          reset({
            firstName: 'firstName',
          });
        }, [reset]);

        return (
          <>
            <input {...register('firstName')} />

            <LivePreview control={control} />
          </>
        );
      };

      render(<Component />);

      expect(screen.getByText('firstName')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '123' },
      });

      expect(screen.getByText('123')).toBeVisible();
    });

    it('fallback to inline defaultValue with reset API', () => {
      const App = () => {
        const { control, reset } = useForm();
        const value = useWatch({
          name: 'test',
          defaultValue: 'yes',
          control,
        });

        React.useEffect(() => {
          reset({});
        }, [reset]);

        return <p>{value ? 'yes' : 'no'}</p>;
      };

      render(<App />);

      expect(screen.getByText('yes')).toBeVisible();
    });

    describe('with useFieldArray', () => {
      // issue: https://github.com/react-hook-form/react-hook-form/issues/2229
      it('return current value with radio type', () => {
        type FormValues = {
          options: { option: string }[];
        };
        const watchedValue: object[] = [];

        const Test = ({ control }: { control: Control<FormValues> }) => {
          const values = useWatch({ control });
          const options = values.options;
          watchedValue.push(JSON.parse(JSON.stringify(values)));

          return (
            <div>
              <p>First: {options?.[0].option}</p>
              <p>Second: {options?.[1].option}</p>
            </div>
          );
        };

        const Component = () => {
          const { register, reset, control } = useForm<FormValues>();
          const { fields } = useFieldArray({ name: 'options', control });

          React.useEffect(() => {
            reset({
              options: [
                {
                  option: 'yes',
                },
                {
                  option: 'yes',
                },
              ],
            });
          }, [reset]);

          return (
            <form>
              {fields.map((_, i) => (
                <div key={i.toString()} data-testid={`field-${i}`}>
                  <label>
                    Yes
                    <input
                      type="radio"
                      value="yes"
                      {...register(`options.${i}.option` as const)}
                    />
                  </label>
                  <label>
                    No
                    <input
                      type="radio"
                      value="no"
                      {...register(`options.${i}.option` as const)}
                    />
                  </label>
                </div>
              ))}
              <Test control={control} />
            </form>
          );
        };

        render(<Component />);

        const firstField = screen.getByTestId('field-0');
        expect(within(firstField).getByLabelText('Yes')).toBeChecked();
        expect(screen.getByText('First: yes')).toBeVisible();

        const secondField = screen.getByTestId('field-1');
        expect(within(secondField).getByLabelText('Yes')).toBeChecked();
        expect(screen.getByText('Second: yes')).toBeVisible();

        fireEvent.click(within(firstField).getByLabelText('No'));

        expect(screen.getByText('First: no')).toBeVisible();
        expect(screen.getByText('Second: yes')).toBeVisible();

        // Let's check all values of renders with implicitly the number of render (for each value)
        expect(watchedValue).toMatchSnapshot();
      });

      it("watch item correctly with useFieldArray's remove method", async () => {
        let watchedValue: { [x: string]: any } | undefined;
        const Component = () => {
          const { register, control } = useForm<{
            test: {
              firstName: string;
              lsatName: string;
            }[];
          }>({
            defaultValues: {
              test: [{ firstName: 'test' }, { firstName: 'test1' }],
            },
          });
          const { fields, remove } = useFieldArray({
            name: 'test',
            control,
          });
          watchedValue = useWatch({
            name: 'test',
            control,
          });

          return (
            <form>
              {fields.map((item, i) => (
                <div key={item.firstName}>
                  <input
                    type="input"
                    defaultValue={item.firstName}
                    {...register(`test.${i}.firstName` as const)}
                  />

                  <button type="button" onClick={() => remove(i)}>
                    remove
                  </button>
                </div>
              ))}
            </form>
          );
        };

        render(<Component />);

        expect(watchedValue).toEqual([
          { firstName: 'test' },
          { firstName: 'test1' },
        ]);

        fireEvent.click(screen.getAllByRole('button')[0]);

        expect(watchedValue).toEqual([{ firstName: 'test1' }]);
      });
    });

    describe('with custom register', () => {
      it('return default value of reset method when value is not empty', async () => {
        const Component = () => {
          const { register, reset, control } = useForm<{
            test: string;
          }>();
          const test = useWatch<{
            test: string;
          }>({
            name: 'test',
            control,
          });

          React.useEffect(() => {
            register('test');
          }, [register]);

          React.useEffect(() => {
            reset({ test: 'default1' });
          }, [reset]);

          return (
            <form>
              <input {...register('test')} />
              <span data-testid="result">{test}</span>
            </form>
          );
        };

        render(<Component />);

        expect((await screen.findByTestId('result')).textContent).toBe(
          'default1',
        );
      });

      it('return default value of reset method', async () => {
        const Component = () => {
          const { register, reset, control } = useForm<{
            test: string;
          }>();
          const test = useWatch<{
            test: string;
          }>({ name: 'test', control });

          React.useEffect(() => {
            register('test');
          }, [register]);

          React.useEffect(() => {
            reset({ test: 'default' });
          }, [reset]);

          return (
            <form>
              <span>{test}</span>
            </form>
          );
        };

        render(<Component />);

        expect(await screen.findByText('default')).toBeDefined();
      });

      it('return default value', async () => {
        const Component = () => {
          const { register, reset, control } = useForm<{ test: string }>({
            defaultValues: {
              test: 'test',
            },
          });
          const test = useWatch<{ test: string }>({
            name: 'test',
            control,
          });

          React.useEffect(() => {
            register('test');
          }, [register]);

          React.useEffect(() => {
            reset();
          }, [reset]);

          return (
            <form>
              <span>{test}</span>
            </form>
          );
        };

        render(<Component />);

        expect(await screen.findByText('test')).toBeDefined();
      });
    });

    it('update the value immediately after reset when used with Controller', async () => {
      const getDefaultValue = () => ({
        test: undefined,
      });

      const Component = () => {
        const { reset, control } = useForm({
          defaultValues: getDefaultValue(),
        });

        return (
          <form>
            <Controller
              control={control}
              name="test"
              render={({ field: { onChange, value } }) => (
                <select
                  data-testid="test-select"
                  value={value ?? ''}
                  onChange={(e) => {
                    onChange(e.target.value);
                  }}
                >
                  <option value=""></option>
                  <option value="test1">test1</option>
                  <option value="test2">test2</option>
                </select>
              )}
            />
            <button
              type="button"
              data-testid="reset-button"
              onClick={() => reset(getDefaultValue())}
            >
              Reset
            </button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.change(screen.getByTestId('test-select'), {
        target: { value: 'test1' },
      });

      expect(screen.getByTestId('test-select')).toHaveValue('test1');

      fireEvent.click(screen.getByTestId('reset-button'));

      expect(screen.getByTestId('test-select')).toHaveValue('');

      fireEvent.change(screen.getByTestId('test-select'), {
        target: { value: 'test2' },
      });

      expect(screen.getByTestId('test-select')).toHaveValue('test2');

      fireEvent.click(screen.getByTestId('reset-button'));

      expect(screen.getByTestId('test-select')).toHaveValue('');
    });
  });

  describe('unregister', () => {
    it('return correct value after input get unregistered', async () => {
      type FormValues = { test: string };

      const Component = ({ control }: { control: Control<FormValues> }) => {
        const test = useWatch<{ test: string }>({ name: 'test', control });
        return <div>{test === undefined ? 'no' : test}</div>;
      };

      const Form = () => {
        const { control, unregister, register } = useForm<FormValues>({
          defaultValues: { test: 'test' },
        });

        return (
          <>
            <Component control={control} />
            <input {...register('test')} />
            <button onClick={() => unregister('test')}>unregister</button>
          </>
        );
      };

      render(<Form />);

      expect(screen.getByText('test')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(screen.getByText('no')).toBeVisible();
    });
  });

  describe('setValue', () => {
    it('return correct value after input get unregistered', async () => {
      type FormValues = { test: string };

      const Child = ({ register }: UseFormReturn<FormValues>) => {
        return <input {...register('test')} />;
      };

      const Component = ({ control }: { control: Control<FormValues> }) => {
        const test = useWatch<{ test: string }>({ name: 'test', control });
        return <div>{test === 'bill' ? 'no' : test}</div>;
      };

      const Form = () => {
        const methods = useForm<FormValues>({
          defaultValues: { test: 'test' },
        });

        const { setValue } = methods;

        React.useEffect(() => {
          setValue('test', 'bill');
        }, [setValue]);

        return (
          <>
            <Component control={methods.control} />
            <Child {...methods} />
          </>
        );
      };

      render(<Form />);

      expect(await screen.findByText('no')).toBeVisible();
    });

    it('keep set type after set value', async () => {
      const Form = () => {
        const { control, setValue } = useForm({
          defaultValues: { test: new Set(['test']) },
        });
        const { field } = useController({
          control,
          name: 'test',
        });

        React.useEffect(() => {
          setValue('test', new Set(['test']));
        }, [setValue]);

        return <>{field.value instanceof Set ? 'yes' : 'no'}</>;
      };

      render(<Form />);

      await waitFor(() => {
        screen.getByText('yes');
      });
    });

    it('watch nested object field update', () => {
      interface FormData {
        one: {
          two: {
            dep: number;
          };
        };
      }

      const Component1 = () => {
        const watchedDep = useWatch({ name: 'one.two.dep' });
        return <p>{watchedDep}</p>;
      };

      const Component2 = () => {
        const { register, setValue } = useFormContext<FormData>();
        const field = register('one.two.dep');

        return (
          <>
            <input {...field} />
            <button
              onClick={() => {
                setValue('one.two', { dep: 333 });
              }}
            >
              set deep
            </button>
          </>
        );
      };

      const Component: React.FC = () => {
        const form = useForm<FormData>({
          defaultValues: {
            one: {
              two: {
                dep: 111,
              },
            },
          },
        });

        return (
          <>
            <FormProvider {...form}>
              <Component1 />
              <Component2 />
            </FormProvider>
          </>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button'));

      expect(screen.getByText('333')).toBeVisible();

      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        '333',
      );
    });

    it('return field value, not resolver transformed value', async () => {
      const Form = () => {
        const { control, setValue } = useForm<
          { test: string },
          any,
          { test: number }
        >({
          defaultValues: { test: '3' },
          resolver: ({ test }) => ({
            values: { test: parseInt(test, 10) },
            errors: {},
          }),
        });
        const { field } = useController({
          control,
          name: 'test',
        });

        React.useEffect(() => {
          setValue('test', '9');
        }, [setValue]);

        return <>{field.value === '9' ? 'yes' : 'no'}</>;
      };

      render(<Form />);

      await waitFor(() => {
        screen.getByText('yes');
      });
    });

    it('return field value when resolver transformed value is a different shape', async () => {
      const Form = () => {
        const { control, setValue } = useForm<
          { alpha: string; beta: string },
          any,
          { add: number }
        >({
          defaultValues: { alpha: '3', beta: '4' },
          resolver: ({ alpha, beta }) => ({
            values: { add: parseInt(alpha, 10) + parseInt(beta, 10) },
            errors: {},
          }),
        });
        const { field } = useController({
          control,
          name: 'alpha',
        });

        React.useEffect(() => {
          setValue('alpha', '9');
        }, [setValue]);

        return <>{field.value === '9' ? 'yes' : 'no'}</>;
      };

      render(<Form />);

      await waitFor(() => {
        screen.getByText('yes');
      });
    });
  });

  describe('formContext', () => {
    it('work with form context', async () => {
      const Component = () => {
        const test = useWatch<{ test: string }>({ name: 'test' });
        return <div>{test}</div>;
      };

      const Form = () => {
        const methods = useForm<{ test: string }>({
          defaultValues: { test: 'test' },
        });

        return (
          <FormProvider {...methods}>
            <Component />
          </FormProvider>
        );
      };

      render(<Form />);

      expect(await screen.findByText('test')).toBeDefined();
    });
  });

  it('preserves a function-valued field without invoking it', () => {
    const first = jest.fn();
    const second = jest.fn();
    const { result } = renderHook(() => {
      const { control, setValue } = useForm({
        defaultValues: { handler: first },
      });
      const handler = useWatch({ control, name: 'handler' });

      return { handler, setValue };
    });

    expect(result.current.handler).toBe(first);
    act(() => result.current.setValue('handler', second));

    expect(second).not.toHaveBeenCalled();
    expect(result.current.handler).toBe(second);
  });

  it('preserves a function returned by compute when the field changes', () => {
    const first = jest.fn();
    const second = jest.fn();
    const { result } = renderHook(() => {
      const { control, setValue } = useForm({
        defaultValues: { mode: 'first' },
      });
      const handler = useWatch({
        control,
        name: 'mode',
        compute: (mode) => (mode === 'first' ? first : second),
      });

      return { handler, setValue };
    });

    expect(result.current.handler).toBe(first);
    act(() => result.current.setValue('mode', 'second'));

    expect(second).not.toHaveBeenCalled();
    expect(result.current.handler).toBe(second);
  });

  describe('compute ', () => {
    it.each([
      { initial: ['A'], next: { 0: 'A' } },
      { initial: { 0: 'A' }, next: ['A'] },
      { initial: { items: ['A'] }, next: { items: { 0: 'A' } } },
    ])(
      'should update computed output from $initial to $next when numeric keys match',
      ({ initial, next }) => {
        const compute = (mode: string) => (mode === 'first' ? initial : next);
        const { result } = renderHook(() => {
          const { control, setValue } = useForm({
            defaultValues: { mode: 'first' },
          });
          const value = useWatch({ control, name: 'mode', compute });

          return { value, setValue };
        });

        expect(result.current.value).toBe(initial);
        act(() => result.current.setValue('mode', 'second'));
        expect(result.current.value).toBe(next);
        act(() => result.current.setValue('mode', 'first'));
        expect(result.current.value).toBe(initial);
      },
    );

    itWithActivity(
      'should distinguish computed arrays and objects after an Activity reconnects',
      () => {
        const { result } = renderHook(() =>
          useForm({ defaultValues: { mode: 'list' } }),
        );
        const compute = (mode: string) =>
          mode === 'list' ? ['A'] : { 0: 'A' };
        const Child = () => {
          const value = useWatch({
            control: result.current.control,
            name: 'mode',
            compute,
          });

          return <p>{Array.isArray(value) ? 'List' : 'Map'}</p>;
        };
        const view = (mode: 'hidden' | 'visible') => (
          <Activity mode={mode}>
            <Child />
          </Activity>
        );

        const { rerender } = render(view('visible'));
        expect(screen.getByText('List')).toBeInTheDocument();
        rerender(view('hidden'));
        act(() => result.current.setValue('mode', 'map'));
        rerender(view('visible'));
        expect(screen.getByText('Map')).toBeInTheDocument();
      },
    );

    it.each(['2026-01-01', ''])(
      'should not recompute a removed field-array value on unmount: %j',
      (date) => {
        type FormValues = { items: { date: string }[] };

        const Row = ({ control }: { control: Control<FormValues> }) => {
          const length = useWatch({
            control,
            name: 'items.0.date',
            compute: (value) => value.length,
          });

          return <p data-testid="length">{length}</p>;
        };

        const Component = () => {
          const { control } = useForm<FormValues>({
            defaultValues: { items: [] },
          });
          const { fields, append, replace } = useFieldArray({
            control,
            name: 'items',
          });

          return (
            <>
              <button onClick={() => append({ date })}>Add</button>
              <button onClick={() => replace([])}>Clear</button>
              {fields.length > 0 && <Row control={control} />}
            </>
          );
        };

        render(<Component />);
        expect(screen.queryByTestId('length')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Add' }));
        expect(screen.getByTestId('length')).toHaveTextContent(
          String(date.length),
        );

        fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
        expect(screen.queryByTestId('length')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Add' }));
        expect(screen.getByTestId('length')).toHaveTextContent(
          String(date.length),
        );
      },
    );

    it('should not call compute when unmounting a watcher', () => {
      const compute = jest.fn((value: string) => value.length);
      const { unmount } = renderHook(() => {
        const { control } = useForm({ defaultValues: { test: 'value' } });

        return useWatch({ control, name: 'test', compute });
      });

      compute.mockClear();
      unmount();

      expect(compute).not.toHaveBeenCalled();
    });

    itWithActivity(
      'should resynchronize a computed value after an Activity reconnects',
      () => {
        type FormValues = { test: string };
        let setValue: UseFormReturn<FormValues>['setValue'];
        const Child = React.memo(function Child({
          control,
        }: {
          control: Control<FormValues>;
        }) {
          const length = useWatch({
            control,
            name: 'test',
            compute: (value) => value.length,
          });

          return <p data-testid="length">{length}</p>;
        });
        const Component = ({ mode }: { mode: 'hidden' | 'visible' }) => {
          const form = useForm<FormValues>({
            defaultValues: { test: 'initial' },
          });
          setValue = form.setValue;

          return (
            <Activity mode={mode}>
              <Child control={form.control} />
            </Activity>
          );
        };

        const { rerender } = render(<Component mode="visible" />);
        expect(screen.getByTestId('length')).toHaveTextContent('7');

        act(() => setValue('test', 'updated value'));
        expect(screen.getByTestId('length')).toHaveTextContent('13');

        rerender(<Component mode="hidden" />);
        act(() => setValue('test', ''));
        rerender(<Component mode="visible" />);

        expect(screen.getByTestId('length')).toHaveTextContent('0');
      },
    );

    it.each([
      {
        label: 'a string',
        compute: (value: string) => value.toUpperCase(),
        expected: 'A',
      },
      {
        label: 'undefined',
        compute: () => undefined,
        expected: undefined,
      },
    ])(
      'update to $label after compute is disabled and re-enabled',
      ({ compute, expected }) => {
        let watched: unknown;
        let setValue: UseFormReturn<{ test: string }>['setValue'];
        const Component = ({ computed }: { computed: boolean }) => {
          const form = useForm({ defaultValues: { test: 'a' } });
          setValue = form.setValue;

          return (
            <Watch
              control={form.control}
              names="test"
              compute={computed ? compute : undefined}
              render={(value) => {
                watched = value;
                return null;
              }}
            />
          );
        };
        const { rerender } = render(<Component computed />);

        expect(watched).toBe(expected);

        rerender(<Component computed={false} />);
        act(() => setValue('test', 'b'));
        expect(watched).toBe('b');

        rerender(<Component computed />);
        act(() => setValue('test', 'a'));
        expect(watched).toBe(expected);
      },
    );

    it('update to undefined on the first computed value change', () => {
      const Form = () => {
        const { control, register } = useForm({
          defaultValues: { test: 'initial' },
        });
        const value = useWatch({
          control,
          name: 'test',
          compute: (text) => text || undefined,
        });

        return (
          <>
            <input {...register('test')} />
            <p>{value === undefined ? 'empty' : value}</p>
          </>
        );
      };

      render(<Form />);
      expect(screen.getByText('initial')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '' },
      });

      expect(screen.getByText('empty')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'updated' },
      });
      expect(screen.getByText('updated')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '' },
      });
      expect(screen.getByText('empty')).toBeVisible();
    });

    it('only update when value changed within compute', () => {
      type FormValue = {
        test: string;
      };

      let renderCount = 0;

      const Form = () => {
        const methods = useForm<FormValue>({
          defaultValues: { test: '' },
        });

        const watchedValue = useWatch({
          control: methods.control,
          compute: (data: FormValue) => data.test?.length > 2,
        });

        renderCount++;

        return (
          <div>
            <input {...methods.register('test')} />
            <p>{watchedValue ? 'yes' : 'no'}</p>
            <p>{renderCount}</p>
          </div>
        );
      };

      render(<Form />);

      screen.getByText('no');

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '12' },
      });

      screen.getByText('no');

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '123' },
      });

      screen.getByText('yes');

      expect(renderCount).toEqual(3);

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '12' },
      });

      screen.getByText('no');

      expect(renderCount).toEqual(4);

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '1' },
      });

      screen.getByText('no');

      expect(renderCount).toEqual(4);
    });
  });
});
