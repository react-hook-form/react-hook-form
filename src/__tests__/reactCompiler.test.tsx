import React from 'react';
import { useForm } from 'react-hook-form';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';

import type { Control, UseFormReturn } from '../types';
import { FormProvider, useFormContext } from '../useFormContext';
import { useWatch } from '../useWatch';

type FormValues = { test: string };

function ChildWithMethods({
  control,
  formState,
}: {
  control: Control<FormValues>;
  formState: UseFormReturn<FormValues>['formState'];
}) {
  const value = useWatch({ control, name: 'test' });

  return (
    <>
      <p>watch: {value}</p>
      <p>errors: {formState.errors.test?.message}</p>
    </>
  );
}

function ContextChild() {
  const { getFieldState, formState } = useFormContext<FormValues>();
  const value = useWatch<FormValues>({ name: 'test' });

  return (
    <>
      <p>context watch: {value}</p>
      <p>context invalid: {String(getFieldState('test', formState).invalid)}</p>
    </>
  );
}

function App() {
  const methods = useForm<FormValues>({ defaultValues: { test: '' } });

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(() => {})}>
        <input
          {...methods.register('test', { required: 'required' })}
          placeholder="test"
        />
        <ChildWithMethods
          control={methods.control}
          formState={methods.formState}
        />
        <ContextChild />
        <button>submit</button>
      </form>
    </FormProvider>
  );
}

describe('React Compiler compatibility', () => {
  it('should not serve stale values from memoized method calls', async () => {
    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('test'), {
      target: { value: 'abc' },
    });

    expect(await screen.findByText('watch: abc')).toBeVisible();
    expect(screen.getByText('context watch: abc')).toBeVisible();

    fireEvent.change(screen.getByPlaceholderText('test'), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('errors: required')).toBeVisible();
    expect(screen.getByText('context invalid: true')).toBeVisible();
  });

  it('should keep the methods object and methods stable across updates', () => {
    const { result } = renderHook(() => {
      const methods = useForm<FormValues>();
      methods.formState.errors;
      return methods;
    });
    const methods = result.current;
    const first = { ...methods };

    act(() => {
      result.current.setError('test', { message: 'error' });
    });

    expect(result.current).toBe(methods);
    expect(result.current.watch).toBe(first.watch);
    expect(result.current.getValues).toBe(first.getValues);
    expect(result.current.getErrors).toBe(first.getErrors);
    expect(result.current.getFieldState).toBe(first.getFieldState);
    expect(result.current.register).toBe(first.register);
    expect(result.current.handleSubmit).toBe(first.handleSubmit);
    expect(result.current.setValue).toBe(first.setValue);
  });

  it('should not loop when read methods are effect dependencies', () => {
    let runs = 0;

    const Form = () => {
      const { getValues, setError, formState } = useForm<FormValues>();
      formState.errors;

      React.useEffect(() => {
        runs++;
        if (runs < 10 && !getValues('test')) {
          setError('test', { type: 'required' });
        }
      }, [getValues, setError]);

      return null;
    };

    render(<Form />);

    expect(runs).toBe(1);
  });

  it('should refresh watch called in render', async () => {
    const Form = () => {
      const { register, watch } = useForm<FormValues>({
        defaultValues: { test: '' },
      });

      return (
        <>
          <input {...register('test')} placeholder="test" />
          <p>value: {watch('test')}</p>
        </>
      );
    };

    render(<Form />);

    fireEvent.change(screen.getByPlaceholderText('test'), {
      target: { value: 'abc' },
    });

    expect(await screen.findByText('value: abc')).toBeVisible();
  });

  // Known failure, skipped in jest-react-compiler.config.js: the useForm return
  // value keeps its identity, so the compiler memoizes method calls on it.
  it('should refresh read methods called on the useForm return value', async () => {
    const Form = () => {
      const methods = useForm<FormValues>({ defaultValues: { test: '' } });
      const { isDirty } = methods.formState;

      return (
        <>
          <input {...methods.register('test')} placeholder="test" />
          <p>form dirty: {String(isDirty)}</p>
          <p>field dirty: {String(methods.getFieldState('test').isDirty)}</p>
        </>
      );
    };

    render(<Form />);

    fireEvent.change(screen.getByPlaceholderText('test'), {
      target: { value: 'test' },
    });

    expect(await screen.findByText('form dirty: true')).toBeVisible();
    expect(screen.getByText('field dirty: true')).toBeVisible();
  });

  it('should refresh formState read from a spread copy of the useForm return value', async () => {
    const Form = () => {
      const methods = useForm<FormValues>({ defaultValues: { test: '' } });
      const api = { ...methods };

      return (
        <>
          <button
            type="button"
            onClick={() => api.setError('test', { message: 'x' })}
          >
            set error
          </button>
          <p>has error: {String(!!api.formState.errors.test)}</p>
        </>
      );
    };

    render(<Form />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('has error: true')).toBeVisible();
  });

  it('should refresh formState read from a form passed as a prop', async () => {
    const Child = ({ form }: { form: UseFormReturn<FormValues> }) => (
      <p>has error: {String(!!form.formState.errors.test)}</p>
    );

    const Form = () => {
      const form = useForm<FormValues>({ defaultValues: { test: '' } });

      return (
        <form onSubmit={form.handleSubmit(() => {})}>
          <input {...form.register('test', { required: true })} />
          <button>submit</button>
          <Child form={form} />
        </form>
      );
    };

    render(<Form />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('has error: true')).toBeVisible();
  });

  it('should not loop when the methods object is an effect dependency', async () => {
    const onReset = jest.fn();

    const Form = () => {
      const form = useForm<FormValues>({ defaultValues: { test: '' } });

      React.useEffect(() => {
        onReset();
        form.reset({ test: 'reset' });
      }, [form]);

      return <p>{form.formState.isDirty ? 'dirty' : 'clean'}</p>;
    };

    render(<Form />);

    expect(await screen.findByText('clean')).toBeVisible();
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
