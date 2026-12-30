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
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { FormProvider, useFormContext } from '../../useFormContext';
import { useFormState } from '../../useFormState';

describe('getValues', () => {
  it('return defaultValues before inputs mounted', () => {
    let values;

    const Component = () => {
      const { getValues } = useForm({
        defaultValues: {
          test: 'test',
        },
      });

      values = getValues();

      return null;
    };

    const { rerender } = render(<Component />);

    expect(values).toEqual({
      test: 'test',
    });

    rerender(<Component />);

    expect(values).toEqual({
      test: 'test',
    });
  });

  it('call getFieldsValues and return all values', () => {
    const { result } = renderHook(() => useForm<{ test: string }>());
    result.current.register('test');
    result.current.setValue('test', 'test');
    expect(result.current.getValues()).toEqual({ test: 'test' });
  });

  it('get individual field value', () => {
    const { result } = renderHook(() =>
      useForm<{ test: string }>({
        defaultValues: {
          test: '123',
        },
      }),
    );
    result.current.register('test');
    expect(result.current.getValues('test')).toEqual('123');
  });

  it('get all field values', () => {
    const values = {
      test: 'test',
      test1: 'test1',
      test2: 'test2',
    };
    const { result } = renderHook(() =>
      useForm<{ test: string; test1: string; test2: string }>({
        defaultValues: values,
      }),
    );
    result.current.register('test');
    result.current.register('test1');
    result.current.register('test2');

    result.current.setValue('test', 'test');
    result.current.setValue('test1', 'test1');
    result.current.setValue('test2', 'test2');

    expect(result.current.getValues(['test', 'test1', 'test2'])).toEqual([
      'test',
      'test1',
      'test2',
    ]);
  });

  it('get undefined when field not found', () => {
    const { result } = renderHook(() => useForm());

    expect(result.current.getValues('test')).toEqual(undefined);
  });

  it('return fresh containers while preserving nested value references', () => {
    const { result } = renderHook(() =>
      useForm({
        defaultValues: {
          field: 'value',
          user: { name: 'test' },
          items: [{ value: 1 }],
        },
      }),
    );
    const { getValues } = result.current;
    const snapshot = getValues();
    const names = ['user', 'items'] as const;
    const selected = getValues(names);

    expect(snapshot).not.toBe(getValues());
    expect(snapshot.user).toBe(getValues('user'));
    expect(snapshot.items).toBe(getValues('items'));
    expect(selected).not.toBe(getValues(names));
    expect(selected[0]).toBe(snapshot.user);
    expect(selected[1]).toBe(snapshot.items);

    snapshot.field = 'changed outside the form';

    expect(getValues('field')).toBe('value');
  });

  it.each([
    { filter: 'dirtyFields', config: { dirtyFields: true } },
    { filter: 'touchedFields', config: { touchedFields: true } },
  ] as const)(
    'preserve form values when filtering with $filter',
    ({ config }) => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: {
            user: { name: 'test', note: 'unchanged' },
            items: [{ value: 1 }, { value: 2 }],
          },
        }),
      );

      act(() => {
        result.current.setValue('user.name', 'changed', {
          shouldDirty: true,
          shouldTouch: true,
        });
        result.current.setValue('items.1.value', 3, {
          shouldDirty: true,
          shouldTouch: true,
        });
      });

      const filtered = result.current.getValues(undefined, config);

      expect(filtered).toEqual({
        user: { name: 'changed' },
        items: [undefined, { value: 3 }],
      });

      filtered.user.name = 'changed outside the form';
      filtered.items[1].value = 4;

      expect(result.current.getValues()).toEqual({
        user: { name: 'changed', note: 'unchanged' },
        items: [{ value: 1 }, { value: 3 }],
      });
    },
  );

  it('get value from shallowFieldsStateRef by name', () => {
    const { result, unmount } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );

    result.current.register('test');
    result.current.setValue('test', 'test');

    unmount();

    expect(result.current.getValues('test')).toEqual('test');
  });

  it('get value from shallowFieldsStateRef by array', () => {
    const { result, unmount } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );

    result.current.register('test');
    result.current.setValue('test', 'test');

    unmount();

    expect(result.current.getValues(['test'])).toEqual(['test']);
  });

  it('get value from shallowFieldsStateRef', () => {
    const { result, unmount } = renderHook(() =>
      useForm<{
        test: string;
      }>(),
    );

    result.current.register('test');
    result.current.setValue('test', 'test');

    unmount();

    expect(result.current.getValues()).toEqual({
      test: 'test',
    });
  });

  it('get value from default value by name when field is not registered', () => {
    const { result } = renderHook(() =>
      useForm({
        defaultValues: {
          test: 'default',
        },
      }),
    );

    expect(result.current.getValues('test')).toEqual('default');
  });

  it('get value from default value by array when field is not registered', () => {
    const { result } = renderHook(() =>
      useForm({
        defaultValues: {
          test: 'default',
        },
      }),
    );

    expect(result.current.getValues(['test'])).toEqual(['default']);
  });

  it('not get value from default value when field is not registered', () => {
    const { result } = renderHook(() =>
      useForm({
        defaultValues: {
          test: 'default',
        },
      }),
    );

    expect(result.current.getValues()).toEqual({
      test: 'default',
    });
  });

  it('return defaultValues when inputs are not registered', () => {
    let data: unknown;

    const Component = () => {
      const { getValues } = useForm({
        defaultValues: {
          test: 'test',
        },
      });

      if (!data) {
        data = getValues();
      }

      return null;
    };

    render(<Component />);

    expect(data).toEqual({ test: 'test' });
  });

  it('return defaultValues deep merge with form values', async () => {
    let data: unknown;

    const Component = () => {
      const { getValues, register } = useForm({
        defaultValues: {
          test: {
            firstName: 'test',
            lastName: 'test',
            time: new Date('1999-09-09'),
            file: new File([''], 'filename'),
          },
        },
      });

      if (!data) {
        data = getValues();
      }

      return (
        <div>
          <input {...register('test.firstName')} />
          <button
            onClick={() => {
              data = getValues();
            }}
          >
            getValues
          </button>
        </div>
      );
    };

    render(<Component />);

    expect(data).toEqual({
      test: {
        firstName: 'test',
        lastName: 'test',
        time: new Date('1999-09-09'),
        file: new File([''], 'filename'),
      },
    });

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: '1234',
      },
    });

    fireEvent.click(screen.getByRole('button'));

    expect(data).toMatchObject({
      test: {
        firstName: '1234',
        lastName: 'test',
      },
    });
  });

  it('return mounted input value after async reset', async () => {
    let updatedValue: unknown;

    type FormValues = {
      firstName: string;
    };

    function Form() {
      const { handleSubmit, reset, getValues } = useFormContext();
      const { isDirty, isValid } = useFormState();

      return (
        <form
          onSubmit={handleSubmit(async (data) => {
            await Promise.resolve();
            reset(data);
          })}
        >
          <button
            type={'button'}
            onClick={() => {
              updatedValue = getValues();
            }}
          >
            getValues
          </button>
          <button type="submit" disabled={!isDirty || !isValid}>
            submit
          </button>

          <Controller
            name="firstName"
            rules={{ required: true }}
            render={({ field }) => <input {...field} />}
          />
        </form>
      );
    }

    function App() {
      const methods = useForm<FormValues>({
        defaultValues: {
          firstName: 'test',
        },
      });

      return (
        <FormProvider {...methods}>
          <Form />
        </FormProvider>
      );
    }

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'test1' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(screen.getByRole('button', { name: 'submit' })).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'test2' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'submit' })).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'getValues' }));

    expect(updatedValue).toEqual({
      firstName: 'test2',
    });

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'test3' },
    });

    expect(screen.getByRole('button', { name: 'submit' })).not.toBeDisabled();
  });

  it('return the value set by a child effect before the form is mounted', () => {
    let isDirty: boolean | undefined;
    const reads: unknown[] = [];

    const Child = () => {
      const { register, setValue, getValues } = useFormContext<{
        count: number;
        other: string;
      }>();

      React.useEffect(() => {
        setValue('count', getValues('count') + 1);
        setValue('count', getValues('count') + 1);
        reads.push(getValues('count'), getValues());
      }, [getValues, setValue]);

      return <input {...register('count')} />;
    };

    const App = () => {
      const methods = useForm({ defaultValues: { count: 0, other: 'other' } });
      isDirty = methods.formState.isDirty;

      return (
        <FormProvider {...methods}>
          <Child />
        </FormProvider>
      );
    };

    render(<App />);

    expect(reads).toEqual([2, { count: 2, other: 'other' }]);
    expect(screen.getByRole('textbox')).toHaveValue('2');
    expect(isDirty).toBe(false);
  });

  it.each([false, true])(
    'keep the shape of the default values before mount when shouldUnregister is %s',
    (shouldUnregister) => {
      const reads: Record<string, unknown> = {};

      const Child = () => {
        const { register, setValue, getValues } = useFormContext<{
          known: string;
          extra: string;
          text?: string;
          box?: boolean;
          written?: string;
        }>();

        React.useEffect(() => {
          reads.registered = getValues();
          reads.names = getValues(['known', 'text', 'box']);
          setValue('known', 'updated');
          setValue('written', 'new');
          reads.written = getValues();
          reads.writtenNames = getValues(['known', 'written', 'text']);
        }, [getValues, setValue]);

        return (
          <>
            <input {...register('known')} />
            <input {...register('text')} />
            <input type="checkbox" {...register('box')} />
          </>
        );
      };

      const App = () => {
        const methods = useForm({
          defaultValues: { known: 'default', extra: 'extra' },
          shouldUnregister,
        });
        reads.defaults = methods.formState.defaultValues;

        return (
          <FormProvider {...methods}>
            <Child />
          </FormProvider>
        );
      };

      render(<App />);

      // toStrictEqual: a registered field must not add its name, even as undefined
      expect(reads.registered).toStrictEqual({
        known: 'default',
        extra: 'extra',
      });
      expect(reads.names).toStrictEqual(['default', undefined, undefined]);
      expect(reads.written).toStrictEqual({
        known: 'updated',
        extra: 'extra',
        written: 'new',
      });
      expect(reads.writtenNames).toStrictEqual(['updated', 'new', undefined]);
      expect(reads.defaults).toStrictEqual({
        known: 'default',
        extra: 'extra',
      });
    },
  );

  it.each([false, true])(
    'return the values set by setValues before mount when shouldUnregister is %s',
    (shouldUnregister) => {
      let values: unknown;

      const Child = () => {
        const { register, setValues, getValues } = useFormContext<{
          known: string;
          extra: string;
          text?: string;
        }>();

        React.useEffect(() => {
          setValues({ known: 'updated' });
          values = getValues();
        }, [getValues, setValues]);

        return (
          <>
            <input {...register('known')} />
            <input {...register('text')} />
          </>
        );
      };

      const App = () => {
        const methods = useForm({
          defaultValues: { known: 'default', extra: 'extra' },
          shouldUnregister,
        });

        return (
          <FormProvider {...methods}>
            <Child />
          </FormProvider>
        );
      };

      render(<App />);

      expect(values).toStrictEqual({ known: 'updated', extra: 'extra' });
    },
  );

  it('return the rows appended before mount', () => {
    let values: unknown;

    const Child = () => {
      const { control, register, getValues } = useFormContext<{
        items: { name: string }[];
        text?: string;
      }>();
      const { append } = useFieldArray({ control, name: 'items' });

      React.useEffect(() => {
        append({ name: 'second' });
        values = getValues();
      }, [append, getValues]);

      return <input {...register('text')} />;
    };

    const App = () => {
      const methods = useForm({
        defaultValues: { items: [{ name: 'first' }] },
      });

      return (
        <FormProvider {...methods}>
          <Child />
        </FormProvider>
      );
    };

    render(<App />);

    expect(values).toStrictEqual({
      items: [{ name: 'first' }, { name: 'second' }],
    });
  });

  it('not return names set before mount after reset with an empty object', () => {
    let values: unknown;

    const Child = () => {
      const { setValue } = useFormContext();

      React.useEffect(() => {
        setValue('written', 'new');
      }, [setValue]);

      return null;
    };

    const App = () => {
      const methods = useForm();
      methods.formState.isValid;

      return (
        <FormProvider {...methods}>
          <Child />
          <button
            type="button"
            onClick={() => {
              methods.reset({});
              values = methods.getValues();
            }}
          >
            reset
          </button>
        </FormProvider>
      );
    };

    render(<App />);
    fireEvent.click(screen.getByRole('button'));

    expect(values).toStrictEqual({});
  });

  it('return the value set right after reset with an empty object', async () => {
    let value: string | undefined;

    const App = () => {
      const {
        register,
        reset,
        setValue,
        getValues,
        formState: { isValid },
      } = useForm<{ test: string }>({ defaultValues: { test: '' } });

      return (
        <form>
          <input {...register('test', { required: true })} />
          <button
            type="button"
            onClick={() => {
              reset({});
              setValue('test', 'updated');
              value = getValues('test');
            }}
          >
            reset
          </button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(value).toBe('updated');
    expect(await screen.findByText('valid')).toBeVisible();
  });

  it('only return the dirty entries of a field array', () => {
    let dirtyValues: unknown;

    const App = () => {
      const {
        register,
        control,
        getValues,
        formState: { dirtyFields },
      } = useForm({
        defaultValues: {
          records: [
            { name: 'test', note: 'note' },
            { name: 'test1', note: 'note1' },
          ],
        },
      });
      const { fields } = useFieldArray({ control, name: 'records' });

      return (
        <form>
          {fields.map((field, index) => (
            <input key={field.id} {...register(`records.${index}.name`)} />
          ))}
          <p>{JSON.stringify(dirtyFields)}</p>
          <button
            type={'button'}
            onClick={() => {
              dirtyValues = getValues(undefined, { dirtyFields: true });
            }}
          >
            getValues
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'changed' },
    });

    fireEvent.click(screen.getByRole('button'));

    expect(dirtyValues).toEqual({
      records: [undefined, { name: 'changed' }],
    });
  });
});

