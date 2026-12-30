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
import { Controller } from '../../controller';
import { createFormControl } from '../../logic/createFormControl';
import type { UseFormProps } from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import isFunction from '../../utils/isFunction';
import noop from '../../utils/noop';

type TestFormValues = { test: string };

const useFormWithSubmitState = (props?: UseFormProps<TestFormValues>) => {
  const methods = useForm<TestFormValues>(props);
  const { isSubmitting, isSubmitted, isSubmitSuccessful, submitCount, errors } =
    methods.formState;

  return {
    methods,
    state: {
      isSubmitting,
      isSubmitted,
      isSubmitSuccessful,
      submitCount,
      errors,
    },
  };
};

const exceptionalSubmitState = {
  isSubmitting: false,
  isSubmitted: false,
  isSubmitSuccessful: false,
  submitCount: 0,
};

const captureError = async (callback: () => Promise<unknown>) => {
  let error: unknown;

  await act(async () => {
    try {
      await callback();
    } catch (caughtError) {
      error = caughtError;
    }
  });

  return error;
};

describe('handleSubmit', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each(['resolve', 'reject'] as const)(
    'not settle a new submission when an old onValid callback %s after reset',
    async (outcome) => {
      const { result } = renderHook(() =>
        useFormWithSubmitState({ defaultValues: { test: 'before' } }),
      );
      let resolveFirst!: (value: string) => void;
      let rejectFirst!: (reason: Error) => void;
      let resolveSecond!: () => void;
      const firstCallback = jest.fn(
        () =>
          new Promise<string>((resolve, reject) => {
            resolveFirst = resolve;
            rejectFirst = reject;
          }),
      );
      const secondCallback = jest.fn(
        () =>
          new Promise<void>((resolve) => {
            resolveSecond = resolve;
          }),
      );
      let firstSubmit!: Promise<string | undefined>;
      let secondSubmit!: Promise<void>;

      await act(async () => {
        firstSubmit = result.current.methods.handleSubmit(firstCallback)();
      });
      expect(firstCallback).toHaveBeenCalledTimes(1);

      act(() => result.current.methods.reset({ test: 'after' }));
      await act(async () => {
        secondSubmit = result.current.methods.handleSubmit(secondCallback)();
      });
      expect(secondCallback).toHaveBeenCalledTimes(1);

      const failure = new Error('old request failed');
      await act(async () => {
        outcome === 'resolve' ? resolveFirst('saved') : rejectFirst(failure);
        const settled = await Promise.allSettled([firstSubmit]);
        expect(settled).toEqual([
          outcome === 'resolve'
            ? { status: 'fulfilled', value: 'saved' }
            : { status: 'rejected', reason: failure },
        ]);
      });

      expect(result.current.state).toEqual({
        ...exceptionalSubmitState,
        isSubmitting: true,
        errors: {},
      });
      expect(result.current.methods.getValues()).toEqual({ test: 'after' });

      await act(async () => {
        resolveSecond();
        await secondSubmit;
      });
      expect(result.current.state).toEqual({
        isSubmitting: false,
        isSubmitted: true,
        isSubmitSuccessful: true,
        submitCount: 1,
        errors: {},
      });
    },
  );

  it('not publish submit state or focus new errors when reset runs during onInvalid', async () => {
    const { result } = renderHook(() =>
      useFormWithSubmitState({ defaultValues: { test: '' } }),
    );
    result.current.methods.register('test', { required: true });
    let resolveInvalid!: () => void;
    const onInvalid = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveInvalid = resolve;
        }),
    );
    let submission!: Promise<void>;

    await act(async () => {
      submission = result.current.methods.handleSubmit(noop, onInvalid)();
    });
    expect(onInvalid).toHaveBeenCalledTimes(1);

    const input = document.createElement('input');
    const focus = jest.spyOn(input, 'focus');
    act(() => {
      result.current.methods.reset({ test: 'after' });
      result.current.methods.register('test').ref(input);
      result.current.methods.setError('test', { type: 'server' });
    });
    const stateAfterReset = result.current.state;
    await act(async () => {
      resolveInvalid();
      await submission;
    });

    expect(result.current.state).toEqual(stateAfterReset);
    expect(focus).not.toHaveBeenCalled();
  });

  it.each(['resolve', 'reject'] as const)(
    'should keep isSubmitting while onValid is pending after a values prop update until it %ss',
    async (outcome) => {
      let resolve!: () => void;
      let reject!: (reason: Error) => void;
      const onValid = jest.fn(
        () =>
          new Promise<void>((res, rej) => {
            resolve = res;
            reject = rej;
          }),
      );
      const { result, rerender } = renderHook(
        (values: TestFormValues) => useFormWithSubmitState({ values }),
        { initialProps: { test: 'before' } },
      );
      let submission!: Promise<void>;

      await act(async () => {
        submission = result.current.methods.handleSubmit(onValid)();
      });
      rerender({ test: 'after' });

      expect(result.current.methods.getValues()).toEqual({ test: 'after' });
      expect(result.current.state.isSubmitting).toBe(true);

      await act(async () => {
        outcome === 'resolve' ? resolve() : reject(new Error('failed'));
        await Promise.allSettled([submission]);
      });

      expect(result.current.state.isSubmitting).toBe(false);
    },
  );

  it.each([
    ['resolves', true],
    ['rejects', false],
  ])(
    'should publish the submit result when onValid %s after a values prop update',
    async (_, isSubmitSuccessful) => {
      let resolve!: () => void;
      let reject!: (reason: Error) => void;
      const { result, rerender } = renderHook(
        (values: TestFormValues) => useFormWithSubmitState({ values }),
        { initialProps: { test: 'before' } },
      );
      let submission!: Promise<void>;

      await act(async () => {
        submission = result.current.methods.handleSubmit(
          () =>
            new Promise<void>((res, rej) => {
              resolve = res;
              reject = rej;
            }),
        )();
      });
      rerender({ test: 'after' });

      await act(async () => {
        isSubmitSuccessful ? resolve() : reject(new Error('failed'));
        await Promise.allSettled([submission]);
      });

      expect(result.current.state).toEqual({
        isSubmitting: false,
        isSubmitted: true,
        isSubmitSuccessful,
        submitCount: 1,
        errors: {},
      });
    },
  );

  it('should not report a successful submit when onValid sets an error before a values prop update', async () => {
    let resolve!: () => void;
    const { result, rerender } = renderHook(
      (values: TestFormValues) => useFormWithSubmitState({ values }),
      { initialProps: { test: 'before' } },
    );
    let submission!: Promise<void>;

    await act(async () => {
      submission = result.current.methods.handleSubmit(() => {
        result.current.methods.setError('test', { type: 'server' });
        return new Promise<void>((res) => (resolve = res));
      })();
    });
    rerender({ test: 'after' });

    await act(async () => {
      resolve();
      await submission;
    });

    expect(result.current.state).toEqual({
      isSubmitting: false,
      isSubmitted: true,
      isSubmitSuccessful: false,
      submitCount: 1,
      errors: {},
    });
  });

  it.each([
    ['first', [0, 1]],
    ['last', [1, 0]],
  ])(
    'should keep the result of each overlapping submission when the one with cleared errors ends %s',
    async (_, order) => {
      const resolvers: (() => void)[] = [];
      const { result, rerender } = renderHook(
        (values: TestFormValues) => useFormWithSubmitState({ values }),
        { initialProps: { test: 'before' } },
      );
      const submit = (onValid: () => void) =>
        act(async () => {
          result.current.methods.handleSubmit(() => {
            onValid();
            return new Promise<void>((resolve) => resolvers.push(resolve));
          })();
        });

      await submit(() =>
        result.current.methods.setError('test', { type: 'server' }),
      );
      rerender({ test: 'after' });
      await submit(noop);

      for (const [index, submission] of order.entries()) {
        await act(async () => resolvers[submission]());

        expect(result.current.state).toEqual({
          isSubmitting: index === 0,
          isSubmitted: true,
          isSubmitSuccessful: submission === 1,
          submitCount: index + 1,
          errors: {},
        });
      }
    },
  );

  it('should not report success when onInvalid clears the field error', async () => {
    const { result } = renderHook(() => useFormWithSubmitState());
    const { register, handleSubmit, clearErrors } = result.current.methods;
    const onValid = jest.fn();
    register('test', { required: true });

    await act(async () => {
      await handleSubmit(onValid, () => clearErrors('test'))();
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(result.current.state).toEqual({
      isSubmitting: false,
      isSubmitted: true,
      isSubmitSuccessful: false,
      submitCount: 1,
      errors: {},
    });
  });

  it('should not report a successful submit when the values prop updates during onInvalid', async () => {
    let resolveInvalid!: () => void;
    const { result, rerender } = renderHook(
      (values: TestFormValues) => {
        const form = useFormWithSubmitState({ values });
        form.methods.register('test', { required: true });
        return form;
      },
      { initialProps: { test: '' } },
    );
    let submission!: Promise<void>;

    await act(async () => {
      submission = result.current.methods.handleSubmit(
        noop,
        () => new Promise<void>((resolve) => (resolveInvalid = resolve)),
      )();
    });
    rerender({ test: 'after' });

    await act(async () => {
      resolveInvalid();
      await submission;
    });

    expect(result.current.state).toEqual({
      isSubmitting: false,
      isSubmitted: true,
      isSubmitSuccessful: false,
      submitCount: 1,
      errors: {},
    });
  });

  it('should keep isSubmitting for a newer submission when an older one ends after a values prop update', async () => {
    const resolvers: (() => void)[] = [];
    const onValid = () =>
      new Promise<void>((resolve) => {
        resolvers.push(resolve);
      });
    const { result, rerender } = renderHook(
      (values: TestFormValues) => useFormWithSubmitState({ values }),
      { initialProps: { test: 'before' } },
    );
    let firstSubmit!: Promise<void>;
    let secondSubmit!: Promise<void>;

    await act(async () => {
      firstSubmit = result.current.methods.handleSubmit(onValid)();
    });
    rerender({ test: 'after' });
    await act(async () => {
      secondSubmit = result.current.methods.handleSubmit(onValid)();
    });

    await act(async () => {
      resolvers[0]();
      await firstSubmit;
    });
    expect(result.current.state.isSubmitting).toBe(true);

    await act(async () => {
      resolvers[1]();
      await secondSubmit;
    });
    expect(result.current.state.isSubmitting).toBe(false);
  });

  it('should keep isSubmitting for a newer submission when an older one ends', async () => {
    const resolvers: (() => void)[] = [];
    const onValid = () =>
      new Promise<void>((resolve) => {
        resolvers.push(resolve);
      });
    const { result } = renderHook(() => useFormWithSubmitState());
    let firstSubmit!: Promise<void>;
    let secondSubmit!: Promise<void>;

    await act(async () => {
      firstSubmit = result.current.methods.handleSubmit(onValid)();
      secondSubmit = result.current.methods.handleSubmit(onValid)();
    });

    await act(async () => {
      resolvers[0]();
      await firstSubmit;
    });
    expect(result.current.state.isSubmitting).toBe(true);

    await act(async () => {
      resolvers[1]();
      await secondSubmit;
    });
    expect(result.current.state.isSubmitting).toBe(false);
  });

  it('should keep isSubmitting true when a later concurrent submit resolves before an earlier one', async () => {
    const resolvers: (() => void)[] = [];
    const onValid = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvers.push(resolve);
        }),
    );
    const { result } = renderHook(() =>
      useFormWithSubmitState({ defaultValues: { test: 'Ada' } }),
    );
    let firstSubmit!: Promise<void>;
    let secondSubmit!: Promise<void>;

    act(() => {
      firstSubmit = result.current.methods.handleSubmit(onValid)();
      secondSubmit = result.current.methods.handleSubmit(onValid)();
    });
    await waitFor(() => expect(resolvers).toHaveLength(2));
    expect(result.current.state.isSubmitting).toBe(true);

    await act(async () => {
      resolvers[1]();
      await secondSubmit;
    });

    expect(result.current.state.submitCount).toBe(1);
    expect(result.current.state.isSubmitSuccessful).toBe(true);
    expect(result.current.state.isSubmitting).toBe(true);

    await act(async () => {
      resolvers[0]();
      await firstSubmit;
    });

    expect(result.current.state.isSubmitting).toBe(false);
    expect(result.current.state.submitCount).toBe(2);
    expect(result.current.state.isSubmitSuccessful).toBe(true);
  });

  it('should keep isSubmitting true when a later concurrent submit rejects before an earlier one resolves', async () => {
    const deferreds: {
      resolve: () => void;
      reject: (error: Error) => void;
    }[] = [];
    const onValid = jest.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          deferreds.push({ resolve, reject });
        }),
    );
    const { result } = renderHook(() =>
      useFormWithSubmitState({ defaultValues: { test: 'Ada' } }),
    );
    let firstSubmit!: Promise<void>;
    let secondSubmit!: Promise<void>;

    act(() => {
      firstSubmit = result.current.methods.handleSubmit(onValid)();
      secondSubmit = result.current.methods.handleSubmit(onValid)();
    });
    await waitFor(() => expect(deferreds).toHaveLength(2));

    const failure = new Error('submit2 failed');
    let caughtError: unknown;
    await act(async () => {
      deferreds[1].reject(failure);
      try {
        await secondSubmit;
      } catch (error) {
        caughtError = error;
      }
    });

    expect(caughtError).toBe(failure);
    expect(result.current.state.submitCount).toBe(1);
    expect(result.current.state.isSubmitSuccessful).toBe(false);
    expect(result.current.state.isSubmitting).toBe(true);

    await act(async () => {
      deferreds[0].resolve();
      await firstSubmit;
    });

    expect(result.current.state.isSubmitSuccessful).toBe(true);
    expect(result.current.state.submitCount).toBe(2);
    expect(result.current.state.isSubmitting).toBe(false);
  });

  it('should keep isSubmitting true when a later concurrent submit fails resolver validation while an earlier submit is pending', async () => {
    let call = 0;
    let resolveOnValid!: () => void;
    const onValid = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveOnValid = resolve;
        }),
    );
    const { result } = renderHook(() =>
      useFormWithSubmitState({
        defaultValues: { test: 'Ada' },
        resolver: async (values) => {
          call += 1;
          if (call === 1) {
            return { values, errors: {} };
          }
          return {
            values: {},
            errors: { test: { type: 'manual', message: 'bad' } },
          };
        },
      }),
    );
    let firstSubmit!: Promise<void>;

    act(() => {
      firstSubmit = result.current.methods.handleSubmit(onValid)();
    });
    await waitFor(() => expect(onValid).toHaveBeenCalledTimes(1));

    let secondSubmit!: Promise<void>;
    act(() => {
      secondSubmit = result.current.methods.handleSubmit(onValid)();
    });
    await act(async () => {
      await secondSubmit;
    });

    expect(result.current.state.submitCount).toBe(1);
    expect(result.current.state.isSubmitSuccessful).toBe(false);
    expect(result.current.state.isSubmitting).toBe(true);

    await act(async () => {
      resolveOnValid();
      await firstSubmit;
    });

    expect(result.current.state.submitCount).toBe(2);
    expect(result.current.state.isSubmitSuccessful).toBe(false);
    expect(result.current.state.isSubmitting).toBe(false);
  });

  it('should keep isSubmitting true when a later concurrent onInvalid throws while an earlier submit is pending', async () => {
    const deferreds: {
      resolve: () => void;
      reject: (error: Error) => void;
    }[] = [];
    const onValid = jest.fn();
    const onInvalid = jest.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          deferreds.push({ resolve, reject });
        }),
    );
    const { result } = renderHook(() =>
      useFormWithSubmitState({ defaultValues: { test: '' } }),
    );
    result.current.methods.register('test', { required: true });

    let firstSubmit!: Promise<void>;
    let secondSubmit!: Promise<void>;
    act(() => {
      firstSubmit = result.current.methods.handleSubmit(onValid, onInvalid)();
      secondSubmit = result.current.methods.handleSubmit(onValid, onInvalid)();
    });
    await waitFor(() => expect(deferreds).toHaveLength(2));
    expect(onValid).not.toHaveBeenCalled();
    expect(result.current.state.isSubmitting).toBe(true);

    const failure = new Error('onInvalid2 failed');
    let caughtError: unknown;
    await act(async () => {
      deferreds[1].reject(failure);
      try {
        await secondSubmit;
      } catch (error) {
        caughtError = error;
      }
    });

    expect(caughtError).toBe(failure);
    expect(result.current.state.isSubmitting).toBe(true);
    expect(result.current.state.isSubmitted).toBe(false);
    expect(result.current.state.isSubmitSuccessful).toBe(false);
    expect(result.current.state.submitCount).toBe(0);

    await act(async () => {
      deferreds[0].resolve();
      await firstSubmit;
    });

    expect(result.current.state.isSubmitting).toBe(false);
    expect(result.current.state.isSubmitted).toBe(true);
    expect(result.current.state.isSubmitSuccessful).toBe(false);
    expect(result.current.state.submitCount).toBe(1);
  });

  it('should abort handleSubmit and preserve a new submission when reset runs synchronously inside an isSubmitting subscriber', async () => {
    const firstOnValid = jest.fn();
    let resolveSecond!: () => void;
    const secondOnValid = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSecond = resolve;
        }),
    );
    const { result } = renderHook(() =>
      useFormWithSubmitState({ defaultValues: { test: 'before' } }),
    );
    let didReset = false;
    let secondSubmit!: Promise<void>;
    const unsubscribe = result.current.methods.subscribe({
      formState: { isSubmitting: true },
      callback: ({ isSubmitting }) => {
        if (isSubmitting && !didReset) {
          didReset = true;
          result.current.methods.reset({ test: 'after' });
          secondSubmit = result.current.methods.handleSubmit(secondOnValid)();
        }
      },
    });

    try {
      await act(async () => {
        await result.current.methods.handleSubmit(firstOnValid)();
      });
      await waitFor(() => expect(secondOnValid).toHaveBeenCalledTimes(1));

      expect(didReset).toBe(true);
      expect(firstOnValid).not.toHaveBeenCalled();
      expect(secondOnValid.mock.calls[0][0]).toEqual({ test: 'after' });
      expect(result.current.state).toEqual({
        ...exceptionalSubmitState,
        isSubmitting: true,
        errors: {},
      });
      expect(result.current.methods.getValues()).toEqual({ test: 'after' });

      await act(async () => {
        resolveSecond();
        await secondSubmit;
      });

      expect(result.current.state).toEqual({
        isSubmitting: false,
        isSubmitted: true,
        isSubmitSuccessful: true,
        submitCount: 1,
        errors: {},
      });
    } finally {
      unsubscribe();
    }
  });

  it('should keep isSubmitting when the reset values callback throws', async () => {
    let resolve!: () => void;
    const { result } = renderHook(() => useFormWithSubmitState());
    let submission!: Promise<void>;

    await act(async () => {
      submission = result.current.methods.handleSubmit(
        () => new Promise<void>((res) => (resolve = res)),
      )();
    });

    expect(() =>
      result.current.methods.reset(() => {
        throw new Error('failed');
      }),
    ).toThrow('failed');
    expect(result.current.methods.control._formState.isSubmitting).toBe(true);

    await act(async () => {
      resolve();
      await submission;
    });
    expect(result.current.state.isSubmitting).toBe(false);
  });

  it('should clear isSubmitting when a values prop update discards a submission during validation', async () => {
    let resolveValidation!: () => void;
    const onValid = jest.fn();
    const { result, rerender } = renderHook(
      (values: TestFormValues) =>
        useFormWithSubmitState({
          values,
          resolver: (formValues) =>
            new Promise((resolve) => {
              resolveValidation = () =>
                resolve({ values: formValues, errors: {} });
            }),
        }),
      { initialProps: { test: 'before' } },
    );
    let submission!: Promise<void>;

    await act(async () => {
      submission = result.current.methods.handleSubmit(onValid)();
    });
    rerender({ test: 'after' });

    expect(result.current.state.isSubmitting).toBe(true);

    await act(async () => {
      resolveValidation();
      await submission;
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(result.current.state.isSubmitting).toBe(false);
  });

  it('invoke the callback when validation pass', async () => {
    const { result } = renderHook(() => useForm());
    const callback = jest.fn();

    await act(async () => {
      await result.current.handleSubmit(callback)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
    expect(callback).toHaveBeenCalled();
  });

  it('resolve with the typed return value of onValid', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { test: 'data' } }),
    );

    let returned: string | undefined;

    await act(async () => {
      returned = await result.current.handleSubmit(
        (data) => `hello ${data.test}`,
      )({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(returned).toBe('hello data');
  });

  it('resolve with the awaited return value when onValid is async', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { test: 'data' } }),
    );

    let returned: number | undefined;

    await act(async () => {
      returned = await result.current.handleSubmit(async (data) => {
        return data.test.length;
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(returned).toBe(4);
  });

  it('resolve with undefined when validation fails', async () => {
    const { result } = renderHook(() =>
      useForm({ defaultValues: { test: '' } }),
    );
    result.current.register('test', { required: true });
    const onValid = jest.fn(() => 'should not be returned');

    let returned: string | undefined;

    await act(async () => {
      returned = await result.current.handleSubmit(onValid)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(returned).toBeUndefined();
  });

  it('pass default value', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string; deep: { nested: string; values: string } }>({
        mode: VALIDATION_MODE.onSubmit,
        defaultValues: {
          test: 'data',
          deep: {
            values: '5',
          },
        },
      }),
    );

    result.current.register('test');
    result.current.register('deep.nested');
    result.current.register('deep.values');

    await act(async () => {
      await result.current.handleSubmit((data: any) => {
        expect(data).toEqual({
          test: 'data',
          deep: {
            nested: undefined,
            values: '5',
          },
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('not pass default value when field is not registered', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string; deep: { nested: string; values: string } }>({
        mode: VALIDATION_MODE.onSubmit,
        defaultValues: {
          test: 'data',
          deep: {
            values: '5',
          },
        },
      }),
    );

    await act(async () => {
      await result.current.handleSubmit((data: any) => {
        expect(data).toEqual({
          test: 'data',
          deep: {
            values: '5',
          },
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('not provide reference to _formValues as data', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string; deep: { values: string } }>({
        mode: VALIDATION_MODE.onSubmit,
        defaultValues: {
          test: 'data',
          deep: {
            values: '5',
          },
        },
      }),
    );

    await act(async () => {
      await result.current.handleSubmit((data: any) => {
        data.deep.values = '12';
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    await act(async () => {
      await result.current.handleSubmit((data: any) => {
        expect(data.deep).toEqual({ values: '5' });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('not invoke callback when there are errors', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());

    result.current.register('test', { required: true });

    const callback = jest.fn();

    await act(async () => {
      await result.current.handleSubmit(callback)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
    expect(callback).not.toHaveBeenCalled();
  });

  it('not focus if errors is exist', async () => {
    const focus = jest.fn();
    const { result } = renderHook(() => useForm<{ test: string }>());
    const { ref } = result.current.register('test', { required: true });

    result.current.formState;

    isFunction(ref) &&
      ref({
        focus,
      });

    const callback = jest.fn();
    await act(async () => {
      await result.current.handleSubmit(callback)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(callback).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
    expect(result.current.control._formState.errors?.test?.type).toBe(
      'required',
    );
  });

  it('focus the first focusable invalid field when a hidden input is also invalid', async () => {
    const App = () => {
      const { register, handleSubmit } = useForm<{
        location: string;
        name: string;
      }>();

      return (
        <form onSubmit={handleSubmit(noop)}>
          <input
            type="hidden"
            {...register('location', {
              validate: (value) => !!value || 'pick a location',
            })}
          />
          <input aria-label="name" {...register('name', { required: true })} />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    expect(screen.getByLabelText('name')).toHaveFocus();

    // handleSubmit focuses the error again after a timeout
    await act(() => new Promise((resolve) => setTimeout(resolve)));

    expect(screen.getByLabelText('name')).toHaveFocus();
  });

  it('skips a hidden Controller when focusing the first error', async () => {
    const App = () => {
      const { control, handleSubmit } = useForm({
        defaultValues: { location: '', name: '' },
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <Controller
            name="location"
            control={control}
            rules={{ required: true }}
            render={({ field }) => <input type="hidden" {...field} />}
          />
          <Controller
            name="name"
            control={control}
            rules={{ required: true }}
            render={({ field }) => <input aria-label="name" {...field} />}
          />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    expect(screen.getByLabelText('name')).toHaveFocus();
  });

  it('focus the first enabled invalid field when a disabled Controller is also invalid', async () => {
    const App = () => {
      const { control, handleSubmit } = useForm<{
        sku: string;
        name: string;
      }>({
        resolver: async () => ({
          values: {},
          errors: {
            sku: { type: 'required', message: 'sku is required' },
            name: { type: 'required', message: 'name is required' },
          },
        }),
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <Controller
            control={control}
            name="sku"
            disabled
            render={({ field }) => <input aria-label="sku" {...field} />}
          />
          <Controller
            control={control}
            name="name"
            render={({ field }) => <input aria-label="name" {...field} />}
          />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    expect(screen.getByLabelText('name')).toHaveFocus();

    // handleSubmit focuses the error again after a timeout
    await act(() => new Promise((resolve) => setTimeout(resolve)));

    expect(screen.getByLabelText('name')).toHaveFocus();
  });

  it('not focus if shouldFocusError is false', async () => {
    const mockFocus = jest.spyOn(HTMLInputElement.prototype, 'focus');

    const { result } = renderHook(() =>
      useForm<{ test: string }>({ shouldFocusError: false }),
    );

    result.current.register('test', { required: true });
    result.current.formState;

    const callback = jest.fn();
    await act(async () => {
      await result.current.handleSubmit(callback)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(callback).not.toHaveBeenCalled();
    expect(mockFocus).not.toHaveBeenCalled();
    expect(result.current.control._formState.errors?.test?.type).toBe(
      'required',
    );
  });

  it.each(['radio', 'checkbox'] as const)(
    'report native validation on an enabled %s when the first option is disabled',
    async (type) => {
      const onSubmit = jest.fn();
      const message = 'Choose an available option';

      const App = () => {
        const { register, handleSubmit } = useForm<{
          choice: string | string[];
        }>({
          defaultValues: { choice: type === 'checkbox' ? [] : '' },
          shouldUseNativeValidation: true,
        });

        return (
          <form noValidate onSubmit={handleSubmit(onSubmit)}>
            <input
              aria-label="Unavailable"
              type={type}
              value="unavailable"
              disabled
              {...register('choice', { required: message })}
            />
            <input
              aria-label="Available"
              type={type}
              value="available"
              {...register('choice', { required: message })}
            />
            <button>Submit</button>
          </form>
        );
      };

      render(<App />);

      const disabled = screen.getByRole(type, {
        name: 'Unavailable',
      }) as HTMLInputElement;
      const enabled = screen.getByRole(type, {
        name: 'Available',
      }) as HTMLInputElement;
      const disabledReport = jest.spyOn(disabled, 'reportValidity');
      const enabledReport = jest.spyOn(enabled, 'reportValidity');

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(enabledReport).toHaveBeenCalledTimes(1));

      expect(disabledReport).not.toHaveBeenCalled();
      expect(enabled.validationMessage).toBe(message);
      expect(disabled.validity.customError).toBe(true);
      expect(onSubmit).not.toHaveBeenCalled();

      fireEvent.click(enabled);
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));

      expect(onSubmit.mock.calls[0][0]).toEqual({
        choice: type === 'checkbox' ? ['available'] : 'available',
      });
      expect(enabled.validationMessage).toBe('');
      expect(disabled.validity.customError).toBe(false);
      expect(disabledReport).not.toHaveBeenCalled();
    },
  );

  it('submit a checkbox group with array default values and native validation', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const { register, handleSubmit } = useForm<{ tags: string[] }>({
        shouldUseNativeValidation: true,
        defaultValues: { tags: ['a'] },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <input type="checkbox" value="a" {...register('tags')} />
          <input type="checkbox" value="b" {...register('tags')} />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['typing with reValidateMode onSubmit', { reValidateMode: 'onSubmit' }],
    ['typing after trigger', {}],
    ['setValue', {}],
    ['setValues', {}],
  ] as const)(
    'submit again after %s fixes a field with a native validation message',
    async (action, options) => {
      const onSubmit = jest.fn();

      const App = () => {
        const { register, handleSubmit, setValue, setValues, trigger } =
          useForm({
            ...options,
            shouldUseNativeValidation: true,
            defaultValues: { city: '', zip: '' },
          });

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            <input {...register('city', { required: 'required' })} />
            <input {...register('zip')} />
            <button>submit</button>
            <button type="button" onClick={() => trigger('city')}>
              trigger
            </button>
            <button type="button" onClick={() => setValue('city', 'Paris')}>
              setValue
            </button>
            <button type="button" onClick={() => setValues({ city: 'Paris' })}>
              setValues
            </button>
          </form>
        );
      };

      render(<App />);

      const [city, zip] = screen.getAllByRole<HTMLInputElement>('textbox');
      const submit = screen.getByRole('button', { name: 'submit' });

      fireEvent.click(
        action === 'typing after trigger'
          ? screen.getByRole('button', { name: 'trigger' })
          : submit,
      );
      await waitFor(() => expect(city.validationMessage).toBe('required'));

      fireEvent.change(zip, { target: { value: '75001' } });
      expect(city.validationMessage).toBe('required');

      if (action === 'setValue' || action === 'setValues') {
        fireEvent.click(screen.getByRole('button', { name: action }));
      } else {
        fireEvent.change(city, { target: { value: 'Paris' } });
      }
      fireEvent.click(submit);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toEqual({
        city: 'Paris',
        zip: '75001',
      });
    },
  );

  it('keep the native validation message when setValue does not change the value', async () => {
    const { result } = renderHook(() =>
      useForm({
        shouldUseNativeValidation: true,
        defaultValues: { city: '' },
      }),
    );
    const input = document.createElement('input');
    const { ref, name } = result.current.register('city', {
      required: 'required',
    });
    input.name = name;
    ref(input);

    await act(async () => {
      await result.current.trigger('city');
      result.current.setValue('city', '');
    });

    expect(input.validationMessage).toBe('required');
  });

  it('keep the native validation message of an unchanged field when setValue changes its sibling', async () => {
    const App = () => {
      const { register, setValue, trigger } = useForm({
        shouldUseNativeValidation: true,
        defaultValues: { address: { city: '', zip: '' } },
      });

      return (
        <form>
          <input {...register('address.city', { required: 'required' })} />
          <input {...register('address.zip')} />
          <button type="button" onClick={() => trigger()}>
            trigger
          </button>
          <button
            type="button"
            onClick={() => setValue('address', { city: '', zip: '75001' })}
          >
            set zip
          </button>
          <button
            type="button"
            onClick={() => setValue('address', { city: 'Paris', zip: '75001' })}
          >
            set city
          </button>
        </form>
      );
    };

    render(<App />);

    const [city, zip] = screen.getAllByRole<HTMLInputElement>('textbox');

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    await waitFor(() => expect(city.validationMessage).toBe('required'));

    fireEvent.click(screen.getByRole('button', { name: 'set zip' }));
    expect(zip.value).toBe('75001');
    expect(city.validationMessage).toBe('required');

    fireEvent.click(screen.getByRole('button', { name: 'set city' }));
    expect(city.validationMessage).toBe('');
  });

  it('submit again after setValue fixes a field while its error is delayed', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const {
        register,
        handleSubmit,
        setValue,
        formState: { errors },
      } = useForm({
        mode: 'onChange',
        delayError: 10000,
        shouldUseNativeValidation: true,
        defaultValues: { city: 'Rome' },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <input {...register('city', { required: 'required' })} />
          <p>{errors.city ? 'error' : 'no error'}</p>
          <button type="button" onClick={() => setValue('city', 'Paris')}>
            setValue
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    const city = screen.getByRole<HTMLInputElement>('textbox');

    fireEvent.change(city, { target: { value: '' } });
    await waitFor(() => expect(city.validationMessage).toBe('required'));
    screen.getByText('no error');

    fireEvent.click(screen.getByRole('button', { name: 'setValue' }));
    expect(city.validationMessage).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ city: 'Paris' });
  });

  it('keep the native validation message when an option is added to a radio group', async () => {
    const App = () => {
      const { register, trigger } = useForm({
        shouldUseNativeValidation: true,
        defaultValues: { size: '' },
      });
      const [options, setOptions] = React.useState(['small']);

      return (
        <form>
          {options.map((option) => (
            <input
              key={option}
              type="radio"
              value={option}
              {...register('size', { required: 'required' })}
            />
          ))}
          <button type="button" onClick={() => trigger()}>
            trigger
          </button>
          <button type="button" onClick={() => setOptions(['small', 'large'])}>
            add
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLInputElement>('radio').validationMessage,
      ).toBe('required'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'add' }));
    const [small] = screen.getAllByRole<HTMLInputElement>('radio');
    expect(small.validationMessage).toBe('required');
  });

  it('keep a native validation message set by the app', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const { register, handleSubmit, setValue, trigger } = useForm({
        shouldUseNativeValidation: true,
        defaultValues: { address: { city: '', zip: '' } },
      });

      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <input {...register('address.city', { required: 'required' })} />
          <input
            {...register('address.zip', {
              onChange: (e) => e.target.setCustomValidity('unknown zip'),
            })}
          />
          <button>submit</button>
          <button type="button" onClick={() => trigger()}>
            trigger
          </button>
          <button
            type="button"
            onClick={() => setValue('address', { city: 'Paris', zip: '1' })}
          >
            setValue
          </button>
        </form>
      );
    };

    render(<App />);

    const [city, zip] = screen.getAllByRole<HTMLInputElement>('textbox');

    fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
    await waitFor(() => expect(city.validationMessage).toBe('required'));

    fireEvent.change(zip, { target: { value: '0' } });
    expect(zip.validationMessage).toBe('unknown zip');

    fireEvent.click(screen.getByRole('button', { name: 'setValue' }));
    expect(city.validationMessage).toBe('');
    expect(zip.validationMessage).toBe('unknown zip');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('avoid re-focusing with native validation on submit', async () => {
    jest.useFakeTimers();

    const firstFocus = jest.fn();
    const lastFocus = jest.fn();

    const { result } = renderHook(() =>
      useForm<{ firstName: string; lastName: string }>({
        shouldUseNativeValidation: true,
        resolver: (_, __, options) => {
          for (const key of ['firstName', 'lastName'] as const) {
            const ref = options.fields[key].ref;
            ref.setCustomValidity?.('required');
            ref.reportValidity?.();
          }

          return {
            values: {},
            errors: {
              firstName: { type: 'required' },
              lastName: { type: 'required' },
            },
          };
        },
      }),
    );

    const first = result.current.register('firstName');
    const last = result.current.register('lastName');

    first.ref({
      name: 'firstName',
      focus: firstFocus,
      setCustomValidity: noop,
      reportValidity: noop,
    });
    last.ref({
      name: 'lastName',
      focus: lastFocus,
      setCustomValidity: noop,
      reportValidity: noop,
    });

    await act(async () => {
      await result.current.handleSubmit(noop)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    await act(async () => {
      jest.runOnlyPendingTimers();
    });

    expect(firstFocus).toHaveBeenCalledTimes(0);
    expect(lastFocus).not.toHaveBeenCalled();

    jest.useRealTimers();
  });

  it.each([
    ['change', 'change', 'ready', 'Taken', ''],
    ['change', 'change', 'taken', true, 'Taken'],
    ['change', 'change', 'slow', 'Taken', ''],
    ['change', 'trigger', 'slow', 'Taken', ''],
    ['trigger', 'change', 'ready', 'Taken', ''],
    ['trigger', 'change', 'taken', true, 'Taken'],
    ['trigger', 'trigger', 'slow', 'Taken', ''],
    ['form', 'change', 'ready', 'Taken', ''],
    ['form', 'change', 'taken', true, 'Taken'],
    ['change', 'setValue', 'ready', 'Taken', ''],
    ['trigger', 'setValue', 'ready', 'Taken', ''],
    ['change', 'setValue', 'slow', 'Taken', ''],
  ] as const)(
    'ignores a stale %s after a later %s with value %s',
    async (start, action, value, delayed, expected) => {
      let finish!: (result: string | boolean) => void;
      const pending = new Promise<string | boolean>((resolve) => {
        finish = resolve;
      });
      const { result } = renderHook(() =>
        useForm<{ title: string }>({ shouldUseNativeValidation: true }),
      );
      const input = document.createElement('input');
      const field = result.current.register('title', {
        validate: jest
          .fn()
          .mockReturnValueOnce('Required')
          .mockReturnValueOnce(pending)
          .mockReturnValue(expected || true),
      });
      input.name = field.name;
      field.ref(input);
      const change = (text: string) => {
        input.value = text;
        return field.onChange({ target: input, type: 'change' });
      };

      await act(async () => {
        await result.current.handleSubmit(noop)();
        if (start === 'form') {
          void result.current.formState.isValid;
        }
        if (start !== 'change') {
          result.current.setValue('title', 'slow');
        }
        const first =
          start === 'change'
            ? change('slow')
            : result.current.trigger(start === 'form' ? undefined : 'title');
        if (action === 'trigger') {
          await result.current.trigger('title');
        } else if (action === 'setValue') {
          if (value === 'slow') {
            result.current.setValue('title', 'ready');
          }
          result.current.setValue('title', value);
        } else {
          if (value === 'slow') {
            await change('ready');
          }
          await change(value);
        }
        const report = jest.spyOn(input, 'reportValidity');
        finish(delayed);
        await first;
        expect(report).not.toHaveBeenCalled();
      });

      expect(input.validationMessage).toBe(expected);
      if (start === 'form') {
        expect(result.current.formState.isValid).toBe(!expected);
      }
      expect(result.current.getFieldState('title').error?.message || '').toBe(
        action === 'setValue' ? 'Required' : expected,
      );
    },
  );

  it.each(['', 'Manual', 'Locked'])(
    'keeps the correct native message "%s" when setValue cancels a pending check on a controlled input',
    async (message) => {
      let finish!: (error: string) => void;
      const pending = new Promise<string>((resolve) => {
        finish = resolve;
      });
      const { result } = renderHook(() =>
        useForm<{ title: string }>({
          defaultValues: { title: '' },
          shouldUseNativeValidation: true,
        }),
      );
      render(
        <Controller
          control={result.current.control}
          name="title"
          rules={{ required: 'Required', validate: () => pending }}
          render={({ field }) => <input {...field} />}
        />,
      );
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => {
        await result.current.handleSubmit(noop)();
      });
      expect(input.validationMessage).toBe('Required');

      await act(async () => {
        fireEvent.change(input, { target: { value: ' draft ' } });
        if (message === 'Locked') {
          result.current.setError('title', { type: 'server', message });
        }
        if (message) {
          input.setCustomValidity(message);
        }
        result.current.setValue('title', 'draft');
        expect(input.validationMessage).toBe(message);
        finish('Taken');
        await pending;
      });

      expect(input.value).toBe('draft');
      expect(input.validationMessage).toBe(message);
    },
  );

  it('keeps native validation when setValue updates a field during form validation', async () => {
    const { result } = renderHook(() =>
      useForm<{ title: string }>({
        shouldUseNativeValidation: true,
        validate: () => true,
      }),
    );
    const input = document.createElement('input');
    const field = result.current.register('title', {
      validate: (value) => value === 'ready' || 'Taken',
    });
    input.name = field.name;
    field.ref(input);

    await act(async () => {
      await result.current.handleSubmit(noop)();
    });
    expect(input.validationMessage).toBe('Taken');

    await act(async () => {
      input.value = 'draft';
      const change = field.onChange({ target: input, type: 'change' });
      result.current.setValue('title', 'ready');
      result.current.setError('title', { type: 'server', message: 'Reserved' });
      await change;
    });

    expect(input.validationMessage).toBe('');
    expect(result.current.getFieldState('title').error?.message).toBe(
      'Reserved',
    );
  });

  it('stop at the first invalid field with native validation', async () => {
    const { result } = renderHook(() =>
      useForm<{ firstName: string; lastName: string }>({
        shouldUseNativeValidation: true,
      }),
    );

    result.current.register('firstName', { required: true });
    result.current.register('lastName', { required: true });

    await act(async () => {
      await result.current.handleSubmit(noop)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(result.current.control._formState.errors.firstName?.type).toBe(
      'required',
    );
    expect(result.current.control._formState.errors.lastName).toBeUndefined();
  });

  it('stop at the first invalid nested field with native validation', async () => {
    const { result } = renderHook(() =>
      useForm<{ user: { firstName: string }; lastName: string }>({
        shouldUseNativeValidation: true,
      }),
    );

    const firstNameReportValidity = jest.fn();
    const lastNameReportValidity = jest.fn();

    result.current.register('user.firstName', { required: 'first name' }).ref({
      name: 'user.firstName',
      setCustomValidity: noop,
      reportValidity: firstNameReportValidity,
    });
    result.current.register('lastName', { required: 'last name' }).ref({
      name: 'lastName',
      setCustomValidity: noop,
      reportValidity: lastNameReportValidity,
    });

    await act(async () => {
      await result.current.handleSubmit(noop)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(firstNameReportValidity).toHaveBeenCalled();
    expect(lastNameReportValidity).not.toHaveBeenCalled();
    expect(result.current.control._formState.errors.user?.firstName?.type).toBe(
      'required',
    );
    expect(result.current.control._formState.errors.lastName).toBeUndefined();
  });

  it('keep validating after a valid nested field with native validation', async () => {
    const { result } = renderHook(() =>
      useForm<{ user: { firstName: string }; lastName: string }>({
        shouldUseNativeValidation: true,
        defaultValues: { user: { firstName: 'bill' } },
      }),
    );

    result.current.register('user.firstName', { required: true });
    result.current.register('lastName', { required: true });

    await act(async () => {
      await result.current.handleSubmit(noop)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(result.current.control._formState.errors.user).toBeUndefined();
    expect(result.current.control._formState.errors.lastName?.type).toBe(
      'required',
    );
  });

  it('stop at the first invalid field when native validation is set on useForm with a formControl', async () => {
    const { formControl } = createFormControl<{
      firstName: string;
      lastName: string;
    }>();

    const { result } = renderHook(() =>
      useForm<{ firstName: string; lastName: string }>({
        formControl,
        shouldUseNativeValidation: true,
      }),
    );

    result.current.register('firstName', { required: true });
    result.current.register('lastName', { required: true });

    await act(async () => {
      await result.current.handleSubmit(noop)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(result.current.control._formState.errors.firstName?.type).toBe(
      'required',
    );
    expect(result.current.control._formState.errors.lastName).toBeUndefined();
  });

  it('report every invalid field once native validation is turned off', async () => {
    const { result, rerender } = renderHook(
      ({ shouldUseNativeValidation }) =>
        useForm<{ firstName: string; lastName: string }>({
          shouldUseNativeValidation,
        }),
      { initialProps: { shouldUseNativeValidation: true } },
    );

    rerender({ shouldUseNativeValidation: false });

    result.current.register('firstName', { required: true });
    result.current.register('lastName', { required: true });

    await act(async () => {
      await result.current.handleSubmit(noop)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(result.current.control._formState.errors.firstName?.type).toBe(
      'required',
    );
    expect(result.current.control._formState.errors.lastName?.type).toBe(
      'required',
    );
  });

  it('submit form data when inputs are removed', async () => {
    const { result, unmount } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );

    result.current.register('test');
    result.current.setValue('test', 'test');

    unmount();

    await act(async () =>
      result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: 'test',
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent),
    );
  });

  it('invoke onSubmit callback and reset nested errors when submit with valid form values', async () => {
    const callback = jest.fn();
    const { result } = renderHook(() =>
      useForm<{
        test: { firstName: string; lastName: string }[];
      }>(),
    );
    const validate = () => {
      return !!result.current
        .getValues()
        .test.some(({ firstName }) => firstName);
    };

    result.current.register('test.0.firstName', {
      validate,
    });
    result.current.register('test.0.lastName', {
      validate,
    });
    result.current.register('test.1.firstName', {
      validate,
    });
    result.current.register('test.1.lastName', {
      validate,
    });

    await act(async () => {
      await result.current.handleSubmit(callback)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(callback).not.toHaveBeenCalled();

    result.current.setValue('test.0.firstName', 'test');

    await act(async () => {
      await result.current.handleSubmit(callback)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(callback).toHaveBeenCalled();
  });

  it('bubble the error up when an error occurs in the provided handleSubmit function by leaving formState flags in a consistent state', async () => {
    const errorMsg = 'this is an error';
    const App = () => {
      const [error, setError] = React.useState('');
      const {
        register,
        handleSubmit,
        formState: {
          isSubmitting,
          isSubmitted,
          isSubmitSuccessful,
          submitCount,
        },
      } = useForm();

      const rejectPromiseFn = jest.fn().mockRejectedValue(new Error(errorMsg));

      return (
        <form>
          <input {...register('test')} />
          <p>{error}</p>
          <p>isSubmitting : {isSubmitting ? 'true' : 'false'}</p>
          <p>isSubmitted : {isSubmitted ? 'true' : 'false'}</p>
          <p>isSubmitSuccessful : {isSubmitSuccessful ? 'true' : 'false'}</p>
          <p>submitCount : {submitCount}</p>
          <button
            type={'button'}
            onClick={() =>
              handleSubmit(rejectPromiseFn)().catch((err) =>
                setError(err.message),
              )
            }
          >
            Submit
          </button>
        </form>
      );
    };

    render(<App />);
    expect(await screen.findByText('isSubmitting : false')).toBeVisible();
    expect(await screen.findByText('isSubmitted : false')).toBeVisible();
    expect(await screen.findByText('isSubmitSuccessful : false')).toBeVisible();
    expect(await screen.findByText('submitCount : 0')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText(errorMsg)).toBeVisible();
    expect(await screen.findByText('isSubmitting : false')).toBeVisible();
    expect(await screen.findByText('isSubmitted : true')).toBeVisible();
    expect(await screen.findByText('isSubmitSuccessful : false')).toBeVisible();
    expect(await screen.findByText('submitCount : 1')).toBeVisible();
  });

  it.each(['throws', 'rejects'] as const)(
    'preserve the original error and only settle isSubmitting when onInvalid %s',
    async (failureType) => {
      const expectedError = new Error(`onInvalid ${failureType}`);
      const { result } = renderHook(() => useFormWithSubmitState());

      result.current.methods.register('test', { required: 'required' });
      const onInvalid =
        failureType === 'throws'
          ? () => {
              throw expectedError;
            }
          : async () => {
              throw expectedError;
            };

      const error = await captureError(() =>
        result.current.methods.handleSubmit(noop, onInvalid)(),
      );

      expect(error).toBe(expectedError);
      expect(result.current.state).toEqual({
        ...exceptionalSubmitState,
        errors: {
          test: expect.objectContaining({
            type: 'required',
            message: 'required',
          }),
        },
      });
    },
  );

  it.each(['throws', 'rejects'] as const)(
    'preserve the original error and only settle isSubmitting when the resolver %s',
    async (failureType) => {
      const expectedError = new Error(`resolver ${failureType}`);
      const resolver =
        failureType === 'throws'
          ? () => {
              throw expectedError;
            }
          : async () => {
              throw expectedError;
            };
      const { result } = renderHook(() => useFormWithSubmitState({ resolver }));

      result.current.methods.register('test');
      const error = await captureError(() =>
        result.current.methods.handleSubmit(noop)(),
      );

      expect(error).toBe(expectedError);
      expect(result.current.state).toEqual({
        ...exceptionalSubmitState,
        errors: {},
      });
    },
  );

  it.each(['throws', 'rejects'] as const)(
    'preserve the original error and only settle isSubmitting when a validator %s',
    async (failureType) => {
      const expectedError = new Error(`validator ${failureType}`);
      const { result } = renderHook(() => useFormWithSubmitState());
      const validate =
        failureType === 'throws'
          ? () => {
              throw expectedError;
            }
          : async () => {
              throw expectedError;
            };

      result.current.methods.register('test', { validate });
      const error = await captureError(() =>
        result.current.methods.handleSubmit(noop)(),
      );

      expect(error).toBe(expectedError);
      expect(result.current.state).toEqual({
        ...exceptionalSubmitState,
        errors: {},
      });
    },
  );

  describe.each(['throws', 'rejects'] as const)(
    'when onValid %s',
    (failureType) => {
      it.each([undefined, null, false, 0, ''])(
        'preserves a falsy failure reason (%s) and marks submission unsuccessful',
        async (failure) => {
          const { result } = renderHook(() => useFormWithSubmitState());
          const onValid =
            failureType === 'throws'
              ? () => {
                  throw failure;
                }
              : () => Promise.reject(failure);
          const settled = await act(async () =>
            Promise.allSettled([
              result.current.methods.handleSubmit(onValid)(),
            ]),
          );

          expect(result.current.state).toEqual({
            isSubmitting: false,
            isSubmitted: true,
            isSubmitSuccessful: false,
            submitCount: 1,
            errors: {},
          });
          expect(settled).toEqual([{ status: 'rejected', reason: failure }]);
        },
      );
    },
  );

  it('preserve a falsy value thrown by onInvalid', async () => {
    const { result } = renderHook(() => useFormWithSubmitState());

    result.current.methods.register('test', { required: true });
    const error = await captureError(() =>
      result.current.methods.handleSubmit(noop, () => {
        throw 0;
      })(),
    );

    expect(error).toBe(0);
  });

  it('not publish submit cleanup after reset supersedes validation', async () => {
    const expectedError = new Error('resolver failed after reset');
    let rejectResolver!: (error: Error) => void;
    const { handleSubmit, reset, subscribe } =
      createFormControl<TestFormValues>({
        defaultValues: { test: 'before' },
        resolver: () =>
          new Promise((_, reject) => {
            rejectResolver = reject;
          }),
      });
    const onValid = jest.fn();
    const onInvalid = jest.fn();
    const subscriber = jest.fn();
    const unsubscribe = subscribe({
      formState: { isSubmitting: true },
      callback: subscriber,
    });

    const submitPromise = handleSubmit(onValid, onInvalid)();

    reset({ test: 'after' });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining(exceptionalSubmitState),
    );
    subscriber.mockClear();

    rejectResolver(expectedError);
    await expect(submitPromise).rejects.toBe(expectedError);

    expect(subscriber).not.toHaveBeenCalled();
    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).not.toHaveBeenCalled();
    unsubscribe();
  });

  describe('with validationSchema', () => {
    it('invoke callback when error not found', async () => {
      const resolver = async (data: any) => {
        return {
          values: data,
          errors: {},
        };
      };

      const { result } = renderHook(() =>
        useForm<{ test: string }>({
          mode: VALIDATION_MODE.onSubmit,
          resolver,
        }),
      );

      result.current.register('test', { required: true });

      const callback = jest.fn();

      await act(async () => {
        await result.current.handleSubmit(callback)({
          preventDefault: noop,
          persist: noop,
        } as React.SyntheticEvent);
      });
      expect(callback).toHaveBeenCalled();
    });

    it('invoke callback with transformed values', async () => {
      const resolver = async () => {
        return {
          values: { test: 'test' },
          errors: {},
        };
      };

      const { result } = renderHook(() =>
        useForm<{ test: string }>({
          mode: VALIDATION_MODE.onSubmit,
          resolver,
        }),
      );

      result.current.register('test', { required: true });

      const callback = jest.fn();

      await act(async () => {
        await result.current.handleSubmit(callback)({
          preventDefault: noop,
          persist: noop,
        } as React.SyntheticEvent);
      });
      expect(callback.mock.calls[0][0]).toEqual({ test: 'test' });
    });
  });

  describe('with disabled fields and transformed values', () => {
    it.each([null, undefined])(
      'submit a transformed %s value when a field is disabled',
      async (transformed) => {
        const { result } = renderHook(() => {
          const methods = useForm<TestFormValues, unknown, typeof transformed>({
            defaultValues: { test: 'disabled' },
            resolver: () => ({ values: transformed, errors: {} }),
          });
          methods.register('test', { disabled: true });
          return methods;
        });
        result.current.formState.isSubmitting;
        result.current.formState.isSubmitted;
        result.current.formState.isSubmitSuccessful;
        result.current.formState.submitCount;
        const callback = jest.fn(() => 'submitted');
        let returned: string | undefined;

        await act(async () => {
          returned = await result.current.handleSubmit(callback)();
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(transformed, undefined);
        expect(returned).toBe('submitted');
        expect(result.current.formState).toMatchObject({
          isSubmitting: false,
          isSubmitted: true,
          isSubmitSuccessful: true,
          submitCount: 1,
        });
      },
    );

    it.each(['slug-value', 42, true])(
      'submit a transformed primitive %s when a field is disabled',
      async (transformed) => {
        const { result } = renderHook(() => {
          const methods = useForm<{ '0': string }, unknown, typeof transformed>(
            {
              resolver: () => ({ values: transformed, errors: {} }),
            },
          );
          methods.register('0', { disabled: true });
          return methods;
        });
        const callback = jest.fn();

        await act(async () => {
          await result.current.handleSubmit(callback)();
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(transformed, undefined);
      },
    );

    it('still remove disabled fields from an object returned by the resolver', async () => {
      const transformed = {
        test: 'disabled',
        enabled: 'retained',
        nested: { test: 'disabled', enabled: 'retained' },
      };
      const { result } = renderHook(() => {
        const methods = useForm<typeof transformed>({
          resolver: () => ({ values: transformed, errors: {} }),
        });
        methods.register('test', { disabled: true });
        methods.register('nested.test', { disabled: true });
        return methods;
      });
      const callback = jest.fn();

      await act(async () => {
        await result.current.handleSubmit(callback)();
      });

      expect(callback).toHaveBeenCalledWith(
        { enabled: 'retained', nested: { enabled: 'retained' } },
        undefined,
      );
      expect(transformed).toEqual({
        test: 'disabled',
        enabled: 'retained',
        nested: { test: 'disabled', enabled: 'retained' },
      });
    });

    it.each([
      ['string', 'transformed-primitive'],
      ['number', 42],
      ['boolean', true],
    ])(
      'submit a transformed %s value when a field with numeric name is disabled',
      async (_, transformed) => {
        type TestFormValues = { '0': string };
        const { result } = renderHook(() => {
          const methods = useForm<TestFormValues, unknown, typeof transformed>({
            defaultValues: { '0': 'disabled' },
            resolver: () => ({ values: transformed, errors: {} }),
          });
          methods.register('0', { disabled: true });
          return methods;
        });
        const callback = jest.fn();

        await act(async () => {
          await result.current.handleSubmit(callback)();
        });

        expect(callback).toHaveBeenCalledWith(transformed, undefined);
      },
    );
  });

  describe('with onInvalid callback', () => {
    it('invoke the onValid callback when validation pass', async () => {
      const { result } = renderHook(() => useForm());
      const onValidCallback = jest.fn();
      const onInvalidCallback = jest.fn();

      await act(async () => {
        await result.current.handleSubmit(
          onValidCallback,
          onInvalidCallback,
        )({
          preventDefault: noop,
          persist: noop,
        } as React.SyntheticEvent);
      });
      expect(onValidCallback).toHaveBeenCalledTimes(1);
      expect(onInvalidCallback).not.toHaveBeenCalledTimes(1);
    });

    it('invoke the onInvalid callback when validation failed', async () => {
      const { result } = renderHook(() =>
        useForm<{
          test: string;
        }>(),
      );
      result.current.register('test', { required: true });
      const onValidCallback = jest.fn();
      const onInvalidCallback = jest.fn();

      await act(async () => {
        await result.current.handleSubmit(
          onValidCallback,
          onInvalidCallback,
        )({
          preventDefault: noop,
          persist: noop,
        } as React.SyntheticEvent);
      });

      expect(onValidCallback).not.toHaveBeenCalledTimes(1);
      expect(onInvalidCallback).toHaveBeenCalledTimes(1);
    });
  });

  it('not provide internal errors reference to onInvalid callback', async () => {
    const { result } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );
    result.current.register('test', { required: true });

    await act(async () => {
      await result.current.handleSubmit(noop, (errors) => {
        Object.freeze(errors);
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    await act(async () => {
      expect(() =>
        result.current.setError('test', { message: 'Not enough', type: 'min' }),
      ).not.toThrow();
    });
  });

  it('be able to submit correctly when errors contains empty array object', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const { register, control, handleSubmit } = useForm({
        defaultValues: {
          test: [{ name: '1234' }],
        },
        mode: 'onChange',
      });
      const { fields, remove } = useFieldArray({ control, name: 'test' });

      return (
        <form
          onSubmit={handleSubmit(() => {
            onSubmit();
          })}
        >
          {fields.map((field, index) => {
            return (
              <input
                key={field.id}
                {...register(`test.${index}.name`, { required: true })}
              />
            );
          })}

          <button type={'button'} onClick={() => remove(0)}>
            remove
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('be able to submit correctly when errors contains empty array object and errors state is subscribed', async () => {
    const onSubmit = jest.fn();

    const App = () => {
      const {
        register,
        control,
        handleSubmit,
        formState: { errors },
      } = useForm({
        defaultValues: {
          test: [{ name: '1234' }],
        },
        mode: 'onChange',
      });
      const { fields, remove } = useFieldArray({ control, name: 'test' });

      return (
        <>
          <p>Number of errors: {Object.keys(errors).length}</p>
          <form
            onSubmit={handleSubmit(() => {
              onSubmit();
            })}
          >
            {fields.map((field, index) => {
              return (
                <input
                  key={field.id}
                  {...register(`test.${index}.name`, { required: true })}
                />
              );
            })}

            <button type={'button'} onClick={() => remove(0)}>
              remove
            </button>
            <button>submit</button>
          </form>
        </>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '',
      },
    });

    expect(await screen.findByText('Number of errors: 1')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('not invoke onValid when the resolver reports a root-level error', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string }>({
        resolver: async () => ({
          values: {},
          errors: {
            root: {
              type: 'cross-field',
              message: 'passwords do not match',
            },
          },
        }),
      }),
    );

    result.current.register('test');

    const onValid = jest.fn();
    const onInvalid = jest.fn();

    await act(async () => {
      await result.current.handleSubmit(
        onValid,
        onInvalid,
      )({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(onInvalid.mock.calls[0][0]).toEqual({
      root: {
        type: 'cross-field',
        message: 'passwords do not match',
      },
    });
  });

  it('still clear a manually set root error on submit without a resolver', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());

    result.current.register('test');
    result.current.setValue('test', 'test');

    await act(async () => {
      result.current.setError('root.server', {
        type: 'server',
        message: 'stale server error',
      });
    });

    const onValid = jest.fn();

    await act(async () => {
      await result.current.handleSubmit(onValid)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    expect(onValid).toHaveBeenCalledTimes(1);
    expect(result.current.getFieldState('test').error).toBeUndefined();
  });

  it('ignore a stale resolver result when reset() runs mid-submit', async () => {
    let resolveResolver!: (v: { errors: any; values: any }) => void;
    const resolver = jest.fn(
      () =>
        new Promise<{ errors: any; values: any }>((resolve) => {
          resolveResolver = resolve;
        }),
    );
    const { result } = renderHook(() =>
      useForm({ defaultValues: { test: 'before' }, resolver }),
    );

    const onValid = jest.fn();
    const onInvalid = jest.fn();

    let submitPromise: Promise<unknown>;
    await act(async () => {
      submitPromise = result.current.handleSubmit(
        onValid,
        onInvalid,
      )({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    await act(async () => {
      result.current.reset({ test: 'after' });
    });

    await act(async () => {
      resolveResolver({
        errors: { test: { type: 'validate', message: 'stale' } },
        values: { test: 'before' },
      });
      await submitPromise;
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).not.toHaveBeenCalled();
    expect(result.current.formState.errors).toEqual({});
    expect(result.current.formState.submitCount).toBe(0);
    expect(result.current.formState.isSubmitted).toBe(false);
    expect(result.current.getValues()).toEqual({ test: 'after' });
  });

  it('not invoke onValid with stale values when reset() runs mid-submit', async () => {
    let resolveResolver!: (v: { errors: any; values: any }) => void;
    const resolver = jest.fn(
      () =>
        new Promise<{ errors: any; values: any }>((resolve) => {
          resolveResolver = resolve;
        }),
    );
    const { result } = renderHook(() =>
      useForm({ defaultValues: { test: 'before' }, resolver }),
    );

    const onValid = jest.fn();

    let submitPromise: Promise<unknown>;
    act(() => {
      submitPromise = result.current.handleSubmit(onValid)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    act(() => {
      result.current.reset({ test: 'after' });
    });

    await act(async () => {
      resolveResolver({ errors: {}, values: { test: 'before' } });
      await submitPromise;
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(result.current.formState.submitCount).toBe(0);
    expect(result.current.formState.isSubmitSuccessful).toBe(false);
  });

  it('ignore a stale built-in validation result when reset() runs mid-submit', async () => {
    let resolveValidate!: (v: true | string) => void;
    const { result } = renderHook(() =>
      useForm({
        defaultValues: { test: 'before' },
      }),
    );

    result.current.register('test', {
      validate: () =>
        new Promise<true | string>((resolve) => {
          resolveValidate = resolve;
        }),
    });

    const onValid = jest.fn();
    const onInvalid = jest.fn();

    let submitPromise: Promise<unknown>;
    await act(async () => {
      submitPromise = result.current.handleSubmit(
        onValid,
        onInvalid,
      )({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    await act(async () => {
      result.current.reset({ test: 'after' });
    });

    await act(async () => {
      resolveValidate('stale');
      await submitPromise;
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).not.toHaveBeenCalled();
    expect(result.current.formState.errors).toEqual({});
    expect(result.current.formState.submitCount).toBe(0);
    expect(result.current.formState.isSubmitted).toBe(false);
    expect(result.current.getValues()).toEqual({ test: 'after' });
  });

  it('validates a required field reset during pending form validation on submit', async () => {
    let resolveForm!: (valid: boolean) => void;
    const form = createFormControl({
      defaultValues: { email: '' },
      validate: () =>
        new Promise<boolean>((resolve) => {
          resolveForm = resolve;
        }),
    });
    form.register('email', { required: 'Email is required' });
    const onValid = jest.fn();
    const onInvalid = jest.fn();

    const submit = form.handleSubmit(onValid, onInvalid)();
    form.resetField('email');
    resolveForm(true);
    await submit;

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(form.getErrors().email?.message).toBe('Email is required');
  });

  it('ignore a stale form-level validate result when reset() runs mid-submit', async () => {
    let resolveValidate!: (v: string | boolean) => void;
    const { result } = renderHook(() =>
      useForm({
        defaultValues: { test: 'before' },
        validate: () =>
          new Promise<string | boolean>((resolve) => {
            resolveValidate = resolve;
          }),
      }),
    );

    const onValid = jest.fn();
    const onInvalid = jest.fn();

    let submitPromise: Promise<unknown>;
    await act(async () => {
      submitPromise = result.current.handleSubmit(
        onValid,
        onInvalid,
      )({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    await act(async () => {
      result.current.reset({ test: 'after' });
    });

    await act(async () => {
      resolveValidate('stale');
      await submitPromise;
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).not.toHaveBeenCalled();
    expect(result.current.formState.errors).toEqual({});
    expect(result.current.formState.submitCount).toBe(0);
    expect(result.current.formState.isSubmitted).toBe(false);
    expect(result.current.getValues()).toEqual({ test: 'after' });
  });

  it('not invoke onValid with stale values when reset() runs mid-submit', async () => {
    let resolveValidate!: (v: true | string) => void;
    const { result } = renderHook(() =>
      useForm({
        defaultValues: { test: 'before' },
      }),
    );

    result.current.register('test', {
      validate: () =>
        new Promise<true | string>((resolve) => {
          resolveValidate = resolve;
        }),
    });

    const onValid = jest.fn();

    let submitPromise: Promise<unknown>;
    act(() => {
      submitPromise = result.current.handleSubmit(onValid)({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });

    act(() => {
      result.current.reset({ test: 'after' });
    });

    await act(async () => {
      resolveValidate(true);
      await submitPromise;
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(result.current.formState.submitCount).toBe(0);
    expect(result.current.formState.isSubmitSuccessful).toBe(false);
  });
});
