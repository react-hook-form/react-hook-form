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
import type { Control, UseFieldArrayReturn, UseFormReturn } from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { useFormState } from '../../useFormState';
import { useWatch } from '../../useWatch';
import get from '../../utils/get';
import isFunction from '../../utils/isFunction';
import noop from '../../utils/noop';
import sleep from '../../utils/sleep';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('setValue', () => {
  it.each([
    { initial: ['A'], next: { 0: 'A' } },
    { initial: { 0: 'A' }, next: ['A'] },
  ])(
    'should replace an unregistered field from $initial to $next',
    ({ initial, next }) => {
      const { result } = renderHook(() =>
        useForm<{ answer: string[] | Record<string, string> }>({
          defaultValues: { answer: initial },
        }),
      );

      result.current.setValue('answer', next);

      expect(result.current.getValues('answer')).toStrictEqual(next);
    },
  );

  it('should preserve nested array and object replacements in a parent value', () => {
    type Answer = string[] | Record<string, string>;
    const { result } = renderHook(() =>
      useForm<{ group: { answer: Answer; rows: Answer[] } }>({
        defaultValues: { group: { answer: ['A'], rows: [{ 0: 'B' }] } },
      }),
    );
    const group = { answer: { 0: 'A' }, rows: [['B']] };

    result.current.setValue('group', group);

    expect(result.current.getValues('group')).toStrictEqual(group);
  });

  it('not setValue for unmounted state with shouldUnregister', () => {
    const { result } = renderHook(() => useForm<{ test1: string }>());

    result.current.register('test1');
    result.current.setValue('test1', 'data');
  });

  it('empty string when value is null or undefined when registered field is HTMLElement', () => {
    const { result } = renderHook(() =>
      useForm<{ test?: string | null }>({
        defaultValues: {
          test: 'test',
        },
      }),
    );

    const elm = document.createElement('input');
    elm.type = 'text';
    elm.name = 'test';

    result.current.register('test');

    result.current.setValue('test', null);

    expect(elm).not.toHaveValue();

    act(() => {
      result.current.unregister('test');
    });

    expect(elm).not.toHaveValue();
  });

  it('set value of radio input correctly', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());

    result.current.register('test');

    result.current.setValue('test', '1');

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: '1',
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('set value of file input correctly if value is FileList', async () => {
    const { result } = renderHook(() => useForm<{ test: FileList }>());

    result.current.register('test');

    const file = new File([''], '', { type: 'image/png', lastModified: 1 });
    const fileList = {
      0: file,
      1: file,
      length: 2,
    } as unknown as FileList;

    act(() => result.current.setValue('test', fileList));

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: fileList,
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('overwrite File values for unregistered fields', () => {
    const { result } = renderHook(() => useForm<{ avatar: File }>());
    const fileA = new File(['a'], 'a.svg', { type: 'image/svg+xml' });
    const fileB = new File(['b'], 'b.jpg', { type: 'image/jpeg' });

    act(() => result.current.setValue('avatar', fileA));
    act(() => result.current.setValue('avatar', fileB));

    expect(result.current.getValues('avatar')).toBe(fileB);
  });

  it('set value of multiple checkbox input correctly', async () => {
    const { result } = renderHook(() => useForm<{ test: string[] }>());

    const { ref } = result.current.register('test');

    const elm = document.createElement('input');
    elm.type = 'checkbox';
    elm.name = 'test';
    elm.value = '2';

    document.body.append(elm);
    isFunction(ref) && ref(elm);

    const { ref: ref1 } = result.current.register('test');

    const elm1 = document.createElement('input');
    elm1.type = 'checkbox';
    elm1.name = 'test';
    elm1.value = '1';

    document.body.append(elm1);

    isFunction(ref1) && ref1(elm1);

    result.current.setValue('test', ['1']);

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: ['1'],
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('updates every matching checkbox without changing the selected values', () => {
    const { result } = renderHook(() => useForm<{ tags: string[] }>());
    const { register, setValue, getValues } = result.current;

    const { container } = render(
      <>
        <input type="checkbox" value="a" {...register('tags')} />
        <input type="checkbox" value="" {...register('tags')} />
        <input type="checkbox" value="a" {...register('tags')} />
        <input type="checkbox" value="b" {...register('tags')} />
      </>,
    );

    const checked = () =>
      Array.from(container.querySelectorAll('input'), (input) => input.checked);

    act(() => setValue('tags', ['b', 'a', 'b']));

    expect(checked()).toEqual([true, false, true, true]);
    expect(getValues('tags')).toEqual(['b', 'a', 'b']);

    act(() => setValue('tags', ['']));

    expect(checked()).toEqual([false, true, false, false]);
  });

  it('set value of single checkbox input correctly', async () => {
    const { result } = renderHook(() => useForm<{ test: string }>());

    result.current.register('test');

    result.current.setValue('test', '1');

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: '1',
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('set value of multiple checkbox input correctly as a child', async () => {
    const { result } = renderHook(() =>
      useForm<{ parent: { test: string[] } }>(),
    );

    const { ref } = result.current.register('parent.test');

    const elm = document.createElement('input');
    elm.type = 'checkbox';
    elm.name = 'test';
    elm.value = '2';

    document.body.append(elm);
    isFunction(ref) && ref(elm);

    const { ref: ref1 } = result.current.register('parent.test');

    const elm1 = document.createElement('input');
    elm1.type = 'checkbox';
    elm1.name = 'test';
    elm1.value = '1';

    document.body.append(elm1);

    isFunction(ref1) && ref1(elm1);

    result.current.setValue('parent', { test: ['1'] });
    expect(elm1).toBeChecked();

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          parent: {
            test: ['1'],
          },
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('set value of single checkbox input correctly as a child', async () => {
    const { result } = renderHook(() =>
      useForm<{ parent: { test: string } }>(),
    );

    const { ref } = result.current.register('parent.test');

    const elm = document.createElement('input');
    elm.type = 'checkbox';
    elm.name = 'test';
    elm.value = '1';

    document.body.append(elm);
    isFunction(ref) && ref(elm);

    result.current.setValue('parent', { test: '1' });
    expect(elm).toBeChecked();

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          parent: {
            test: '1',
          },
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('set value of multiple select correctly', async () => {
    const { result } = renderHook(() => useForm<{ test: string[] }>());
    const { ref } = result.current.register('test');

    isFunction(ref) &&
      ref({
        type: 'checkbox',
        refs: [{}, {}],
      });

    result.current.setValue('test', ['1']);

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: ['1'],
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  it('update nested controlled input', () => {
    function App() {
      const { setValue, control } = useForm({
        defaultValues: {
          test: {
            deep: {
              field: 'test',
            },
          },
        },
      });

      return (
        <form>
          <Controller
            name="test.deep.field"
            control={control}
            render={({ field }) => <input {...field} />}
          />

          <button
            type="button"
            onClick={() => {
              setValue('test.deep', {
                field: 'updateValue',
              });
            }}
          >
            setValue
          </button>
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'updateValue',
    );
  });

  it('set object array value', () => {
    const { result } = renderHook(() =>
      useForm<{
        test: {
          one: string;
          two: string;
          three: string;
        }[];
      }>(),
    );

    result.current.register('test.0.one');
    result.current.register('test.0.two');
    result.current.register('test.0.three');

    act(() => {
      result.current.setValue('test', [
        {
          one: 'ONE',
          two: 'TWO',
          three: 'THREE',
        },
      ]);
    });

    expect(result.current.getValues()).toEqual({
      test: [
        {
          one: 'ONE',
          two: 'TWO',
          three: 'THREE',
        },
      ],
    });
  });

  it('set unmountFieldsState value when shouldUnregister is set to false', async () => {
    const { result } = renderHook(() =>
      useForm<{
        test: string;
        checkbox: string[];
        test1: { one: string; two: string; three: string }[];
      }>(),
    );

    act(() => {
      result.current.setValue('test', '1');
      result.current.setValue('checkbox', ['1', '2']);
      result.current.setValue('test1.0', {
        one: 'ONE',
        two: 'TWO',
        three: 'THREE',
      });
    });
  });

  it('set nested value correctly ', () => {
    const { result } = renderHook(() =>
      useForm<{
        test1: string[];
        test2: {
          key1: string;
          key2: number;
        };
        test3: {
          key1: string;
          key2: number;
        }[];
      }>(),
    );

    result.current.register('test1');
    result.current.register('test2');
    result.current.register('test3');

    act(() => {
      result.current.setValue('test1', ['1', '2', '3']);
      result.current.setValue('test2', { key1: '1', key2: 2 });
      result.current.setValue('test3', [
        { key1: '1', key2: 2 },
        { key1: '3', key2: 4 },
      ]);
    });

    expect(result.current.control._fields['test1']).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test1', value: ['1', '2', '3'] },
        name: 'test1',
      },
    });
    expect(result.current.control._fields['test2']).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test2', value: { key1: '1', key2: 2 } },
        name: 'test2',
      },
    });
    expect(result.current.control._fields['test3']).toEqual({
      _f: {
        mount: true,
        ref: {
          name: 'test3',
          value: [
            { key1: '1', key2: 2 },
            { key1: '3', key2: 4 },
          ],
        },
        name: 'test3',
      },
    });
  });

  it('work with array fields', () => {
    const { result } = renderHook(() =>
      useForm<{
        test: string[];
        test1: {
          test: string;
        }[];
      }>(),
    );

    result.current.register('test1.0.test');
    result.current.register('test.0');
    result.current.register('test.1');
    result.current.register('test.2');

    act(() => result.current.setValue('test', ['1', '2', '3']));

    expect(get(result.current.control._fields, 'test.0')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.0', value: '1' },
        name: 'test.0',
      },
    });
    expect(get(result.current.control._fields, 'test.1')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.1', value: '2' },
        name: 'test.1',
      },
    });
    expect(get(result.current.control._fields, 'test.2')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.2', value: '3' },
        name: 'test.2',
      },
    });
  });

  it('worked with nested array fields with object', () => {
    const { result } = renderHook(() =>
      useForm<{
        test: {
          test: string;
        }[];
      }>(),
    );

    result.current.register('test.0.test');
    result.current.register('test.1.test');
    result.current.register('test.2.test');

    act(() =>
      result.current.setValue('test', [
        { test: '1' },
        { test: '2' },
        { test: '3' },
      ]),
    );

    expect(get(result.current.control._fields, 'test.0.test')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.0.test', value: '1' },
        name: 'test.0.test',
      },
    });
    expect(get(result.current.control._fields, 'test.1.test')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.1.test', value: '2' },
        name: 'test.1.test',
      },
    });
    expect(get(result.current.control._fields, 'test.2.test')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.2.test', value: '3' },
        name: 'test.2.test',
      },
    });
  });

  it('work with object fields', () => {
    const { result } = renderHook(() =>
      useForm<{
        test1: {
          test: string;
        }[];
        test: {
          bill: string;
          luo: string;
          test: string;
        };
      }>(),
    );

    result.current.register('test1.0.test');
    result.current.register('test.bill');
    result.current.register('test.luo');
    result.current.register('test.test');

    act(() =>
      result.current.setValue('test', { bill: '1', luo: '2', test: '3' }),
    );
    expect(get(result.current.control._fields, 'test.bill')).toEqual({
      _f: {
        ref: { name: 'test.bill', value: '1' },
        mount: true,
        name: 'test.bill',
      },
    });
    expect(get(result.current.control._fields, 'test.luo')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.luo', value: '2' },
        name: 'test.luo',
      },
    });
    expect(get(result.current.control._fields, 'test.test')).toEqual({
      _f: {
        mount: true,
        ref: { name: 'test.test', value: '3' },
        name: 'test.test',
      },
    });
  });

  it('apply every own property and skip only an inherited one', () => {
    const { result } = renderHook(() =>
      useForm<{
        test: {
          bill: string;
          luo: string;
        };
      }>(),
    );

    result.current.register('test.bill');
    result.current.register('test.luo');

    const proto = { inherited: 'skip-me' };
    const value = Object.create(proto);
    value.bill = '1';
    value.luo = '2';

    act(() => result.current.setValue('test', value));

    expect(result.current.getValues('test')).toEqual({
      bill: '1',
      luo: '2',
    });
  });

  it('work for nested fields which are not registered', () => {
    const { result } = renderHook(() => useForm());

    result.current.register('test.test');
    result.current.register('test1.test');

    act(() => {
      result.current.setValue('test', {
        test: 'test',
        test1: 'test1',
        test2: 'test2',
      });
    });

    expect(result.current.control._fields['test']).toEqual({
      test: {
        _f: {
          mount: true,
          name: 'test.test',
          ref: {
            name: 'test.test',
            value: 'test',
          },
        },
      },
    });
  });

  it('update an object value that contains a `ref` key', () => {
    const { result } = renderHook(() =>
      useForm({
        defaultValues: { order: { ref: 'A-100', quantity: 1 } },
      }),
    );

    act(() => {
      result.current.setValue('order', { ref: 'B-200', quantity: 1 });
    });

    expect(result.current.getValues('order')).toEqual({
      ref: 'B-200',
      quantity: 1,
    });
  });

  describe('with watch', () => {
    it('get watched value', () => {
      const { result } = renderHook(() => {
        const { register, watch, setValue } = useForm<{ test: string }>();

        register('test');

        React.useEffect(() => {
          setValue('test', 'abc');
        }, [setValue]);

        return watch('test');
      });

      expect(result.current).toBe('abc');
    });

    it('track field names', () => {
      type FormValues = {
        enabled: boolean;
        child: {
          dependent: boolean;
        };
      };

      function App() {
        const { control, watch, setValue } = useForm<FormValues>({
          defaultValues: { enabled: false, child: { dependent: false } },
        });

        // Propagate the easy-to-edit form values that we add back to template ID
        // values.
        React.useEffect(() => {
          const subscription = watch((formData, { name }) => {
            if (name === 'enabled') {
              setValue(`child.dependent`, !!formData.enabled);
            }
          });
          return () => subscription.unsubscribe();
        }, [setValue, watch]);

        watch('child');

        return (
          <div>
            <form>
              <label>
                Enabled
                <Controller
                  render={({ field: { value, ...props } }) => (
                    <input type="checkbox" {...props} checked={!!value} />
                  )}
                  name="enabled"
                  control={control}
                />
              </label>
              <input type="submit" />
            </form>
          </div>
        );
      }

      render(<App />);

      expect(() =>
        fireEvent.click(screen.getByRole('checkbox', { name: 'Enabled' })),
      ).not.toThrow();
    });
  });

  describe('with validation', () => {
    it('runs the resolver once after converting all nested values', async () => {
      const calls: string[][] = [];
      const { result } = renderHook(() =>
        useForm<{
          address: { city: string; confirmation: string };
          summary: string;
        }>({
          resolver: ({ address }, _, { names }) => {
            calls.push(names || []);
            return {
              values: {},
              errors: {
                ...(address.city !== address.confirmation && {
                  address: { city: { type: 'mismatch' } },
                }),
                summary: { type: 'validate' },
              },
            };
          },
        }),
      );

      result.current.register('address.city', { deps: 'summary' });
      result.current.register('address.confirmation', {
        setValueAs: (value) => value?.trim(),
        deps: ['summary'],
      });
      result.current.register('summary');

      await act(async () => {
        result.current.setValue(
          'address',
          { city: 'London', confirmation: ' London ' },
          { shouldValidate: true },
        );
      });

      expect(
        result.current.getFieldState('address.city').error,
      ).toBeUndefined();
      expect(result.current.getFieldState('summary').error?.type).toBe(
        'validate',
      );
      expect(calls).toEqual([
        ['address.city', 'summary', 'address.confirmation'],
      ]);
    });

    it('keeps nested resolver notifications scoped to validated fields', async () => {
      const resolver = jest.fn(() => ({
        values: {},
        errors: { address: { city: { type: 'required' } } },
      }));
      const { result } = renderHook(() =>
        useForm<{
          address: { city: string; confirmation: string };
          email: string;
        }>({
          resolver,
        }),
      );
      const { control, register, setValue } = result.current;
      register('address.city');
      register('address.confirmation');
      register('email');

      const emailRender = jest.fn();
      renderHook(() => {
        const { errors } = useFormState({
          control,
          name: 'email',
          exact: true,
        });
        emailRender(errors);
      });
      const city = renderHook(
        () =>
          useFormState({ control, name: 'address.city', exact: true }).errors,
      );
      emailRender.mockClear();

      await act(async () => {
        setValue(
          'address',
          { city: '', confirmation: '' },
          { shouldValidate: true },
        );
      });

      expect(resolver).toHaveBeenCalledTimes(1);
      expect(city.result.current.address?.city?.type).toBe('required');
      expect(emailRender).not.toHaveBeenCalled();
    });

    it('be called trigger method if shouldValidate variable is true', async () => {
      const { result } = renderHook(() =>
        useForm<{
          test: string;
        }>(),
      );

      result.current.register('test', {
        minLength: {
          value: 5,
          message: 'min',
        },
      });

      result.current.formState.dirtyFields;
      result.current.formState.errors;

      await act(async () =>
        result.current.setValue('test', 'abc', {
          shouldValidate: true,
        }),
      );

      expect(result.current.formState.errors?.test?.message).toBe('min');
    });

    it('validate input correctly with existing error', async () => {
      const Component = () => {
        const {
          register,
          setError,
          setValue,
          formState: { errors },
        } = useForm({
          defaultValues: {
            test: '',
          },
        });

        return (
          <>
            <input {...register('test', { required: true })} />
            <button
              onClick={() => {
                setError('test', { type: 'somethingWrong', message: 'test' });
              }}
            >
              setError
            </button>
            <button
              onClick={() => {
                setValue('test', 'bill', {
                  shouldValidate: true,
                });
              }}
            >
              update
            </button>
            <p>{errors?.test?.message}</p>
          </>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'setError' }));

      expect(await screen.findByText('test')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'update' }));

      await waitFor(() =>
        expect(screen.queryByText('test')).not.toBeInTheDocument(),
      );
    });

    it('not be called trigger method if options is empty', async () => {
      const { result } = renderHook(() => useForm<{ test: string }>());

      result.current.register('test', {
        minLength: {
          value: 5,
          message: 'min',
        },
      });

      result.current.setValue('test', 'abc');

      expect(result.current.formState.errors?.test).toBeUndefined();
    });

    it('be called trigger method if shouldValidate variable is true and field value is array', async () => {
      const { result } = renderHook(() =>
        useForm<{
          test: string[];
        }>(),
      );

      const rules = {
        minLength: {
          value: 5,
          message: 'min',
        },
      };

      result.current.register('test.0', rules);
      result.current.register('test.1', rules);
      result.current.register('test.2', rules);

      result.current.formState.errors;

      await act(async () =>
        result.current.setValue('test', ['abc1', 'abc2', 'abc3'], {
          shouldValidate: true,
        }),
      );

      expect(result.current.formState.errors?.test?.[0]?.message).toBe('min');
      expect(result.current.formState.errors?.test?.[1]?.message).toBe('min');
      expect(result.current.formState.errors?.test?.[2]?.message).toBe('min');
    });

    it('not be called trigger method if options is empty and field value is array', async () => {
      const { result } = renderHook(() =>
        useForm<{
          test: string[];
        }>(),
      );

      const rules = {
        minLength: {
          value: 5,
          message: 'min',
        },
      };

      result.current.register('test.0', rules);
      result.current.register('test.1', rules);
      result.current.register('test.2', rules);

      act(() => result.current.setValue('test', ['test', 'test1', 'test2']));

      expect(result.current.formState.errors?.test).toBeUndefined();
    });
  });

  describe('with dirty', () => {
    const renderInput = (defaultValue: string | null | undefined) => {
      const { result } = renderHook(() => {
        const form = useForm<{ test?: string | null }>({
          defaultValues: { test: defaultValue },
        });
        const { isDirty, dirtyFields } = form.formState;

        return { ...form, dirtyState: { isDirty, dirtyFields } };
      });

      render(<input {...result.current.register('test')} />);

      return result;
    };

    it.each([null, undefined])(
      'clear dirty state when a mounted input returns to its %p default',
      (value) => {
        const result = renderInput(value);
        const { setValue, getValues } = result.current;

        act(() => setValue('test', 'changed', { shouldDirty: true }));

        expect(result.current.dirtyState).toEqual({
          isDirty: true,
          dirtyFields: { test: true },
        });

        act(() => setValue('test', value, { shouldDirty: true }));

        expect(getValues('test')).toBe(value);
        expect(screen.getByRole('textbox')).toHaveValue('');
        expect(result.current.dirtyState).toEqual({
          isDirty: false,
          dirtyFields: {},
        });
      },
    );

    it('mark a mounted input dirty when its empty string default changes to null', () => {
      const result = renderInput('');

      act(() => result.current.setValue('test', null, { shouldDirty: true }));

      expect(result.current.getValues('test')).toBeNull();
      expect(screen.getByRole('textbox')).toHaveValue('');
      expect(result.current.dirtyState).toEqual({
        isDirty: true,
        dirtyFields: { test: true },
      });
    });

    it.each(['isDirty', 'dirtyFields'])(
      'should be dirtyFields when %s is defined when shouldDirty is true',
      (property) => {
        const { result } = renderHook(() => useForm<{ test: string }>());

        result.current.formState[property as 'dirtyFields' | 'isDirty'];
        result.current.formState.isDirty;
        result.current.formState.dirtyFields;

        result.current.register('test');

        act(() =>
          result.current.setValue('test', 'test', { shouldDirty: true }),
        );

        expect(result.current.formState.isDirty).toBeTruthy();
        expect(result.current.formState.dirtyFields).toEqual({ test: true });
      },
    );

    it.each([
      ['isDirty', ['test1', 'test2', 'test3'], [true, true, true]],
      ['dirty', ['test1', 'test2', 'test3'], [true, true, true]],
      ['isDirty', ['test1', '', 'test3'], [true, undefined, true]],
      ['dirty', ['test1', '', 'test3'], [true, undefined, true]],
    ])(
      'should be dirtyFields when %s is defined when shouldDirty is true with array fields',
      (property, values, dirtyFields) => {
        const { result } = renderHook(() =>
          useForm<{
            test: string[];
          }>({
            defaultValues: {
              test: ['', '', ''],
            },
          }),
        );

        result.current.formState[property as 'isDirty' | 'dirtyFields'];
        result.current.formState.isDirty;
        result.current.formState.dirtyFields;

        result.current.register('test.0');
        result.current.register('test.1');
        result.current.register('test.2');

        act(() =>
          result.current.setValue('test', values, {
            shouldDirty: true,
          }),
        );

        expect(result.current.formState.isDirty).toBeTruthy();
        expect(result.current.formState.dirtyFields).toEqual({
          test: dirtyFields,
        });
      },
    );

    it.each(['isDirty', 'dirtyFields'])(
      'should not be dirtyFields when %s is defined when shouldDirty is false',
      (property) => {
        const { result } = renderHook(() =>
          useForm<{
            test: string;
          }>(),
        );

        result.current.formState[property as 'isDirty' | 'dirtyFields'];

        result.current.register('test');

        act(() =>
          result.current.setValue('test', 'test', { shouldDirty: false }),
        );

        expect(result.current.formState.isDirty).toBeFalsy();
        expect(result.current.formState.dirtyFields).toEqual({});
      },
    );

    it.each(['isDirty', 'dirtyFields'])(
      'should set name to dirtyFieldRef if field value is different with default value when formState.dirtyFields is defined',
      (property) => {
        const { result } = renderHook(() =>
          useForm<{ test: string }>({
            defaultValues: { test: 'default' },
          }),
        );
        result.current.formState[property as 'dirtyFields' | 'isDirty'];
        result.current.formState.isDirty;
        result.current.formState.dirtyFields;

        result.current.register('test');

        act(() => result.current.setValue('test', '1', { shouldDirty: true }));

        expect(result.current.formState.isDirty).toBeTruthy();
        expect(result.current.formState.dirtyFields.test).toBeTruthy();
      },
    );

    it.each(['isDirty', 'dirtyFields'])(
      'should unset name from dirtyFieldRef if field value is not different with default value when formState.dirtyFields is defined',
      (property) => {
        const { result } = renderHook(() =>
          useForm<{ test: string }>({
            defaultValues: { test: 'default' },
          }),
        );
        result.current.formState[property as 'isDirty' | 'dirtyFields'];
        result.current.formState.isDirty;
        result.current.formState.dirtyFields;

        result.current.register('test');

        act(() => result.current.setValue('test', '1', { shouldDirty: true }));

        expect(result.current.formState.isDirty).toBeTruthy();
        expect(result.current.formState.dirtyFields.test).toBeTruthy();

        act(() =>
          result.current.setValue('test', 'default', { shouldDirty: true }),
        );

        expect(result.current.formState.isDirty).toBeFalsy();
        expect(result.current.formState.dirtyFields.test).toBeUndefined();
      },
    );
  });

  describe('with value transforms', () => {
    it.each(['shouldDirty', 'shouldTouch'])(
      'should call setValueAs once when %s is enabled',
      (option) => {
        const { result } = renderHook(() => useForm<{ name: string }>());
        const setValueAs = jest.fn((value: string) => value.trim());
        result.current.register('name', { setValueAs });

        act(() =>
          result.current.setValue('name', ' Alice ', { [option]: true }),
        );

        expect(setValueAs).toHaveBeenCalledTimes(1);
        expect(result.current.getValues('name')).toBe('Alice');
      },
    );

    it('not mark field dirty when setValueAs output equals the default value', () => {
      const { result } = renderHook(() =>
        useForm<{ test: string }>({
          defaultValues: { test: 'default' },
        }),
      );
      // NOTE: read dirtyFields only (not isDirty): the stale-dirty bug shows
      // when isDirty is untracked, because then the per-field fallback branch
      // compares the raw (untransformed) value.
      result.current.formState.dirtyFields;

      result.current.register('test', {
        setValueAs: (value: string) => value.trim(),
      });

      act(() =>
        result.current.setValue('test', 'default ', { shouldDirty: true }),
      );

      expect(result.current.formState.dirtyFields).toEqual({});
    });

    it('mark field dirty when setValueAs output differs from the default value', () => {
      const { result } = renderHook(() =>
        useForm<{ test: string }>({
          defaultValues: { test: 'default' },
        }),
      );
      result.current.formState.dirtyFields;

      result.current.register('test', {
        setValueAs: (value: string) => value.trim(),
      });

      act(() =>
        result.current.setValue('test', 'changed ', { shouldDirty: true }),
      );

      expect(result.current.formState.dirtyFields.test).toBeTruthy();
    });

    it('not mark field dirty when valueAsNumber output equals the default value', () => {
      const { result } = renderHook(() =>
        useForm<{ test: number }>({
          defaultValues: { test: 25 },
        }),
      );
      result.current.formState.dirtyFields;

      result.current.register('test', { valueAsNumber: true });

      act(() =>
        result.current.setValue('test', '25' as unknown as number, {
          shouldDirty: true,
        }),
      );

      expect(result.current.formState.dirtyFields).toEqual({});
    });
  });

  describe('with touched', () => {
    it('update touched with shouldTouched config', () => {
      const App = () => {
        const {
          setValue,
          register,
          formState: { touchedFields },
        } = useForm();

        return (
          <>
            <p>{Object.keys(touchedFields).map((field: string) => field)}</p>
            <input {...register('test')} />
            <button
              onClick={() => {
                setValue('test', 'data', { shouldTouch: true });
              }}
            >
              Test
            </button>
          </>
        );
      };
      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(screen.getByText('test')).toBeVisible();
    });

    it('should mark fields named after Object.prototype members as touched', () => {
      let touchedFieldsState = {};

      const App = () => {
        const {
          setValue,
          register,
          formState: { touchedFields },
        } = useForm({
          defaultValues: { hasOwnProperty: '', toString: '' },
        });

        touchedFieldsState = touchedFields;

        return (
          <>
            <input {...register('hasOwnProperty')} />
            <input {...register('toString')} />
            <button
              onClick={() => {
                setValue('hasOwnProperty', 'data', { shouldTouch: true });
                setValue('toString', 'data', { shouldTouch: true });
              }}
            >
              Test
            </button>
          </>
        );
      };
      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(touchedFieldsState).toEqual({
        hasOwnProperty: true,
        toString: true,
      });
    });

    it('should support setting null-prototype or hasOwnProperty-shadowing objects', () => {
      let formValues: unknown;

      const App = () => {
        const { register, setValue, getValues } = useForm({
          defaultValues: {
            user: {
              firstName: '',
              lastName: '',
            },
          },
        });

        return (
          <>
            <input {...register('user.firstName')} />
            <input {...register('user.lastName')} />
            <button
              onClick={() => {
                const nullProto: Record<string, string> = Object.create(null);
                nullProto.firstName = 'Jane';
                nullProto.lastName = 'Doe';
                setValue('user', nullProto as any);
                formValues = getValues();
              }}
            >
              setNullProto
            </button>
            <button
              onClick={() => {
                setValue('user', {
                  firstName: 'John',
                  lastName: 'Smith',
                  hasOwnProperty: 'custom',
                } as any);
                formValues = getValues();
              }}
            >
              setShadowing
            </button>
          </>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByText('setNullProto'));
      expect(formValues).toEqual({
        user: {
          firstName: 'Jane',
          lastName: 'Doe',
        },
      });

      fireEvent.click(screen.getByText('setShadowing'));
      expect(formValues).toEqual({
        user: {
          firstName: 'John',
          lastName: 'Smith',
          hasOwnProperty: 'custom',
        },
      });
    });
  });

  describe('with strict mode', () => {
    it('be able to set input value async', async () => {
      function App() {
        const { control, setValue } = useForm();

        React.useEffect(() => {
          sleep(1000);
          setValue('name', 'test');
        }, [setValue]);

        return (
          <div className="App">
            <form>
              <Controller
                defaultValue=""
                name="name"
                control={control}
                render={({ field }) => {
                  return (
                    <div>
                      <input />
                      <p>{field.value}</p>
                    </div>
                  );
                }}
              />
            </form>
          </div>
        );
      }

      render(<App />, { reactStrictMode: true });

      jest.advanceTimersByTime(10000);

      expect(await screen.findByText('test')).toBeVisible();
    });
  });

  it('set hidden input value correctly and reflect on the submission data', async () => {
    let submitData: Record<string, string> | undefined = undefined;

    const Component = () => {
      const { register, handleSubmit, setValue } = useForm<{
        test: string;
      }>();

      return (
        <div>
          <input type="hidden" defaultValue="test" {...register('test')} />
          <button
            onClick={() => {
              setValue('test', 'changed');
            }}
          >
            change
          </button>
          <button
            onClick={handleSubmit((data) => {
              submitData = data;
            })}
          >
            submit
          </button>
        </div>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'change' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(submitData).toEqual({
        test: 'changed',
      }),
    );
  });

  it('validate the input and return correct isValid formState', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: { data: string; data1: string } }>({
        mode: VALIDATION_MODE.onChange,
      }),
    );

    result.current.formState.isValid;

    await act(async () => {
      await result.current.register('test.data', { required: true });
      await result.current.register('test.data1', { required: true });
    });

    await act(async () => {
      await result.current.trigger();
    });

    await act(async () => {
      result.current.setValue('test.data', 'test', { shouldValidate: true });
    });

    expect(result.current.formState.isValid).toBeFalsy();

    await act(async () => {
      await result.current.setValue('test.data1', 'test', {
        shouldValidate: true,
      });
    });

    expect(result.current.formState.isValid).toBeTruthy();
  });

  it('setValue with valueAs', async () => {
    let result: Record<string, string>;

    function App() {
      const { register, handleSubmit, setValue } = useForm();

      React.useEffect(() => {
        setValue('setStringDate', '2021-04-23');
      }, [setValue]);

      return (
        <form
          onSubmit={handleSubmit((data) => {
            result = data;
          })}
        >
          <input
            type="date"
            {...register('setStringDate', { valueAsDate: true })}
          />
          <input type="submit" />
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(result).toEqual({
        setStringDate: new Date('2021-04-23'),
      }),
    );
  });

  it('set value for field array name correctly', () => {
    const inputId = 'name';

    const App = () => {
      const { control, setValue } = useForm<{
        names: { name: string; id?: string }[];
      }>();

      const { fields } = useFieldArray({ control, name: 'names' });

      React.useEffect(() => {
        setValue('names', [{ name: 'initial value' }]);
      }, [setValue]);

      const onChangeValue = () => {
        setValue('names.0', { name: 'updated value', id: 'test' });
      };

      return (
        <>
          {fields.map((item, index) => (
            <Controller
              key={item.id}
              control={control}
              name={`names.${index}.name` as const}
              render={({ field }) => <input data-testid={inputId} {...field} />}
            />
          ))}
          <button onClick={onChangeValue}>Update</button>
        </>
      );
    };

    render(<App />);

    expect(screen.getByTestId(inputId)).toHaveValue('initial value');

    fireEvent.click(screen.getByText('Update'));

    expect(screen.getByTestId(inputId)).toHaveValue('updated value');
  });

  it('notify a Controller registered on a field array item root when setValue targets a nested leaf', async () => {
    const App = () => {
      const { control, setValue } = useForm<{
        items: { note: number }[];
      }>({
        defaultValues: { items: [{ note: 0 }] },
      });
      const { fields } = useFieldArray({ control, name: 'items' });

      return (
        <div>
          {fields.map((field, index) => (
            <Controller
              key={field.id}
              control={control}
              name={`items.${index}` as const}
              render={({ field: { value } }) => (
                <p data-testid="note">{value.note}</p>
              )}
            />
          ))}
          <button
            onClick={() => setValue('items.0.note', 5, { shouldDirty: true })}
          >
            update
          </button>
        </div>
      );
    };

    render(<App />);

    expect(screen.getByTestId('note').textContent).toEqual('0');

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(screen.getByTestId('note').textContent).toEqual('5'),
    );
  });

  it('show the value a values subscriber sets on a sibling field in the same field array row', () => {
    type FormValues = { rows: { a: string; b: string }[] };

    const App = () => {
      const { control, setValue, subscribe } = useForm<FormValues>({
        defaultValues: { rows: [{ a: '1', b: '1!' }] },
      });
      const { fields } = useFieldArray({ control, name: 'rows' });

      React.useEffect(() => {
        return subscribe({
          name: 'rows.0.a',
          exact: true,
          formState: { values: true },
          callback: ({ name, values }) => {
            if (name === 'rows.0.a') {
              setValue('rows.0.b', `${values.rows[0].a}!`);
            }
          },
        });
      }, [setValue, subscribe]);

      return (
        <div>
          {fields.map((field, index) => (
            <div key={field.id}>
              <Controller
                control={control}
                name={`rows.${index}.b` as const}
                render={({ field }) => <input aria-label="b" {...field} />}
              />
              <Controller
                control={control}
                name={`rows.${index}` as const}
                render={({ field: { value } }) => (
                  <p data-testid="row">{value.b}</p>
                )}
              />
            </div>
          ))}
          <button onClick={() => setValue('rows.0.a', '2')}>update</button>
        </div>
      );
    };

    render(<App />);

    expect(screen.getByLabelText('b')).toHaveValue('1!');

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByLabelText('b')).toHaveValue('2!');
    expect(screen.getByTestId('row').textContent).toEqual('2!');
  });

  it('show the value a values subscriber sets in a field array row to a useWatch of the whole array', () => {
    type FormValues = { rows: { a: number; b: number }[] };

    const WatchedRows = ({ control }: { control: Control<FormValues> }) => {
      const rows = useWatch({ control, name: 'rows' });

      return <p data-testid="rows">{rows[0].b}</p>;
    };

    const App = () => {
      const { control, setValue, subscribe } = useForm<FormValues>({
        defaultValues: { rows: [{ a: 1, b: 2 }] },
      });
      useFieldArray({ control, name: 'rows' });

      React.useEffect(() => {
        return subscribe({
          name: 'rows.0.a',
          exact: true,
          formState: { values: true },
          callback: ({ name, values }) => {
            if (name === 'rows.0.a') {
              setValue('rows.0.b', values.rows[0].a * 2);
            }
          },
        });
      }, [setValue, subscribe]);

      return (
        <div>
          <WatchedRows control={control} />
          <button onClick={() => setValue('rows.0.a', 5)}>update</button>
        </div>
      );
    };

    render(<App />);

    expect(screen.getByTestId('rows').textContent).toEqual('2');

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByTestId('rows').textContent).toEqual('10');
  });

  it('show the value a values subscriber sets on a sibling field in a nested field array row', () => {
    type FormValues = { rows: { items: { x: string; y: string }[] }[] };

    const Items = ({ control }: { control: Control<FormValues> }) => {
      const { fields } = useFieldArray({ control, name: 'rows.0.items' });

      return (
        <div>
          {fields.map((field, index) => (
            <Controller
              key={field.id}
              control={control}
              name={`rows.0.items.${index}.y` as const}
              render={({ field }) => <input aria-label="y" {...field} />}
            />
          ))}
        </div>
      );
    };

    const App = () => {
      const { control, setValue, subscribe } = useForm<FormValues>({
        defaultValues: { rows: [{ items: [{ x: '1', y: '1!' }] }] },
      });
      useFieldArray({ control, name: 'rows' });

      React.useEffect(() => {
        return subscribe({
          name: 'rows.0.items.0.x',
          exact: true,
          formState: { values: true },
          callback: ({ name, values }) => {
            if (name === 'rows.0.items.0.x') {
              setValue('rows.0.items.0.y', `${values.rows[0].items[0].x}!`);
            }
          },
        });
      }, [setValue, subscribe]);

      return (
        <div>
          <Items control={control} />
          <button onClick={() => setValue('rows.0.items.0.x', '2')}>
            update
          </button>
        </div>
      );
    };

    render(<App />);

    expect(screen.getByLabelText('y')).toHaveValue('1!');

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByLabelText('y')).toHaveValue('2!');
  });

  it('set field array correctly without affect the parent field array', async () => {
    const fieldsValue: unknown[] = [];
    type FormValues = {
      test: { name: string; nestedArray: { name: string }[] }[];
    };

    const Child = ({
      control,
      index,
    }: {
      control: Control<FormValues>;
      index: number;
    }) => {
      useFieldArray({
        control,
        name: `test.${index}.nestedArray`,
      });

      return null;
    };

    const App = () => {
      const { setValue, control } = useForm<FormValues>({
        defaultValues: {
          test: [{ name: 'bill', nestedArray: [] }],
        },
      });
      const { fields } = useFieldArray({
        control,
        name: 'test',
      });

      fieldsValue.push(fields);

      return (
        <div>
          {fields.map((field, index) => (
            <Child key={field.id} control={control} index={index} />
          ))}
          <button
            onClick={() => {
              setValue('test.0.nestedArray' as `test.0.nestedArray`, [
                { name: 'append' },
              ]);
            }}
          >
            setValue
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    fireEvent.click(screen.getByRole('button'));

    expect(fieldsValue.length).toEqual(2);
  });

  it('not register deeply nested inputs', () => {
    let fields: unknown;
    let data: unknown;

    const App = () => {
      const { setValue, control, getValues } = useForm();
      useFieldArray({
        control,
        name: 'test',
      });
      const [, setShow] = React.useState(false);
      fields = control._fields;

      return (
        <>
          <button
            onClick={() => {
              setValue('test', [
                {
                  name: 'append',
                  nestedArray: [{ field1: 'append', field2: 'append' }],
                },
              ]);
              setShow(true);
            }}
          >
            setValue
          </button>
          <button
            onClick={() => {
              data = getValues();
            }}
          >
            getValues
          </button>
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'setValue' }));

    expect(fields).toEqual({});

    fireEvent.click(screen.getByRole('button', { name: 'getValues' }));

    expect(data).toEqual({
      test: [
        {
          name: 'append',
          nestedArray: [
            {
              field1: 'append',
              field2: 'append',
            },
          ],
        },
      ],
    });
  });

  describe('when set field to null', () => {
    it('be able to set correctly with register', () => {
      let result: unknown;

      type FormData = {
        user: { name: string } | null;
      };

      function App() {
        const { setValue, watch, register } = useForm<FormData>({
          defaultValues: {
            user: {
              name: 'John Doe',
            },
          },
        });

        result = watch();

        register('user');

        return (
          <div>
            <button onClick={() => setValue('user', null)}>
              Set user to null
            </button>
          </div>
        );
      }

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(result).toEqual({
        user: null,
      });
    });

    it('be able to set correctly without register', () => {
      let result: unknown;

      type FormData = {
        user: { name: string } | null;
      };

      function App() {
        const { setValue, watch } = useForm<FormData>({
          defaultValues: {
            user: {
              name: 'John Doe',
            },
          },
        });

        result = watch();

        return (
          <div>
            <button onClick={() => setValue('user', null)}>
              Set user to null
            </button>
          </div>
        );
      }

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(result).toEqual({
        user: null,
      });
    });

    it.each([
      ['an object', { name: 'John Doe' }, { name: true }],
      ['an array', ['a', 'b'], [true, true]],
    ])(
      'be able to set %s default to null or undefined with shouldDirty without register',
      (_, defaultValue, expectedDirtyFields) => {
        for (const value of [null, undefined]) {
          const { result } = renderHook(() =>
            useForm<{ user: unknown }>({
              defaultValues: { user: defaultValue },
            }),
          );

          result.current.formState.isDirty;
          result.current.formState.dirtyFields;

          act(() =>
            result.current.setValue('user', value, { shouldDirty: true }),
          );

          expect(result.current.getValues('user')).toBe(value);
          expect(result.current.formState.isDirty).toBe(true);
          expect(result.current.formState.dirtyFields).toEqual({
            user: expectedDirtyFields,
          });
        }
      },
    );
  });

  it('only be able to update value of array which is not registered', async () => {
    const App = () => {
      const { setValue, watch } = useForm({
        defaultValues: {
          test: ['1', '2', '3'],
        },
      });

      React.useEffect(() => {
        setValue('test', ['2', '2']);
      }, [setValue]);

      const result = watch('test');

      return <p>{JSON.stringify(result)}</p>;
    };

    render(<App />);

    expect(await screen.findByText('["2","2"]')).toBeVisible();
  });

  it('only be able to update value of object which is not registered', async () => {
    const App = () => {
      const { setValue, watch } = useForm<{
        test: {
          data: string;
          data1: string;
          data2: string;
        };
      }>({
        defaultValues: {
          test: {
            data: '1',
            data1: '2',
          },
        },
      });

      React.useEffect(() => {
        setValue('test', {
          data: '2',
          data1: '2',
          data2: '3',
        });
      }, [setValue]);

      const result = watch('test');

      return <p>{JSON.stringify(result)}</p>;
    };

    render(<App />);

    expect(
      await screen.findByText('{"data":"2","data1":"2","data2":"3"}'),
    ).toBeVisible();
  });

  it('update nested object which contain date object without register', () => {
    const watchedValue: unknown[] = [];
    const defaultValues = {
      userData: {
        userId: 'abc',
        date: new Date('2021-06-15'),
      },
    };

    function App() {
      const { setValue, watch } = useForm({
        defaultValues,
      });

      const setUserData = () => {
        setValue('userData', {
          userId: '1234',
          date: new Date('2021-12-17'),
        });
      };

      watchedValue.push(watch('userData'));

      return (
        <div>
          <form>
            <button type="button" onClick={() => setUserData()}>
              Update
            </button>
          </form>
        </div>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(watchedValue).toEqual([
      {
        date: new Date('2021-06-15T00:00:00.000Z'),
        userId: 'abc',
      },
      {
        date: new Date('2021-06-15T00:00:00.000Z'),
        userId: 'abc',
      },
      {
        date: new Date('2021-12-17T00:00:00.000Z'),
        userId: '1234',
      },
    ]);
  });

  it('update isDirty even input is not registered', async () => {
    const App = () => {
      const {
        setValue,
        formState: { isDirty },
      } = useForm({
        defaultValues: {
          test: '',
        },
      });

      React.useEffect(() => {
        setValue('test', '1234', { shouldDirty: true });
      }, [setValue]);

      return <p>{isDirty ? 'dirty' : 'not'}</p>;
    };

    render(<App />);

    expect(await screen.findByText('dirty')).toBeVisible();
  });

  it('validate and touch a field holding an object when its parent is set', async () => {
    type FormValues = { location: { coords: { lat: number; lng: number } } };
    const { result } = renderHook(() =>
      useForm<FormValues>({
        defaultValues: { location: { coords: { lat: 1, lng: 1 } } },
      }),
    );

    result.current.formState.errors;
    result.current.formState.touchedFields;
    result.current.register('location.coords', {
      validate: (coords) => coords.lat >= 0 || 'Invalid latitude',
    });

    await act(async () => {
      result.current.setValue(
        'location',
        { coords: { lat: -1, lng: 2 } },
        { shouldValidate: true, shouldTouch: true },
      );
    });

    expect(result.current.formState.errors.location?.coords?.message).toBe(
      'Invalid latitude',
    );
    expect(result.current.formState.touchedFields).toEqual({
      location: { coords: true },
    });
  });

  it('update fields registered below a field holding an object when its parent is set', () => {
    type FormValues = { location: { coords: { lat: number } } };
    let setValue: (name: 'location', value: FormValues['location']) => void =
      noop;

    const App = () => {
      const form = useForm<FormValues>({
        defaultValues: { location: { coords: { lat: 0 } } },
      });
      setValue = form.setValue;
      form.register('location.coords');

      return <input {...form.register('location.coords.lat')} />;
    };

    render(<App />);

    act(() => {
      setValue('location', { coords: { lat: 5 } });
    });

    expect(screen.getByRole('textbox')).toHaveValue('5');
  });

  it('validate a registered object field and update its registered children when its parent is set', async () => {
    type FormValues = { location: { coords: { lat: number } } };
    let form!: ReturnType<typeof useForm<FormValues>>;
    const validateLat = jest.fn(() => 'Invalid lat');

    const App = () => {
      form = useForm<FormValues>({
        defaultValues: { location: { coords: { lat: 1 } } },
      });
      form.formState.errors;
      form.register('location.coords', {
        validate: (coords) => coords.lat >= 0 || 'Invalid latitude',
      });

      return (
        <input
          {...form.register('location.coords.lat', { validate: validateLat })}
        />
      );
    };

    render(<App />);

    await act(async () => {
      form.setValue(
        'location',
        { coords: { lat: -1 } },
        { shouldValidate: true },
      );
    });

    expect(screen.getByRole('textbox')).toHaveValue('-1');
    expect(form.formState.errors.location?.coords?.message).toBe(
      'Invalid latitude',
    );
    expect(form.formState.errors.location?.coords?.lat?.message).toBe(
      'Invalid lat',
    );
    expect(validateLat).toHaveBeenCalledTimes(1);
  });

  it('update both dirty and touched state', () => {
    const App = () => {
      const {
        register,
        formState: { dirtyFields, touchedFields },
        setValue,
      } = useForm({
        defaultValues: {
          firstName: '',
        },
      });

      return (
        <form>
          <label>First Name</label>
          <input type="text" {...register('firstName')} />
          {dirtyFields.firstName && <p>dirty</p>}
          {touchedFields.firstName && <p>touched</p>}

          <button
            type="button"
            onClick={() =>
              setValue('firstName', 'test', {
                shouldValidate: true,
                shouldDirty: true,
                shouldTouch: true,
              })
            }
          >
            setValue
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByText('dirty')).toBeVisible();
    expect(screen.getByText('touched')).toBeVisible();
  });

  it('notify observers exactly once when field is watched', async () => {
    const { result } = renderHook(() => useForm());
    const control = result.current.control as any;

    control._names.watch.add('test');

    const nextSpy = jest.spyOn(control._subjects.state, 'next');

    await act(async () => {
      result.current.setValue('test', 'value');
    });

    expect(nextSpy).toHaveBeenCalledTimes(1);
  });

  it('not notify subscribers when setValue is called with an unchanged value', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string }>({ defaultValues: { test: 'initial' } }),
    );
    const control = result.current.control as any;

    // Set the initial value first
    await act(async () => {
      result.current.setValue('test', 'initial');
    });

    const nextSpy = jest.spyOn(control._subjects.state, 'next');

    // Call setValue again with the same value
    await act(async () => {
      result.current.setValue('test', 'initial');
    });

    // Should not have notified subscribers with values since value is unchanged
    const valueNotifications = nextSpy.mock.calls.filter(
      (call) =>
        call[0] != null &&
        typeof call[0] === 'object' &&
        'values' in (call[0] as Record<string, unknown>),
    );
    expect(valueNotifications).toHaveLength(0);
  });

  it('mark field as dirty when updating array of objects with shouldDirty true', () => {
    type IData = {
      data: { id: number; name: string }[];
    };

    const defaultValues: IData = {
      data: [{ id: 1, name: 'a' }],
    };

    const { result } = renderHook(() =>
      useForm<IData>({
        defaultValues,
      }),
    );

    result.current.register('data.0.name');
    result.current.formState.isDirty;
    result.current.formState.dirtyFields;

    act(() => {
      result.current.setValue('data', [], { shouldDirty: true });
    });

    expect(result.current.formState.isDirty).toBeTruthy();
    expect(result.current.formState.dirtyFields).toEqual({
      data: [{ id: true, name: true }],
    });
  });

  it('trigger field array root rules when shouldValidate is true', async () => {
    const { result } = renderHook(() => {
      const { control, formState, setValue } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: { test: [{ value: 'default' }] },
      });
      formState.errors;
      useFieldArray({
        control,
        name: 'test',
        rules: { validate: (value) => value.length > 0 || 'required' },
      });
      return { formState, setValue };
    });

    await act(async () => {
      result.current.setValue('test', [], { shouldValidate: true });
    });

    expect(result.current.formState.errors.test?.root?.message).toBe(
      'required',
    );
  });

  describe('when validating the new rows of a field array', () => {
    type FormValues = {
      items: { name: string; amount: string; agree: boolean }[];
    };

    const invalidRow = { name: '', amount: '1', agree: false };
    const validRow = { name: 'bill', amount: '10', agree: true };

    let setValue: UseFormReturn<FormValues>['setValue'];
    let trigger: UseFormReturn<FormValues>['trigger'];
    let errors: UseFormReturn<FormValues>['formState']['errors'];

    const App = ({ row }: { row: FormValues['items'][number] }) => {
      const methods = useForm<FormValues>({ defaultValues: { items: [row] } });
      const { control, register } = methods;
      const { fields } = useFieldArray({ control, name: 'items' });

      setValue = methods.setValue;
      trigger = methods.trigger;
      errors = methods.formState.errors;

      return (
        <form>
          {fields.map((field, index) => (
            <div key={field.id}>
              <input
                data-testid="name"
                {...register(`items.${index}.name`, { required: true })}
              />
              <input
                type="number"
                data-testid="amount"
                {...register(`items.${index}.amount`, { min: 5 })}
              />
              <input
                type="checkbox"
                data-testid="agree"
                {...register(`items.${index}.agree`, { required: true })}
              />
            </div>
          ))}
        </form>
      );
    };

    const expectRow = ({ name, amount, agree }: typeof validRow) => {
      expect(screen.getByTestId('name')).toHaveValue(name);
      expect(screen.getByTestId('amount')).toHaveValue(+amount);
      expect((screen.getByTestId('agree') as HTMLInputElement).checked).toBe(
        agree,
      );
    };

    it('not report errors for the previous values with shouldValidate', async () => {
      render(<App row={invalidRow} />);

      await act(async () => {
        setValue('items', [validRow], { shouldValidate: true });
      });

      expectRow(validRow);
      expect(errors).toEqual({});
    });

    it('not report errors for the previous values when trigger is called right after', async () => {
      render(<App row={invalidRow} />);

      let isValid;

      await act(async () => {
        setValue('items', [validRow]);
        isValid = await trigger('items');
      });

      expectRow(validRow);
      expect(isValid).toBe(true);
      expect(errors).toEqual({});
    });

    it('report errors for the new values when trigger is called right after', async () => {
      render(<App row={validRow} />);

      let isValid;

      await act(async () => {
        setValue('items', [invalidRow]);
        isValid = await trigger('items');
      });

      expect(isValid).toBe(false);
      expect(errors.items?.[0]?.name?.type).toBe('required');
      expect(errors.items?.[0]?.amount?.type).toBe('min');
      expect(errors.items?.[0]?.agree?.type).toBe('required');
    });

    it('not write to the replaced inputs', async () => {
      render(<App row={invalidRow} />);

      const input = screen.getByTestId('name') as HTMLInputElement;

      await act(async () => {
        setValue('items', [validRow], { shouldValidate: true });
      });

      expect(input).not.toBeInTheDocument();
      expect(input.value).toBe('');
    });

    it('validate the inputs again once the new rows are rendered', async () => {
      render(<App row={invalidRow} />);

      await act(async () => setValue('items', [validRow]));

      const input = screen.getByTestId('name') as HTMLInputElement;
      input.value = '';

      await act(async () => {
        await trigger('items');
      });

      expect(errors.items?.[0]?.name?.type).toBe('required');
    });

    it('report errors for the new values', async () => {
      render(<App row={validRow} />);

      await act(async () => {
        setValue('items', [invalidRow], { shouldValidate: true });
      });

      expectRow(invalidRow);
      expect(errors.items?.[0]?.name?.type).toBe('required');
      expect(errors.items?.[0]?.amount?.type).toBe('min');
      expect(errors.items?.[0]?.agree?.type).toBe('required');
    });
  });
});