describe('getValues with an own hasOwnProperty field', () => {
  it('extracts dirty values without calling the field value', () => {
    const { result } = renderHook(() => {
      const methods = useForm({ defaultValues: { hasOwnProperty: 'before' } });
      methods.formState.dirtyFields;
      return methods;
    });
    result.current.register('hasOwnProperty');
    act(() => {
      result.current.setValue('hasOwnProperty', 'after', {
        shouldDirty: true,
      });
    });
    expect(result.current.getValues(undefined, { dirtyFields: true })).toEqual({
      hasOwnProperty: 'after',
    });
  });

  it('return all values when the config flags are false', () => {
    const { result } = renderHook(() => {
      const methods = useForm({ defaultValues: { dirty: '', touched: '' } });
      methods.formState.dirtyFields;
      methods.formState.touchedFields;
      return methods;
    });
    result.current.register('dirty');
    result.current.register('touched');
    act(() => {
      result.current.setValue('dirty', 'one', { shouldDirty: true });
      result.current.setValue('touched', 'two', { shouldTouch: true });
    });

    expect(result.current.getValues(undefined, { dirtyFields: true })).toEqual({
      dirty: 'one',
    });
    expect(
      result.current.getValues(undefined, { touchedFields: true }),
    ).toEqual({ touched: 'two' });
    expect(result.current.getValues(undefined, { dirtyFields: false })).toEqual(
      { dirty: 'one', touched: 'two' },
    );
    expect(
      result.current.getValues(undefined, { touchedFields: false }),
    ).toEqual({ dirty: 'one', touched: 'two' });
    expect(result.current.getValues('dirty', { touchedFields: false })).toBe(
      'one',
    );
  });
});