describe('setValue on a field array with fewer rows', () => {
  const setup = () => {
    const { result } = renderHook(() => {
      const form = useForm<{ items: { name: string }[] }>({
        defaultValues: { items: [{ name: 'a' }, { name: 'b' }] },
      });
      const { errors, touchedFields } = form.formState;
      const { fields, append } = useFieldArray({
        control: form.control,
        name: 'items',
      });

      fields.forEach((_, index) =>
        form.register(`items.${index}.name`, { required: true }),
      );

      return { ...form, errors, touchedFields, append };
    });

    return result;
  };

  it('should not validate the removed rows', async () => {
    const result = setup();

    await act(async () => {
      result.current.setValue('items', [], { shouldValidate: true });
    });

    expect(result.current.errors).toEqual({});

    await act(async () => {
      result.current.append({ name: 'c' });
    });

    expect(result.current.errors).toEqual({});
  });

  it('should not validate the removed rows with setValues', async () => {
    const result = setup();

    await act(async () => {
      result.current.setValues(
        { items: [{ name: '' }] },
        { shouldValidate: true },
      );
    });

    expect(result.current.errors.items?.[1]).toBeUndefined();
    expect(result.current.errors.items?.[0]?.name?.type).toBe('required');
  });

  it('should remove the errors and touched state of the removed rows', async () => {
    const result = setup();

    await act(async () => {
      result.current.setValue('items.0.name', '', {
        shouldTouch: true,
        shouldValidate: true,
      });
      result.current.setValue('items.1.name', '', {
        shouldTouch: true,
        shouldValidate: true,
      });
    });

    expect(result.current.errors.items).toHaveLength(2);
    expect(result.current.touchedFields.items).toHaveLength(2);

    await act(async () => {
      result.current.setValue('items', [{ name: '' }]);
    });

    expect(result.current.errors.items?.[1]).toBeUndefined();
    expect(result.current.touchedFields.items?.[0]).toEqual({ name: true });
    expect(result.current.touchedFields.items?.[1]).toBeUndefined();

    await act(async () => {
      result.current.setValue('items', []);
    });

    expect(result.current.errors).toEqual({});
  });

  it.each(['setValue', 'setValues'])(
    'should remove a manual error of a removed row without inputs with %s',
    (method) => {
      const { result } = renderHook(() => {
        const form = useForm<{ items: { name: string }[] }>({
          defaultValues: { items: [{ name: 'a' }, { name: 'b' }] },
        });
        useFieldArray({ control: form.control, name: 'items' });
        return form;
      });

      act(() => {
        result.current.setError('items.0.name', { type: 'manual' });
        result.current.setError('items.1.name', { type: 'manual' });
      });

      act(() => {
        if (method === 'setValue') {
          result.current.setValue('items', [{ name: 'a' }]);
        } else {
          result.current.setValues({ items: [{ name: 'a' }] });
        }
      });

      expect(result.current.getErrors('items.0.name')?.type).toBe('manual');
      expect(result.current.getErrors('items.1.name')).toBeUndefined();

      act(() => result.current.setValue('items', []));

      expect(result.current.getErrors()).toEqual({});
    },
  );

  it.each(['watch', 'subscribe'])(
    'should call a %s callback once with the field array name when rows are removed',
    (method) => {
      const result = setup();
      const callback = jest.fn();

      if (method === 'watch') {
        result.current.watch((_, { name }) => callback(name));
      } else {
        result.current.subscribe({
          formState: { values: true },
          callback: ({ name }) => callback(name),
        });
      }

      act(() => result.current.setValue('items', [{ name: 'a' }]));

      expect(callback.mock.calls).toEqual([['items']]);
    },
  );

  it('should not call a subscriber of another field when rows are removed', () => {
    const { result } = renderHook(() => {
      const form = useForm({
        defaultValues: { title: '', items: [{ name: 'a' }] },
      });
      useFieldArray({ control: form.control, name: 'items' });
      return form;
    });
    const callback = jest.fn();

    result.current.subscribe({
      name: 'title',
      formState: { values: true },
      callback,
    });

    act(() => result.current.setValue('items', []));

    expect(callback).not.toHaveBeenCalled();
  });

  type NestedForm = {
    group: { items: { name: string; tags: { value: string }[] }[] };
  };
  let nestedForm: UseFormReturn<NestedForm>;

  const Tags = ({ index }: { index: number }) => {
    const { control, register } = nestedForm;
    const name = `group.items.${index}.tags` as const;
    const { fields } = useFieldArray({ control, name });

    return fields.map((field, tagIndex) => (
      <input
        key={field.id}
        {...register(`${name}.${tagIndex}.value`, { required: true })}
      />
    ));
  };

  const NestedApp = () => {
    nestedForm = useForm<NestedForm>({
      defaultValues: {
        group: { items: [{ name: '', tags: [{ value: 'tag' }] }] },
      },
    });
    nestedForm.formState.errors;
    const { control, register } = nestedForm;
    const { fields } = useFieldArray({ control, name: 'group.items' });

    return fields.map((field, index) => (
      <div key={field.id}>
        <input {...register(`group.items.${index}.name`, { required: true })} />
        <Tags index={index} />
      </div>
    ));
  };

  it.each(['array', 'parent'])(
    'should not validate the removed rows of a nested field array when setting the %s',
    async (target) => {
      render(<NestedApp />);

      const items = [{ name: 'a', tags: [] }];

      await act(async () => {
        if (target === 'array') {
          nestedForm.setValue('group.items', items, { shouldValidate: true });
        } else {
          nestedForm.setValue('group', { items }, { shouldValidate: true });
        }
      });

      expect(nestedForm.formState.errors).toEqual({});
    },
  );

  it('should validate the new value of a row whose input was empty', async () => {
    render(<NestedApp />);

    await act(async () => {
      nestedForm.setValue(
        'group.items',
        [{ name: 'a', tags: [{ value: '' }] }],
        { shouldValidate: true },
      );
    });

    const error = nestedForm.formState.errors.group?.items?.[0];

    expect(error?.name).toBeUndefined();
    expect(error?.tags?.[0]?.value?.type).toBe('required');
  });

  it('should apply setValueAs the same way with and without shouldValidate', async () => {
    const getName = async (shouldValidate: boolean) => {
      let form: UseFormReturn<{ items: { name: string }[] }>;

      const App = () => {
        form = useForm({ defaultValues: { items: [{ name: 'a' }] } });
        const { control, register } = form;
        const { fields } = useFieldArray({ control, name: 'items' });

        return fields.map((field, index) => (
          <input
            key={field.id}
            {...register(`items.${index}.name`, {
              setValueAs: (value) => value + '!',
            })}
          />
        ));
      };

      const { unmount } = render(<App />);

      await act(async () => {
        form.setValue('items', [{ name: 'b' }], { shouldValidate });
      });

      const name = form!.getValues('items.0.name');
      unmount();
      return name;
    };

    expect(await getName(false)).toBe('b!');
    expect(await getName(true)).toBe('b!');
  });

  it.each(['setValue', 'setValues'])(
    'should validate the rows added by %s',
    async (method) => {
      render(<NestedApp />);

      const items = [
        { name: 'a', tags: [] },
        { name: '', tags: [{ value: '' }] },
      ];

      await act(async () => {
        if (method === 'setValue') {
          nestedForm.setValue('group.items', items, { shouldValidate: true });
        } else {
          nestedForm.setValues({ group: { items } }, { shouldValidate: true });
        }
      });

      const errors = nestedForm.formState.errors.group?.items;

      expect(errors?.[0]).toBeUndefined();
      expect(errors?.[1]?.name?.type).toBe('required');
      expect(errors?.[1]?.tags?.[0]?.value?.type).toBe('required');
    },
  );

  it('should not validate the rows after a reset that follows setValue', async () => {
    render(<NestedApp />);

    await act(async () => {
      nestedForm.setValue('group.items', [{ name: '', tags: [] }], {
        shouldValidate: true,
      });
      nestedForm.reset();
    });

    expect(nestedForm.formState.errors).toEqual({});
  });

  describe('when the rows change again before they render', () => {
    type Items = { name: string }[];
    type FormValues = { group: { items: Items } };
    const empty: Items = [{ name: '' }];

    const update = async (
      callback: (
        form: UseFormReturn<FormValues>,
        fieldArray: UseFieldArrayReturn<FormValues, 'group.items'>,
      ) => void,
      items: Items = [{ name: 'valid' }],
    ) => {
      let form: UseFormReturn<FormValues>;
      let fieldArray: UseFieldArrayReturn<FormValues, 'group.items'>;

      const App = () => {
        form = useForm<FormValues>({
          defaultValues: { group: { items: [{ name: 'a' }] } },
        });
        fieldArray = useFieldArray({
          control: form.control,
          name: 'group.items',
        });

        return fieldArray.fields.map((field, index) => (
          <input
            key={field.id}
            {...form.register(`group.items.${index}.name`, { required: true })}
          />
        ));
      };

      render(<App />);

      await act(async () => {
        form.setValue('group.items', items, { shouldValidate: true });
        callback(form, fieldArray);
      });

      return form!.getErrors();
    };

    it('should not validate an update without shouldValidate', async () => {
      expect(
        await update((form) => form.setValue('group.items', empty)),
      ).toEqual({});
      expect(
        await update((form) => form.setValue('group', { items: empty })),
      ).toEqual({});
      expect(
        await update((form) => form.setValues({ group: { items: empty } })),
      ).toEqual({});
      expect(
        await update((form) => form.setValue('group.items.0.name', '')),
      ).toEqual({});
      expect(await update((_, { append }) => append({ name: '' }))).toEqual({});
      expect(await update((_, { replace }) => replace(empty))).toEqual({});
    });

    it('should keep the validation result when a row is appended', async () => {
      const errors = await update(
        (_, { append }) => append({ name: 'b' }),
        empty,
      );

      expect(errors.group?.items?.[0]?.name?.type).toBe('required');
      expect(errors.group?.items?.[1]).toBeUndefined();
    });
  });
});

describe('setValue on a parent with shouldDirty', () => {
  const setup = (group: { title?: string; tags: { name: string }[] }) => {
    const { result } = renderHook(() => {
      const form = useForm<{
        group: { title?: string; tags?: { name: string }[] };
      }>({ defaultValues: { group } });
      const { isDirty, dirtyFields } = form.formState;
      const { fields } = useFieldArray({
        control: form.control,
        name: 'group.tags',
      });

      if ('title' in group) {
        form.register('group.title');
      }
      fields.forEach((_, index) => form.register(`group.tags.${index}.name`));

      return { ...form, isDirty, dirtyFields };
    });

    return result;
  };

  it('mark the form dirty when a nested array is emptied', () => {
    const result = setup({ tags: [{ name: 'a' }] });

    act(() => {
      result.current.setValue('group', { tags: [] }, { shouldDirty: true });
    });

    expect(result.current.isDirty).toBe(true);
    expect(result.current.dirtyFields).toEqual({
      group: { tags: [{ name: true }] },
    });

    act(() => {
      result.current.setValue(
        'group',
        { tags: [{ name: 'a' }] },
        { shouldDirty: true },
      );
    });

    expect(result.current.isDirty).toBe(false);
    expect(result.current.dirtyFields).toEqual({});
  });

  it.each([
    ['emptied', { title: 'new', tags: [] }],
    ['left out', { title: 'new' }],
  ])('mark a nested array as dirty when it is %s', (_, value) => {
    const result = setup({
      title: 'x',
      tags: [{ name: 'a' }, { name: 'b' }],
    });

    act(() => {
      result.current.setValue('group', value, { shouldDirty: true });
    });

    expect(result.current.dirtyFields).toEqual({
      group: { title: true, tags: [{ name: true }, { name: true }] },
    });
  });

  it('should update dirtyFields when an already dirty parent loses rows', () => {
    const result = setup({ title: 'x', tags: [{ name: 'a' }] });

    act(() => {
      result.current.setValue('group.title', 'new', { shouldDirty: true });
    });
    expect(result.current.dirtyFields).toEqual({ group: { title: true } });

    act(() => {
      result.current.setValue(
        'group',
        { title: 'new', tags: [] },
        {
          shouldDirty: true,
        },
      );
    });

    expect(result.current.dirtyFields).toEqual({
      group: { title: true, tags: [{ name: true }] },
    });
  });

  it('keep the dirty state of each field in a row without a default value', () => {
    const result = setup({ tags: [] });

    act(() => {
      result.current.setValue('group.tags', [{ name: 'a' }]);
    });
    act(() => {
      result.current.setValue(
        'group.tags.0',
        { name: 'b' },
        { shouldDirty: true },
      );
    });

    expect(result.current.dirtyFields).toEqual({
      group: { tags: [{ name: true }] },
    });
  });

  it.each([
    ['a field changes', false, { title: 'new', tags: [{ name: 'a' }] }, 1],
    ['a field changes', true, { title: 'new', tags: [{ name: 'a' }] }, 2],
    ['a nested array is left out', true, { title: 'new' }, 3],
    ['nothing changes', false, { title: 'x', tags: [{ name: 'a' }] }, 0],
  ])(
    'not add subscription callbacks when %s and values is %s',
    (_, values, value, expectedCallbacks) => {
      const result = setup({ title: 'x', tags: [{ name: 'a' }] });
      const callback = jest.fn();

      result.current.subscribe({
        formState: { values, isDirty: true, dirtyFields: true },
        callback,
      });

      act(() => {
        result.current.setValue('group', value, { shouldDirty: true });
      });

      expect(callback).toHaveBeenCalledTimes(expectedCallbacks);
    },
  );

  it('not mark a nested array as dirty without shouldDirty', () => {
    const result = setup({ tags: [{ name: 'a' }] });

    act(() => {
      result.current.setValue('group', { tags: [] });
    });

    expect(result.current.dirtyFields).toEqual({});
  });

  it('update isDirty of a nested field when setValue on its parent leaves a sibling unchanged', async () => {
    type FormValues = {
      user: { first: string; last: string };
      items: { value: string }[];
    };

    const LastNameState = ({ control }: { control: Control<FormValues> }) => {
      const { dirtyFields } = useFormState({ control, name: 'user.last' });

      return <p>state: {dirtyFields.user?.last ? 'dirty' : 'pristine'}</p>;
    };

    const App = () => {
      const { register, control, setValue } = useForm<FormValues>({
        defaultValues: { user: { first: 'a', last: 'b' }, items: [] },
      });
      const { append } = useFieldArray({ control, name: 'items' });

      return (
        <>
          <input {...register('user.first')} />
          <Controller
            control={control}
            name="user.last"
            render={({ field, fieldState }) => (
              <>
                <input {...field} />
                <p>controller: {fieldState.isDirty ? 'dirty' : 'pristine'}</p>
              </>
            )}
          />
          <LastNameState control={control} />
          <button onClick={() => append({ value: '1' })}>append</button>
          <button
            onClick={() =>
              setValue('user', { first: 'a', last: 'c' }, { shouldDirty: true })
            }
          >
            set
          </button>
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'set' }));

    expect(await screen.findByText('controller: dirty')).toBeVisible();
    expect(screen.getByText('state: dirty')).toBeVisible();
  });

  it.each([true, false])(
    'not notify dirtyFields subscribers of unrelated fields when setValue on a parent changes a nested field with exact: %s',
    (exact) => {
      type FormValues = {
        user: { first: string; last: string };
        other: string;
        items: { value: string }[];
      };

      const { result } = renderHook(() => {
        const form = useForm<FormValues>({
          defaultValues: {
            user: { first: 'a', last: 'b' },
            other: '',
            items: [],
          },
        });
        const { append } = useFieldArray({
          control: form.control,
          name: 'items',
        });

        form.register('user.first');
        form.register('user.last');
        form.register('other');

        return { ...form, append };
      });
      const onLastName = jest.fn();
      const onOther = jest.fn();

      result.current.subscribe({
        name: 'user.last',
        exact,
        formState: { dirtyFields: true },
        callback: onLastName,
      });
      result.current.subscribe({
        name: 'other',
        exact,
        formState: { dirtyFields: true },
        callback: onOther,
      });

      act(() => result.current.append({ value: '1' }));
      onLastName.mockClear();
      onOther.mockClear();

      act(() =>
        result.current.setValue(
          'user',
          { first: 'a', last: 'c' },
          { shouldDirty: true },
        ),
      );

      expect(onLastName).toHaveBeenCalled();
      expect(onLastName.mock.lastCall[0].dirtyFields.user).toEqual({
        last: true,
      });
      expect(onOther).not.toHaveBeenCalled();
    },
  );
});
