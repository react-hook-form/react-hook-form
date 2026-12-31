import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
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
  FieldValues,
  KeepStateOptions,
  ResolverOptions,
  ResolverResult,
  SubmitHandler,
  UseFieldArrayProps,
  UseFieldArrayReturn,
  UseFormRegister,
  UseFormReturn,
} from '../types';
import { useController } from '../useController';
import { useFieldArray } from '../useFieldArray';
import { FormProvider } from '../useFormContext';
import { useFormState } from '../useFormState';
import { useWatch } from '../useWatch';
import get from '../utils/get';
import noop from '../utils/noop';

let mockId = 0;

jest.mock('../logic/generateId', () => () => String(mockId++));

// Activity is a React 19.2+ API. Only run Activity-dependent tests when the
// installed React actually provides it.
const Activity = (React as unknown as { Activity?: unknown })
  .Activity as React.ComponentType<{
  mode: 'hidden' | 'visible';
  children?: React.ReactNode;
}>;
const itWithActivity = Activity ? it : it.skip;

describe('useFieldArray', () => {
  beforeEach(() => {
    mockId = 0;
  });

  it.each([
    { type: 'text', value: '', other: 'test' },
    { type: 'number', value: 0, other: 1 },
    { type: 'checkbox', value: false, other: true },
  ])(
    'preserve falsy primitive values in $type field arrays',
    async ({ type, value, other }) => {
      const onRead = jest.fn();
      const onSubmit = jest.fn();
      const Component = () => {
        const { control, register, getValues, handleSubmit } = useForm<{
          test: (string | number | boolean)[];
        }>({
          defaultValues: { test: [value, other] },
        });
        const { fields, append, remove, update } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            {fields.map((field, index) => (
              <input
                key={field.key}
                type={type}
                data-testid="row"
                {...register(`test.${index}`, {
                  valueAsNumber: type === 'number',
                })}
              />
            ))}
            <button type="button" onClick={() => onRead(getValues())}>
              read
            </button>
            <button type="button" onClick={() => append(value)}>
              append
            </button>
            <button type="button" onClick={() => remove(1)}>
              remove
            </button>
            <button type="button" onClick={() => update(1, other)}>
              update
            </button>
            <button>submit</button>
          </form>
        );
      };
      const expectValues = (test: (string | number | boolean)[]) => {
        fireEvent.click(screen.getByRole('button', { name: 'read' }));
        expect(onRead).toHaveBeenLastCalledWith({ test });
        expect(screen.getAllByTestId('row')).toHaveLength(test.length);
      };

      render(<Component />);

      expectValues([value, other]);

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      expectValues([value, other, value]);

      fireEvent.click(screen.getByRole('button', { name: 'remove' }));

      expectValues([value, value]);

      const [untouchedRow, updatedRow] = screen.getAllByTestId('row');

      fireEvent.click(screen.getByRole('button', { name: 'update' }));

      expectValues([value, other]);
      expect(screen.getAllByTestId('row')[0]).toBe(untouchedRow);
      expect(screen.getAllByTestId('row')[1]).not.toBe(updatedRow);

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith(
          { test: [value, other] },
          expect.anything(),
        ),
      );
    },
  );

  it('keep null rows so field indexes match the form values', () => {
    const onRead = jest.fn();
    const Component = () => {
      const { control, register, getValues } = useForm<{
        test: (string | null)[];
      }>({
        defaultValues: { test: ['a', null, 'b'] },
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <>
          {fields.map((field, index) => (
            <input
              key={field.key}
              data-testid="row"
              data-value={String(field.value)}
              {...register(`test.${index}`)}
            />
          ))}
          <button onClick={() => onRead(getValues())}>read</button>
          <button onClick={() => append('c')}>append</button>
          <button onClick={() => remove(0)}>remove</button>
        </>
      );
    };
    const expectRows = (test: (string | null)[]) => {
      fireEvent.click(screen.getByRole('button', { name: 'read' }));
      expect(onRead).toHaveBeenLastCalledWith({ test });
      expect(
        screen.getAllByTestId('row').map((row) => row.dataset.value),
      ).toEqual(test.map(String));
    };

    render(<Component />);

    expectRows(['a', null, 'b']);
    expect(screen.getAllByTestId('row')[2]).toHaveValue('b');

    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    expectRows(['a', null, 'b', 'c']);

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    expectRows([null, 'b', 'c']);
    expect(screen.getAllByTestId('row')[1]).toHaveValue('b');
  });

  it('keep a row in place when shouldUnregister removes its value', () => {
    const onRead = jest.fn();
    const Component = () => {
      const [hidden, setHidden] = React.useState(false);
      const { control, register, getValues } = useForm<{
        test: { name: string }[];
      }>({
        shouldUnregister: true,
        defaultValues: { test: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] },
      });
      const { fields, append } = useFieldArray({ control, name: 'test' });

      return (
        <>
          {fields.map((field, index) =>
            hidden && index === 1 ? null : (
              <input
                key={field.key}
                data-testid="row"
                {...register(`test.${index}.name`)}
              />
            ),
          )}
          <button onClick={() => setHidden(true)}>hide</button>
          <button onClick={() => append({ name: 'd' })}>append</button>
          <button onClick={() => onRead(getValues())}>read</button>
        </>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'hide' }));
    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'read' }));

    expect(onRead).toHaveBeenLastCalledWith({
      test: [{ name: 'a' }, undefined, { name: 'c' }, { name: 'd' }],
    });
    expect(
      screen
        .getAllByTestId('row')
        .map((row) => (row as HTMLInputElement).value),
    ).toEqual(['a', 'c', 'd']);
  });

  it('keep null rows as value null', () => {
    let rows: unknown[] = [];
    const Component = () => {
      const { control } = useForm<{ test: ({ name: string } | null)[] }>({
        defaultValues: { test: [{ name: 'a' }, null] },
      });
      const { fields } = useFieldArray({ control, name: 'test' });
      rows = fields;
      return null;
    };

    render(<Component />);

    expect(rows).toEqual([
      { key: expect.any(String), value: { name: 'a' } },
      { key: expect.any(String), value: null },
    ]);
  });

  describe('initialize', () => {
    it('return default fields value', () => {
      const { result } = renderHook(() => {
        const { control } = useForm();
        return useFieldArray({
          control,
          name: 'test',
        });
      });

      expect(result.current.fields).toEqual([]);
    });

    it('populate default values into fields', () => {
      const { result } = renderHook(() => {
        const { control } = useForm({
          defaultValues: { test: [{ test: '1' }, { test: '2' }] },
        });
        return useFieldArray({
          control,
          name: 'test',
        });
      });

      expect(result.current.fields).toEqual([
        { key: '0', value: { test: '1' } },
        { key: '1', value: { test: '2' } },
      ]);
    });

    it('only generates initial ids once across unrelated renders', () => {
      const { result, rerender } = renderHook(() => {
        const { control } = useForm({
          defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
        });
        return useFieldArray({ control, name: 'test' });
      });

      const fields = result.current.fields;
      rerender();

      expect(result.current.fields).toBe(fields);
      expect(mockId).toBe(2);

      act(() => result.current.append({ value: 'c' }));

      expect(result.current.fields.map(({ key }) => key)).toEqual([
        '0',
        '1',
        '2',
      ]);
      expect(mockId).toBe(3);
    });

    it('populate values into fields instead of defaultValues', () => {
      const { result } = renderHook(() => {
        const { control } = useForm({
          defaultValues: { test: [{ test: '3' }, { test: '21' }] },
          values: { test: [{ test: '1' }, { test: '3' }, { test: '55' }] },
        });
        return useFieldArray({
          control,
          name: 'test',
        });
      });

      expect(result.current.fields).toEqual([
        { key: '2', value: { test: '1' } },
        { key: '3', value: { test: '3' } },
        { key: '4', value: { test: '55' } },
      ]);
    });

    it('not initialize missing nested field array values when disabled', () => {
      type FormValues = {
        name: string;
        union:
          | {
              type: 'empty';
            }
          | {
              type: 'array';
              values: { value: string }[];
            };
      };

      const { result } = renderHook(() => {
        const methods = useForm<FormValues>({
          defaultValues: {
            name: '',
            union: {
              type: 'empty',
            },
          },
        });

        return {
          ...methods,
          fieldArray: useFieldArray({
            control: methods.control,
            name: 'union.values',
            disabled: true,
          }),
        };
      });

      expect(result.current.fieldArray.fields).toEqual([]);
      expect(result.current.getValues()).toEqual({
        name: '',
        union: {
          type: 'empty',
        },
      });
    });

    it('render with FormProvider', () => {
      const Provider = ({ children }: { children: React.ReactNode }) => {
        const methods = useForm();
        return <FormProvider {...methods}>{children}</FormProvider>;
      };
      expect(() =>
        renderHook(() => useFieldArray({ name: 'test' }), {
          wrapper: Provider,
        }),
      ).not.toThrow();
    });
  });

  describe('touchedFields subscriptions', () => {
    type FormValues = { test: { value: string }[] };

    it('update an isolated useFormState subscriber when a touched row is removed', () => {
      const TouchedStatus = ({
        control,
      }: {
        control: Control<FormValues>;
      }): React.ReactElement => {
        const { touchedFields } = useFormState({ control });

        return (
          <p>{touchedFields.test?.[0]?.value ? 'touched' : 'untouched'}</p>
        );
      };

      const Fields = ({
        methods,
      }: {
        methods: UseFormReturn<FormValues>;
      }): React.ReactElement => {
        const { fields, remove } = useFieldArray({
          control: methods.control,
          name: 'test',
        });

        return (
          <>
            {fields.map((field, index) => (
              <input
                key={field.key}
                {...methods.register(`test.${index}.value`)}
              />
            ))}
            <button type="button" onClick={() => remove(0)}>
              remove
            </button>
          </>
        );
      };

      const App = (): React.ReactElement => {
        const methods = useForm<FormValues>({
          defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
        });

        // Keep the subscriber outside the component rerendered by array actions.
        return (
          <>
            <Fields methods={methods} />
            <TouchedStatus control={methods.control} />
          </>
        );
      };

      render(<App />);

      fireEvent.blur(screen.getAllByRole('textbox')[0]);
      expect(screen.getByText('touched')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'remove' }));

      expect(screen.getByRole('textbox')).toHaveValue('b');
      expect(screen.getByText('untouched')).toBeInTheDocument();
    });

    it('notify touchedFields-only subscribers after swap and removal', () => {
      const { result } = renderHook(() => {
        const methods = useForm<FormValues>({
          defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
        });

        return {
          methods,
          fieldArray: useFieldArray({
            control: methods.control,
            name: 'test',
          }),
        };
      });
      const touchedRows: [boolean, boolean][] = [];
      const unsubscribe = result.current.methods.subscribe({
        name: 'test',
        formState: { touchedFields: true },
        callback: ({ touchedFields }) => {
          // Capture flags immediately because subsequent actions mutate form state.
          touchedRows.push([
            !!touchedFields.test?.[0]?.value,
            !!touchedFields.test?.[1]?.value,
          ]);
        },
      });

      act(() => result.current.fieldArray.append({ value: 'c' }));
      expect(touchedRows).toEqual([]);

      act(() =>
        result.current.methods.setValue('test.1.value', 'b', {
          shouldTouch: true,
        }),
      );
      expect(touchedRows).toEqual([[false, true]]);

      act(() => result.current.fieldArray.swap(0, 1));
      expect(touchedRows).toEqual([
        [false, true],
        [true, false],
      ]);

      act(() => result.current.fieldArray.remove(0));
      expect(touchedRows).toEqual([
        [false, true],
        [true, false],
        [false, false],
      ]);
      expect(
        result.current.methods.getFieldState('test.0.value').isTouched,
      ).toBeFalsy();

      unsubscribe();
    });
  });

  describe('with should unregister false', () => {
    it('still remain input value with toggle', () => {
      const Component = () => {
        const { register, control } = useForm<{
          test: {
            value: string;
          }[];
        }>();
        const [show, setShow] = React.useState(true);
        const { fields, append } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <form>
            {show &&
              fields.map((field, i) => (
                <input
                  key={field.key}
                  {...register(`test.${i}.value` as const)}
                />
              ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
            <button type="button" onClick={() => setShow(!show)}>
              toggle
            </button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'append' }));
      expect(screen.getAllByRole('textbox').length).toEqual(1);
      fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
      expect(screen.getAllByRole('textbox').length).toEqual(1);
    });

    it('show errors during mount when mode is set to onChange', async () => {
      const Component = () => {
        const {
          register,
          control,
          formState: { isValid, errors },
        } = useForm<{ test: { value: string }[] }>({
          defaultValues: {
            test: [{ value: 'test' }],
          },
          resolver: async () => ({
            values: {},
            errors: {
              test: [{ value: { message: 'wrong', type: 'test' } }],
            },
          }),
          mode: 'onChange',
        });
        const { fields, append } = useFieldArray({ name: 'test', control });

        return (
          <form>
            {fields.map((field, i) => (
              <input
                key={field.key}
                {...register(`test.${i}.value` as const)}
              />
            ))}
            <button
              type="button"
              onClick={() =>
                append({
                  value: 'test',
                })
              }
            >
              append
            </button>

            {!isValid && <p>not valid</p>}
            {errors.test && <p>errors</p>}
          </form>
        );
      };

      render(<Component />);

      expect(await screen.findByRole('textbox')).toBeVisible();
      expect(await screen.findByText('not valid')).toBeVisible();
    });

    it('retain input values during unmount', async () => {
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
        const { fields } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <div>
            {fields.map((item, index) => {
              return (
                <div key={item.key}>
                  <input {...register(`test.${index}.name`)} />
                </div>
              );
            })}
          </div>
        );
      };

      const App = () => {
        const [show, setShow] = React.useState(true);
        const { control, register } = useForm({
          shouldUnregister: false,
          defaultValues: {
            test: [{ name: 'test' }],
          },
        });

        return (
          <div>
            {show && <FieldArray control={control} register={register} />}
            <button type={'button'} onClick={() => setShow(!show)}>
              toggle
            </button>
          </div>
        );
      };

      render(<App />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '12345' },
      });

      fireEvent.click(screen.getByRole('button'));

      fireEvent.click(screen.getByRole('button'));

      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        '12345',
      );
    });
  });

  describe('with resolver', () => {
    it('provide updated form value each action', async () => {
      let formData = {};
      const Component = () => {
        const {
          register,
          control,
          formState: { isValid },
        } = useForm<{
          data: string;
          test: { value: string }[];
        }>({
          resolver: (data) => {
            formData = data;
            return {
              values: {},
              errors: {},
            };
          },
        });
        const { fields, append } = useFieldArray({ name: 'test', control });

        return (
          <div>
            <input {...register('data')} defaultValue="test" />
            {fields.map((field, i) => (
              <input
                key={field.key}
                {...register(`test.${i}.value` as const)}
              />
            ))}
            <button onClick={() => append({ value: '' })}>append</button>
            <span>{isValid && 'valid'}</span>
          </div>
        );
      };

      render(<Component />);

      expect(await screen.findByText('valid')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(formData).toEqual({
        data: 'test',
        test: [{ value: '' }],
      });
    });

    it('provide correct form data with nested field array', async () => {
      type FormValues = {
        test: {
          value: string;
          nestedArray: {
            value: string;
          }[];
        }[];
      };

      let formData: any = {};
      const Nested = ({
        index,
        control,
      }: {
        control: Control<FormValues>;
        index: number;
      }) => {
        const { fields, append } = useFieldArray<FormValues>({
          name: `test.${index}.nestedArray` as const,
          control,
        });

        return (
          <div>
            {fields.map((item, i) => (
              <input
                key={item.key}
                {...control.register(
                  `test.${index}.nestedArray.${i}.value` as const,
                )}
              />
            ))}

            <button type={'button'} onClick={() => append({ value: 'test' })}>
              Append Nest
            </button>
          </div>
        );
      };

      const Component = () => {
        const {
          register,
          control,
          formState: { isValid },
        } = useForm<FormValues>({
          resolver: (data) => {
            formData = data;
            return {
              values: data,
              errors: {},
            };
          },
          mode: 'onChange',
          defaultValues: {
            test: [{ value: '1', nestedArray: [{ value: '2' }] }],
          },
        });
        const { fields, remove } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {fields.map((item, i) => (
              <fieldset key={item.key}>
                <input {...register(`test.${i}.value` as const)} />

                <Nested control={control} index={i} />
                <button type={'button'} onClick={() => remove(i)}>
                  delete
                </button>
              </fieldset>
            ))}
            <span>{isValid && 'valid'}</span>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'Append Nest' }));

      expect(await screen.findByText('valid')).toBeVisible();

      expect(formData).toEqual({
        test: [
          {
            value: '1',
            nestedArray: [{ value: '2' }, { value: 'test' }],
          },
        ],
      });

      fireEvent.click(screen.getByRole('button', { name: 'delete' }));

      expect(formData).toEqual({
        test: [],
      });
    });

    it('report field array error during user action', async () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = () => {
        const {
          register,
          control,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          resolver: async (): Promise<ResolverResult<FormValues>> => {
            return {
              values: {},
              errors: {
                test: {
                  type: 'test',
                  message: 'minLength',
                },
              },
            };
          },
          defaultValues: {
            test: [{ value: '1' }],
          },
        });
        const { fields, remove } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {errors.test && <p>minLength</p>}

            {fields.map((item, i) => (
              <fieldset key={item.key}>
                <input {...register(`test.${i}.value` as const)} />
                <button type={'button'} onClick={() => remove(i)}>
                  delete
                </button>
              </fieldset>
            ))}
          </form>
        );
      };

      render(<App />);

      expect(screen.queryByText('minLength')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('minLength')).toBeVisible();
    });

    it('not return schema error without user action', () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = () => {
        const {
          register,
          control,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          resolver: async (): Promise<ResolverResult<FormValues>> => {
            return {
              values: {},
              errors: {
                test: {
                  type: 'test',
                  message: 'minLength',
                },
              },
            };
          },
          defaultValues: {
            test: [],
          },
        });
        const { fields } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {errors.test && <p>minLength</p>}

            {fields.map((item, i) => (
              <fieldset key={item.key}>
                <input {...register(`test.${i}.value` as const)} />
              </fieldset>
            ))}
          </form>
        );
      };

      render(<App />);

      expect(screen.queryByText('minLength')).not.toBeInTheDocument();
    });

    it('update error when user action corrects it', async () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = () => {
        const {
          register,
          control,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          resolver: async (data): Promise<ResolverResult<FormValues>> => {
            if (data.test.length > 1) {
              return {
                values: data,
                errors: {},
              };
            } else {
              return {
                values: {},
                errors: {
                  test: {
                    type: 'test',
                    message: 'minLength',
                  },
                },
              };
            }
          },
          defaultValues: {
            test: [],
          },
        });
        const { fields, append } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {errors.test && <p>minLength</p>}
            {fields.map((item, i) => (
              <input key={item.key} {...register(`test.${i}.value` as const)} />
            ))}
            <button
              type={'button'}
              onClick={() =>
                append({
                  value: '',
                })
              }
            >
              append
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(screen.queryByText('minLength')).toBeInTheDocument(),
      );

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(screen.queryByText('minLength')).not.toBeInTheDocument(),
      );
    });

    it('update error when array is changed', async () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = () => {
        const {
          register,
          control,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          resolver: async (data): Promise<ResolverResult<FormValues>> => {
            const fieldErrors: { test?: any } = {};
            if (data.test.length > 4) {
              fieldErrors.test = {
                type: 'toobig',
                message: 'WAY too many items',
              };
            } else if (data.test.length > 3) {
              fieldErrors.test = { type: 'toobig', message: 'Too many items' };
            }
            for (const [index, item] of data.test.entries()) {
              if (item.value === '') {
                fieldErrors.test = fieldErrors.test || [];
                fieldErrors.test[index] = {
                  value: { type: 'required', message: 'Required' },
                };
              }
            }

            if (Object.keys(fieldErrors).length === 0) {
              return {
                values: data,
                errors: {},
              };
            }

            return {
              values: {},
              errors: fieldErrors,
            };
          },
          defaultValues: {
            test: [{ value: '0' }, { value: '1' }, { value: '2' }],
          },
        });
        const { fields, append, remove } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {(errors.test?.root?.type ?? errors.test?.type) && (
              <p>
                Array error:{' '}
                {errors.test?.root?.message ?? errors.test?.message}
              </p>
            )}
            {fields.map((item, i) => (
              <div key={item.key}>
                <input {...register(`test.${i}.value` as const)} />
                <button type="button" onClick={() => remove(i)}>
                  remove
                </button>
                {errors.test?.[i]?.value && (
                  <span>
                    Item {i} error: {errors.test?.[i]?.value?.message}
                  </span>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                append({
                  value: fields.length.toString(),
                })
              }
            >
              append
            </button>
          </form>
        );
      };

      render(<App />);

      await waitFor(() =>
        expect(screen.queryByText('Array error:')).not.toBeInTheDocument(),
      );

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      await waitFor(() =>
        expect(
          screen.queryByText('Array error: Too many items'),
        ).toBeInTheDocument(),
      );

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      await waitFor(() =>
        expect(
          screen.queryByText('Array error: WAY too many items'),
        ).toBeInTheDocument(),
      );

      fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[0]);

      await waitFor(() =>
        expect(
          screen.queryByText('Array error: Too many items'),
        ).toBeInTheDocument(),
      );

      fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[0]);

      await waitFor(() =>
        expect(screen.queryByText('Array error:')).not.toBeInTheDocument(),
      );

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: { value: '' },
      });

      await waitFor(() =>
        expect(
          screen.queryByText('Item 0 error: Required'),
        ).toBeInTheDocument(),
      );

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      await waitFor(() => {
        expect(
          screen.queryByText('Array error: Too many items'),
        ).toBeInTheDocument();
        expect(
          screen.queryByText('Item 0 error: Required'),
        ).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      await waitFor(() => {
        expect(
          screen.queryByText('Array error: WAY too many items'),
        ).toBeInTheDocument();
        expect(
          screen.queryByText('Item 0 error: Required'),
        ).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[4]);

      await waitFor(() => {
        expect(
          screen.queryByText('Array error: Too many items'),
        ).toBeInTheDocument();
        expect(
          screen.queryByText('Item 0 error: Required'),
        ).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[3]);

      await waitFor(() => {
        expect(
          screen.queryByText('Array error: Too many items'),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByText('Item 0 error: Required'),
        ).toBeInTheDocument();
      });
    });

    it('preserve nested field errors after remove when both root and field errors exist', async () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = () => {
        const {
          register,
          control,
          trigger,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onChange',
          resolver: async (data): Promise<ResolverResult<FormValues>> => {
            const fieldErrors: { test?: any } = {};
            if (data.test.length < 4) {
              fieldErrors.test = {
                type: 'min',
                message: 'Needs at least 4 items',
              };
            }
            for (const [index, item] of data.test.entries()) {
              if (item.value.length < 3) {
                fieldErrors.test = fieldErrors.test || [];
                fieldErrors.test[index] = {
                  value: {
                    type: 'minLength',
                    message: `Item ${index} too short`,
                  },
                };
              }
            }
            return Object.keys(fieldErrors).length
              ? { values: {}, errors: fieldErrors }
              : { values: data, errors: {} };
          },
          defaultValues: {
            // Start with 3 items (min(4) fails) and item 2 has a short value
            test: [{ value: 'hello' }, { value: 'goodbye' }, { value: 'ab' }],
          },
        });
        const { fields, remove } = useFieldArray({ control, name: 'test' });

        return (
          <form>
            {errors.test?.type && <p>Array error: {errors.test.message}</p>}
            {fields.map((item, i) => (
              <div key={item.key}>
                <input {...register(`test.${i}.value` as const)} />
                <button
                  type="button"
                  onClick={() => {
                    remove(i);
                    trigger('test');
                  }}
                >
                  remove {i}
                </button>
                {errors.test?.[i]?.value && (
                  <span>
                    Item {i} error: {errors.test[i]?.value?.message}
                  </span>
                )}
              </div>
            ))}
            <button type="button" onClick={() => trigger('test')}>
              validate
            </button>
          </form>
        );
      };

      render(<App />);

      // Trigger initial validation: 3 items, min(4) fails → root error
      // AND item 2 ('ab', 2 chars) has a field error
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'validate' }));
      });

      // Both root error and nested field error should be visible
      await waitFor(() =>
        expect(
          screen.queryByText('Array error: Needs at least 4 items'),
        ).toBeInTheDocument(),
      );
      await waitFor(() =>
        expect(
          screen.queryByText('Item 2 error: Item 2 too short'),
        ).toBeInTheDocument(),
      );

      // Remove item 0 while root error type stays the same (still min(4) failing)
      // The errors are stored as a plain object at this point.
      // Removing item 0 ('hello') means 'ab' moves to index 1.
      // After remove + trigger: root error should still appear AND the field
      // error for the remaining short-value item (now at index 1) should appear.
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'remove 0' }));
      });

      await waitFor(() =>
        expect(
          screen.queryByText('Array error: Needs at least 4 items'),
        ).toBeInTheDocument(),
      );

      // 'ab' is now at index 1 - its field error should be shown
      await waitFor(() =>
        expect(
          screen.queryByText('Item 1 error: Item 1 too short'),
        ).toBeInTheDocument(),
      );
    });

    it.each(['append', 'remove'] as const)(
      'keep the root error under root after %s when a row also has an error',
      async (action) => {
        type FormValues = {
          test: { value: string }[];
        };

        let resolverFields: ResolverOptions<FormValues>['fields'] = {};
        let resolverNames: ResolverOptions<FormValues>['names'] = [];

        const { result } = renderHook(() => {
          const { control, register, handleSubmit, formState } =
            useForm<FormValues>({
              defaultValues: { test: [{ value: '' }, { value: '' }] },
              resolver: async (data, _context, { names = [], fields }) => {
                resolverFields = fields;
                resolverNames = names;
                const rowErrors = Object.fromEntries(
                  data.test.map((_, index) => [
                    index,
                    { value: { type: 'min', message: 'Too short' } },
                  ]),
                );
                const rootError = { type: 'min', message: 'Not enough items' };

                return {
                  values: {},
                  errors: {
                    test: names.some((name) => name.startsWith('test.'))
                      ? { ...rowErrors, root: rootError }
                      : { ...rowErrors, ...rootError },
                  } as ResolverResult<FormValues>['errors'],
                };
              },
            });
          const { fields, append, remove } = useFieldArray({
            control,
            name: 'test',
          });
          fields.forEach((_, index) => register(`test.${index}.value`));

          return { append, remove, handleSubmit, errors: formState.errors };
        });

        await act(async () => {
          await result.current.handleSubmit(noop)();
        });
        expect(result.current.errors.test?.root?.message).toBe(
          'Not enough items',
        );

        await act(async () => {
          action === 'append'
            ? result.current.append({ value: '' })
            : result.current.remove(0);
        });

        expect(result.current.errors.test?.root?.message).toBe(
          'Not enough items',
        );
        expect(result.current.errors.test?.[0]?.value?.message).toBe(
          'Too short',
        );
        expect(get(resolverFields, 'test.0.value')?.name).toBe('test.0.value');
        expect(resolverNames).toEqual(
          action === 'append'
            ? ['test', 'test.0.value', 'test.1.value', 'test.2.value']
            : ['test', 'test.0.value'],
        );
      },
    );

    it('clear resolver row errors after remove when only a root error remains', async () => {
      type FormValues = {
        test: { value: string }[];
      };

      const { result } = renderHook(() => {
        const { control, register, handleSubmit, formState } =
          useForm<FormValues>({
            defaultValues: { test: [{ value: 'a' }, { value: 'a' }] },
            resolver: async (data) => {
              if (data.test.length < 2) {
                return {
                  values: {},
                  errors: {
                    test: { type: 'min', message: 'Add at least 2' },
                  },
                };
              }

              return {
                values: {},
                errors: {
                  test: data.test.map(() => ({
                    value: { type: 'validate', message: 'Duplicate' },
                  })),
                },
              };
            },
          });
        const { fields, remove } = useFieldArray({
          control,
          name: 'test',
        });
        fields.forEach((_, index) => register(`test.${index}.value`));

        return { remove, handleSubmit, errors: formState.errors };
      });

      await act(async () => {
        await result.current.handleSubmit(noop)();
      });
      expect(result.current.errors.test?.[0]?.value?.message).toBe('Duplicate');
      expect(result.current.errors.test?.[1]?.value?.message).toBe('Duplicate');

      await act(async () => {
        result.current.remove(0);
      });

      expect(result.current.errors.test?.root?.message).toBe('Add at least 2');
      expect(result.current.errors.test?.[0]).toBeUndefined();
    });

    describe('with resolver row errors after array operations', () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = ({
        mode,
        maxLength = Infinity,
        defaultValues,
      }: {
        mode?: 'onChange';
        maxLength?: number;
        defaultValues: FormValues;
      }) => {
        const {
          register,
          control,
          handleSubmit,
          formState: { errors },
        } = useForm<FormValues>({
          mode,
          defaultValues,
          resolver: async (data): Promise<ResolverResult<FormValues>> => {
            const fieldErrors: { test?: any } = {};
            if (data.test.length > maxLength) {
              fieldErrors.test = { type: 'max', message: 'Too many items' };
            }
            for (const [index, item] of data.test.entries()) {
              const message =
                item.value === ''
                  ? `Item ${index} is required`
                  : data.test.filter((row) => row.value === item.value).length >
                      1
                    ? `Item ${index} is duplicated`
                    : '';
              if (message) {
                fieldErrors.test = fieldErrors.test || [];
                fieldErrors.test[index] = {
                  value: { type: 'validate', message },
                };
              }
            }

            if (Object.keys(fieldErrors).length === 0) {
              return { values: data, errors: {} };
            }

            return { values: {}, errors: fieldErrors };
          },
        });
        const { fields, append, remove, swap, move } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            {errors.test?.root && <p>{errors.test.root.message}</p>}
            {fields.map((item, i) => (
              <div key={item.key}>
                <input {...register(`test.${i}.value` as const)} />
                <button type="button" onClick={() => remove(i)}>
                  remove {i}
                </button>
                {errors.test?.[i]?.value && (
                  <span>{errors.test[i]?.value?.message}</span>
                )}
              </div>
            ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
            <button type="button" onClick={() => swap(0, 1)}>
              swap
            </button>
            <button type="button" onClick={() => move(0, 1)}>
              move
            </button>
            <button>submit</button>
          </form>
        );
      };

      it.each(['remove 0', 'swap', 'move'])(
        'should show the error of an existing row after %s',
        async (action) => {
          render(
            <App
              mode="onChange"
              defaultValues={{ test: [{ value: 'a' }, { value: '' }] }}
            />,
          );

          fireEvent.click(screen.getByRole('button', { name: action }));

          await waitFor(() =>
            expect(screen.getByText('Item 0 is required')).toBeInTheDocument(),
          );
        },
      );

      it('should show the error of an appended row after a later array operation', async () => {
        render(
          <App mode="onChange" defaultValues={{ test: [{ value: 'a' }] }} />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'append' }));

        await act(async () => {});

        expect(screen.queryByText(/is required/)).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'swap' }));

        await waitFor(() =>
          expect(screen.getByText('Item 0 is required')).toBeInTheDocument(),
        );
      });

      it('should not show the error of a new row until it is changed', async () => {
        render(<App mode="onChange" defaultValues={{ test: [] }} />);

        fireEvent.click(screen.getByRole('button', { name: 'append' }));

        await act(async () => {});

        expect(screen.getAllByRole('textbox')).toHaveLength(1);
        expect(screen.queryByText(/is required/)).not.toBeInTheDocument();

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'a' },
        });
        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: '' },
        });

        await waitFor(() =>
          expect(screen.getByText('Item 0 is required')).toBeInTheDocument(),
        );

        fireEvent.click(screen.getByRole('button', { name: 'append' }));

        await act(async () => {});

        expect(screen.getAllByRole('textbox')).toHaveLength(2);
        expect(screen.getByText('Item 0 is required')).toBeInTheDocument();
        expect(
          screen.queryByText('Item 1 is required'),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'remove 0' }));

        await waitFor(() =>
          expect(screen.getByText('Item 0 is required')).toBeInTheDocument(),
        );
        expect(screen.getAllByRole('textbox')).toHaveLength(1);
      });

      it('should show a root error but not the error of a new row', async () => {
        render(
          <App
            mode="onChange"
            maxLength={2}
            defaultValues={{ test: [{ value: 'a' }, { value: 'b' }] }}
          />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'append' }));

        await waitFor(() =>
          expect(screen.getByText('Too many items')).toBeInTheDocument(),
        );
        expect(
          screen.queryByText('Item 2 is required'),
        ).not.toBeInTheDocument();
      });

      it('should not show the error of a new row after a failed submit', async () => {
        render(<App defaultValues={{ test: [{ value: '' }] }} />);

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(screen.getByText('Item 0 is required')).toBeInTheDocument(),
        );

        fireEvent.click(screen.getByRole('button', { name: 'append' }));

        await act(async () => {});

        expect(screen.getAllByRole('textbox')).toHaveLength(2);
        expect(screen.getByText('Item 0 is required')).toBeInTheDocument();
        expect(
          screen.queryByText('Item 1 is required'),
        ).not.toBeInTheDocument();
      });

      it('should clear the error of a remaining row that became valid', async () => {
        render(
          <App defaultValues={{ test: [{ value: 'a' }, { value: 'a' }] }} />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'submit' }));

        await waitFor(() =>
          expect(screen.getByText('Item 0 is duplicated')).toBeInTheDocument(),
        );

        fireEvent.click(screen.getByRole('button', { name: 'remove 1' }));

        await waitFor(() =>
          expect(screen.queryByText(/is duplicated/)).not.toBeInTheDocument(),
        );
      });
    });

    it('should not publish resolver row errors after append until the field is touched when mode is onTouched', async () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = () => {
        const {
          register,
          control,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onTouched',
          resolver: async (data): Promise<ResolverResult<FormValues>> => {
            const fieldErrors: { test?: any } = {};
            for (const [index, item] of data.test.entries()) {
              if (item.value === '') {
                fieldErrors.test = fieldErrors.test || [];
                fieldErrors.test[index] = {
                  value: {
                    type: 'required',
                    message: `Item ${index} is required`,
                  },
                };
              }
            }

            if (Object.keys(fieldErrors).length === 0) {
              return { values: data, errors: {} };
            }

            return { values: {}, errors: fieldErrors };
          },
          defaultValues: {
            test: [],
          },
        });
        const { fields, append } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {fields.map((item, i) => (
              <div key={item.key}>
                <input {...register(`test.${i}.value` as const)} />
                {errors.test?.[i]?.value && (
                  <span>{errors.test[i]?.value?.message}</span>
                )}
              </div>
            ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      expect(screen.queryByText('Item 0 is required')).not.toBeInTheDocument();

      fireEvent.blur(screen.getByRole('textbox'));

      expect(await screen.findByText('Item 0 is required')).toBeVisible();
    });

    it.each(['swap', 'move', 'remove', 'insert', 'append'])(
      'should not publish resolver errors of untouched existing rows after %s when mode is onTouched',
      async (action) => {
        type FormValues = {
          test: { value: string }[];
        };

        const App = () => {
          const {
            register,
            control,
            formState: { errors },
          } = useForm<FormValues>({
            mode: 'onTouched',
            resolver: async (data): Promise<ResolverResult<FormValues>> => {
              const fieldErrors: { test?: any } = {};
              for (const [index, item] of data.test.entries()) {
                if (item.value === '') {
                  fieldErrors.test = fieldErrors.test || [];
                  fieldErrors.test[index] = {
                    value: {
                      type: 'required',
                      message: `Item ${index} is required`,
                    },
                  };
                }
              }

              if (Object.keys(fieldErrors).length === 0) {
                return { values: data, errors: {} };
              }

              return { values: {}, errors: fieldErrors };
            },
            defaultValues: {
              test: [{ value: '' }, { value: '' }],
            },
          });
          const { fields, append, insert, remove, swap, move } = useFieldArray({
            name: 'test',
            control,
          });

          return (
            <form>
              {fields.map((item, i) => (
                <div key={item.key}>
                  <input {...register(`test.${i}.value` as const)} />
                  {errors.test?.[i]?.value && (
                    <span>{errors.test[i]?.value?.message}</span>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => append({ value: '' }, { shouldFocus: false })}
              >
                append
              </button>
              <button
                type="button"
                onClick={() => insert(1, { value: '' }, { shouldFocus: false })}
              >
                insert
              </button>
              <button type="button" onClick={() => remove(1)}>
                remove
              </button>
              <button type="button" onClick={() => swap(0, 1)}>
                swap
              </button>
              <button type="button" onClick={() => move(0, 1)}>
                move
              </button>
            </form>
          );
        };

        render(<App />);

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: action }));
        });

        expect(screen.queryByText(/is required/)).not.toBeInTheDocument();

        fireEvent.blur(screen.getAllByRole('textbox')[0]);

        expect(await screen.findByText('Item 0 is required')).toBeVisible();
      },
    );

    it('should publish a new resolver error of a touched row after an array operation when mode is onTouched', async () => {
      type FormValues = {
        test: { value: string }[];
      };

      const App = () => {
        const {
          register,
          control,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onTouched',
          resolver: async (data): Promise<ResolverResult<FormValues>> => {
            const fieldErrors: { test?: any } = {};
            for (const [index, item] of data.test.entries()) {
              if (
                data.test.some(
                  (row, i) => i !== index && row.value === item.value,
                )
              ) {
                fieldErrors.test = fieldErrors.test || [];
                fieldErrors.test[index] = {
                  value: {
                    type: 'unique',
                    message: `Item ${index} is duplicated`,
                  },
                };
              }
            }

            if (Object.keys(fieldErrors).length === 0) {
              return { values: data, errors: {} };
            }

            return { values: {}, errors: fieldErrors };
          },
          defaultValues: {
            test: [{ value: 'a' }, { value: 'b' }],
          },
        });
        const { fields, append } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {fields.map((item, i) => (
              <div key={item.key}>
                <input {...register(`test.${i}.value` as const)} />
                {errors.test?.[i]?.value && (
                  <span>{errors.test[i]?.value?.message}</span>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => append({ value: 'a' }, { shouldFocus: false })}
            >
              append
            </button>
          </form>
        );
      };

      render(<App />);

      // The first row is touched while it is still valid.
      fireEvent.blur(screen.getAllByRole('textbox')[0]);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      expect(await screen.findByText('Item 0 is duplicated')).toBeVisible();
      expect(
        screen.queryByText('Item 2 is duplicated'),
      ).not.toBeInTheDocument();
    });

    describe('with an async resolver', () => {
      type FormValues = { test: { value: string }[] };

      const pending: (() => void)[] = [];
      const resolver = (values: FormValues) =>
        new Promise<ResolverResult<FormValues>>((resolve) => {
          const result: ResolverResult<FormValues> =
            values.test.length < 3
              ? {
                  values: {},
                  errors: { test: { type: 'min', message: 'too few' } },
                }
              : { values, errors: {} };
          pending.push(() => resolve(result));
        });

      const Component = () => {
        const {
          control,
          reset,
          setValue,
          formState: { errors, isValidating },
        } = useForm<FormValues>({
          mode: 'onChange',
          resolver,
          defaultValues: { test: [{ value: '1' }] },
        });
        const { fields, append } = useFieldArray({ control, name: 'test' });
        const threeRows = [{ value: '1' }, { value: '2' }, { value: '3' }];

        return (
          <div>
            <p>{fields.length} rows</p>
            <p>{errors.test?.root?.message}</p>
            <p>{isValidating ? 'validating' : 'idle'}</p>
            <button onClick={() => append({ value: '2' })}>append</button>
            <button onClick={() => reset({ test: threeRows })}>reset</button>
            <button onClick={() => setValue('test', threeRows)}>
              setValue
            </button>
          </div>
        );
      };

      beforeEach(() => {
        pending.length = 0;
      });

      it.each(['append', 'reset', 'setValue'])(
        'ignore a result that settles after a later %s',
        async (action) => {
          render(<Component />);

          fireEvent.click(screen.getByRole('button', { name: 'append' }));
          fireEvent.click(screen.getByRole('button', { name: action }));

          for (const settle of [...pending].reverse()) {
            await act(async () => settle());
          }

          expect(screen.getByText('3 rows')).toBeVisible();
          expect(screen.queryByText('too few')).not.toBeInTheDocument();
          expect(screen.getByText('idle')).toBeVisible();
        },
      );
    });
  });

  describe('when component unMount', () => {
    it('should unregister after shouldUnregister changes to true', async () => {
      let output: unknown;

      const Items = ({
        control,
        shouldUnregister,
      }: {
        control: Control<{ items: { name: string }[] }>;
        shouldUnregister: boolean;
      }) => {
        useFieldArray({ control, name: 'items', shouldUnregister });
        return null;
      };

      const App = ({
        show = true,
        shouldUnregister = true,
      }: {
        show?: boolean;
        shouldUnregister?: boolean;
      }) => {
        const { control, handleSubmit } = useForm({
          defaultValues: { items: [{ name: 'a' }] },
        });

        return (
          <form onSubmit={handleSubmit((data) => (output = data))}>
            {show && (
              <Items control={control} shouldUnregister={shouldUnregister} />
            )}
            <button>submit</button>
          </form>
        );
      };

      const { rerender } = render(<App shouldUnregister={false} />);
      rerender(<App />);
      rerender(<App show={false} />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(output).toEqual({}));
    });

    it('keep field array values', async () => {
      let getValues: any;
      const Component = () => {
        const [show, setShow] = React.useState(true);
        const { register, control, getValues: tempGetValues } = useForm();
        const { fields, append } = useFieldArray({ name: 'test', control });
        getValues = tempGetValues;

        return (
          <>
            {show && (
              <div>
                {fields.map((_, i) => (
                  <input key={i.toString()} {...register(`test.${i}.value`)} />
                ))}
                <button onClick={() => append({ value: '' })}>append</button>
              </div>
            )}
            <button type={'button'} onClick={() => setShow(!show)}>
              setShow
            </button>
          </>
        );
      };

      render(<Component />);

      const button = screen.getByRole('button', { name: /append/i });

      fireEvent.click(button);

      fireEvent.click(button);

      fireEvent.click(button);

      fireEvent.click(screen.getByRole('button', { name: 'setShow' }));

      expect(getValues()).toEqual({
        test: [{ value: '' }, { value: '' }, { value: '' }],
      });

      fireEvent.click(screen.getByRole('button', { name: 'setShow' }));
      expect(screen.getAllByRole('textbox').length).toEqual(3);
    });

    it('remove reset method when field array is removed', () => {
      let controlTemp: any;
      let fieldsTemp: unknown[] = [];

      const App = () => {
        const { register, control } = useForm({
          defaultValues: {
            test: [{ value: 'default' }],
          },
        });
        const { fields, append } = useFieldArray({
          name: 'test',
          control,
        });
        controlTemp = control;
        fieldsTemp = fields;

        return (
          <form>
            {fields.map((field) => {
              return <input key={field.key} {...register('test.0.value')} />;
            })}
            <button
              type={'button'}
              onClick={() => {
                append({
                  value: 'test',
                });
              }}
            >
              append
            </button>
          </form>
        );
      };

      const { unmount } = render(<App />);

      expect(fieldsTemp).toEqual([{ key: '0', value: { value: 'default' } }]);

      fireEvent.click(screen.getByRole('button'));

      expect(fieldsTemp).toEqual([
        { key: '0', value: { value: 'default' } },
        { key: '1', value: { value: 'test' } },
      ]);

      unmount();

      expect(controlTemp._names.array).toEqual(new Set(['test']));
      expect(fieldsTemp).toEqual([
        { key: '0', value: { value: 'default' } },
        { key: '1', value: { value: 'test' } },
      ]);
    });

    it('unset field array values correctly on DOM removing', async () => {
      interface NestedComponentProps extends Pick<
        UseFormReturn<FormValues>,
        'control' | 'register'
      > {
        childIndex: number;
      }

      type FormValues = {
        test: {
          title: string;
          nested: {
            name: string;
          }[];
        }[];
        title: string;
      };

      const NestedComponent = ({
        childIndex,
        control,
        register,
      }: NestedComponentProps) => {
        const { fields } = useFieldArray({
          control,
          name: `test.${childIndex}.nested` as `test.0.nested`,
        });

        return (
          <div>
            {fields.map((field, index) => {
              return (
                <div key={field.key}>
                  <input
                    {...register(
                      `test.${childIndex}.nested.${index}.name` as const,
                    )}
                  />
                </div>
              );
            })}
          </div>
        );
      };

      const Component = () => {
        const { control, register } = useForm<FormValues>();
        const { fields, append, remove } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <form>
            <input {...register('title')} />
            {fields.map((field, index) => {
              return (
                <div key={field.key}>
                  <input {...register(`test.${index}.title` as const)} />
                  <button type="button" onClick={() => remove(index)}>
                    Remove child
                  </button>
                  <NestedComponent
                    childIndex={index}
                    control={control}
                    register={register}
                  />
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => append({ title: 'test', nested: [] })}
            >
              Add child
            </button>
          </form>
        );
      };

      render(<Component />);

      const addChild = () => fireEvent.click(screen.getByText('Add child'));

      addChild();

      expect(screen.getByText('Remove child')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Remove child'));

      expect(screen.queryByText('Remove child')).not.toBeInTheDocument();

      addChild();

      expect(screen.getByText('Remove child')).toBeInTheDocument();
    });
  });

  describe('with should unregister true', () => {
    it('not unregister field if unregister method is triggered', () => {
      let getValues: any;
      const Component = () => {
        const {
          register,
          unregister,
          control,
          getValues: tempGetValues,
        } = useForm();
        const { fields, append } = useFieldArray({ name: 'test', control });
        getValues = tempGetValues;

        React.useEffect(() => {
          if (fields.length >= 3) {
            unregister('test');
          }
        }, [fields, unregister]);

        return (
          <div>
            {fields.map((field, i) => (
              <input key={field.key} {...register(`test.${i}.value`)} />
            ))}
            <button type={'button'} onClick={() => append({ value: '' })}>
              append
            </button>
          </div>
        );
      };

      render(<Component />);

      const button = screen.getByRole('button', { name: /append/i });

      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.click(button);

      expect(getValues()).toEqual({
        test: [{ value: '' }, { value: '' }, { value: '' }],
      });
    });

    it('remove field array after useFieldArray is unmounted', () => {
      type FormValues = {
        test: { name: string }[];
      };

      const FieldArray = ({ control }: { control: Control<FormValues> }) => {
        const { fields } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <div>
            {fields.map((item, index) => {
              return (
                <input key={item.key} name={`test.${index}.name` as const} />
              );
            })}
          </div>
        );
      };

      const App = () => {
        const [show, setShow] = React.useState(true);
        const { control } = useForm<FormValues>({
          shouldUnregister: true,
          defaultValues: {
            test: [{ name: 'test' }],
          },
        });

        return (
          <div>
            {show && <FieldArray control={control} />}
            <button type={'button'} onClick={() => setShow(!show)}>
              toggle
            </button>
          </div>
        );
      };

      render(<App />);

      expect(screen.getByRole('textbox')).toBeVisible();

      fireEvent.click(screen.getByRole('button'));

      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('keep the shifted nested field array when a previous row is removed with shouldUnregister', () => {
      type FormValues = {
        items: {
          name: string;
          nested: { value: string }[];
        }[];
      };

      let getValues: UseFormReturn<FormValues>['getValues'];

      const Nested = ({
        control,
        index,
      }: {
        control: Control<FormValues>;
        index: number;
      }) => {
        const { fields } = useFieldArray({
          control,
          name: `items.${index}.nested` as 'items.0.nested',
        });

        return (
          <>
            {fields.map((field, i) => (
              <input
                key={field.key}
                aria-label={`nested-${index}-${i}`}
                {...control.register(
                  `items.${index}.nested.${i}.value` as const,
                )}
              />
            ))}
          </>
        );
      };

      const Component = () => {
        const {
          control,
          register,
          getValues: tempGetValues,
        } = useForm<FormValues>({
          shouldUnregister: true,
          defaultValues: {
            items: [
              { name: 'a', nested: [{ value: 'a0' }] },
              { name: 'b', nested: [{ value: 'b0' }] },
            ],
          },
        });
        const { fields, remove } = useFieldArray({ control, name: 'items' });

        getValues = tempGetValues;

        return (
          <form>
            {fields.map((field, index) => (
              <div key={field.key}>
                <input
                  aria-label={`name-${index}`}
                  {...register(`items.${index}.name` as const)}
                />
                <Nested control={control} index={index} />
              </div>
            ))}
            <button type="button" onClick={() => remove(0)}>
              remove first
            </button>
          </form>
        );
      };

      render(<Component />);

      expect(screen.getByLabelText('name-0')).toHaveValue('a');
      expect(screen.getByLabelText('nested-0-0')).toHaveValue('a0');
      expect(screen.getByLabelText('name-1')).toHaveValue('b');
      expect(screen.getByLabelText('nested-1-0')).toHaveValue('b0');

      fireEvent.click(screen.getByRole('button', { name: 'remove first' }));

      expect(screen.getByLabelText('name-0')).toHaveValue('b');
      expect(screen.getByLabelText('nested-0-0')).toHaveValue('b0');
      expect(screen.queryByLabelText('name-1')).not.toBeInTheDocument();
      expect(getValues()).toEqual({
        items: [{ name: 'b', nested: [{ value: 'b0' }] }],
      });
    });

    it('remove the field array values on unmount after its own remove in the same event', () => {
      type FormValues = {
        items: { name: string }[];
      };

      let getValues: UseFormReturn<FormValues>['getValues'];

      const FieldArray = ({
        control,
        onDone,
      }: {
        control: Control<FormValues>;
        onDone: () => void;
      }) => {
        const { fields, remove } = useFieldArray({ control, name: 'items' });

        return (
          <div>
            {fields.map((field, index) => (
              <input
                key={field.key}
                {...control.register(`items.${index}.name` as const)}
              />
            ))}
            <button
              type="button"
              onClick={() => {
                remove(1);
                onDone();
              }}
            >
              done
            </button>
          </div>
        );
      };

      const App = () => {
        const [show, setShow] = React.useState(true);
        const { control, getValues: tempGetValues } = useForm<FormValues>({
          shouldUnregister: true,
          defaultValues: {
            items: [{ name: 'a' }, { name: 'b' }],
          },
        });

        getValues = tempGetValues;

        return (
          <div>
            {show && (
              <FieldArray control={control} onDone={() => setShow(false)} />
            )}
          </div>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'done' }));

      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(getValues()).toEqual({});
    });

    it('unregister other fields after a field array unmounts in the same event as its own remove', async () => {
      type FormValues = {
        items: { name: string }[];
        tags: { value: string }[];
        title: string;
      };

      let getValues: UseFormReturn<FormValues>['getValues'];

      const Items = ({
        control,
        onDone,
      }: {
        control: Control<FormValues>;
        onDone: () => void;
      }) => {
        const { fields, remove } = useFieldArray({ control, name: 'items' });

        return (
          <div>
            {fields.map((field, index) => (
              <input
                key={field.key}
                {...control.register(`items.${index}.name` as const)}
              />
            ))}
            <button
              type="button"
              onClick={() => {
                remove(1);
                onDone();
              }}
            >
              done
            </button>
          </div>
        );
      };

      const Tags = ({ control }: { control: Control<FormValues> }) => {
        const { fields } = useFieldArray({ control, name: 'tags' });

        return (
          <div>
            {fields.map((field, index) => (
              <Controller
                key={field.key}
                control={control}
                name={`tags.${index}.value`}
                render={({ field }) => <input {...field} />}
              />
            ))}
          </div>
        );
      };

      const App = () => {
        const [showItems, setShowItems] = React.useState(true);
        const [showTags, setShowTags] = React.useState(true);
        const [showTitle, setShowTitle] = React.useState(false);
        const {
          control,
          register,
          formState: { isValid },
          getValues: tempGetValues,
        } = useForm<FormValues>({
          mode: 'onChange',
          shouldUnregister: true,
          defaultValues: {
            items: [{ name: 'a' }, { name: 'b' }],
            tags: [{ value: 't0' }],
          },
        });

        getValues = tempGetValues;

        return (
          <div>
            {showItems && (
              <Items control={control} onDone={() => setShowItems(false)} />
            )}
            {showTags && <Tags control={control} />}
            {showTitle && <input {...register('title', { required: true })} />}
            <button type="button" onClick={() => setShowTags(false)}>
              hide tags
            </button>
            <button type="button" onClick={() => setShowTitle(true)}>
              show title
            </button>
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </div>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'done' }));

      expect(getValues()).toEqual({ tags: [{ value: 't0' }] });

      fireEvent.click(screen.getByRole('button', { name: 'hide tags' }));

      expect(getValues()).toEqual({});

      expect(await screen.findByText('valid')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'show title' }));

      expect(await screen.findByText('invalid')).toBeVisible();
    });

    it('unregister a sibling field array that unmounts in the same event as another array op', () => {
      type FormValues = {
        items: { name: string }[];
        itemsExtra: { name: string }[];
      };

      let getValues: UseFormReturn<FormValues>['getValues'];

      const ItemsExtra = ({ control }: { control: Control<FormValues> }) => {
        const { fields } = useFieldArray({ control, name: 'itemsExtra' });

        return (
          <div>
            {fields.map((field, index) => (
              <input
                key={field.key}
                {...control.register(`itemsExtra.${index}.name` as const)}
              />
            ))}
          </div>
        );
      };

      const App = () => {
        const [showExtra, setShowExtra] = React.useState(true);
        const { control, getValues: tempGetValues } = useForm<FormValues>({
          shouldUnregister: true,
          defaultValues: {
            items: [{ name: 'a' }, { name: 'b' }],
            itemsExtra: [{ name: 'x' }],
          },
        });
        const { fields, remove } = useFieldArray({ control, name: 'items' });

        getValues = tempGetValues;

        return (
          <div>
            {fields.map((field, index) => (
              <input
                key={field.key}
                {...control.register(`items.${index}.name` as const)}
              />
            ))}
            {showExtra && <ItemsExtra control={control} />}
            <button
              type="button"
              onClick={() => {
                remove(1);
                setShowExtra(false);
              }}
            >
              done
            </button>
          </div>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'done' }));

      expect(screen.getAllByRole('textbox')).toHaveLength(1);
      expect(getValues()).toEqual({ items: [{ name: 'a' }] });
    });
  });

  describe('setError', () => {
    it('be able to set an field array error', async () => {
      const Component = () => {
        const {
          register,
          setError,
          control,
          formState: { errors },
        } = useForm();
        const { fields, append, remove } = useFieldArray({
          name: 'test',
          control,
        });

        React.useEffect(() => {
          if (fields.length === 0) {
            setError('test', {
              type: 'min length',
            });
          }
        }, [fields, setError]);

        return (
          <div>
            {fields.map((_, i) => (
              <div key={i.toString()}>
                <input {...register(`test.${i}.value`)} />
                <button type={'button'} onClick={() => remove(i)}>
                  delete
                </button>
              </div>
            ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
            <button>submit</button>
            <p>{errors.test && 'Error'}</p>
          </div>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      fireEvent.click(screen.getByRole('button', { name: 'delete' }));

      expect(await screen.findByText('Error')).toBeVisible();
    });
  });

  describe('with reset', () => {
    it('reset with field array', async () => {
      let fieldsTemp: unknown[] = [];

      const App = () => {
        const { register, reset, control } = useForm({
          defaultValues: {
            test: [{ value: 'default' }],
          },
        });
        const { fields, append } = useFieldArray({
          name: 'test',
          control,
        });
        fieldsTemp = fields;

        return (
          <form>
            {fields.map((field, index) => {
              return (
                <input key={field.key} {...register(`test.${index}.value`)} />
              );
            })}

            <button
              type={'button'}
              onClick={() => {
                append({ value: 'test' });
              }}
            >
              append
            </button>

            <button
              type={'button'}
              onClick={() => {
                reset();
              }}
            >
              reset
            </button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      fireEvent.click(screen.getByRole('button', { name: 'reset' }));

      expect(fieldsTemp).toEqual([{ key: '2', value: { value: 'default' } }]);
    });

    it('only notify a useWatch subscriber once when reset is called', () => {
      let renderCount = 0;

      const Watch = ({ control }: { control: Control<any> }) => {
        useWatch({ control, name: 'test' });
        renderCount++;
        return null;
      };

      const App = () => {
        const { register, reset, control } = useForm({
          defaultValues: {
            test: [{ value: 'default' }],
          },
        });
        const { fields } = useFieldArray({
          name: 'test',
          control,
        });

        return (
          <form>
            {fields.map((field, index) => (
              <input key={field.key} {...register(`test.${index}.value`)} />
            ))}

            <button
              type={'button'}
              onClick={() => reset({ test: [{ value: 'reset' }] })}
            >
              reset
            </button>

            <Watch control={control} />
          </form>
        );
      };

      render(<App />);
      renderCount = 0;

      fireEvent.click(screen.getByRole('button', { name: 'reset' }));

      expect(renderCount).toBe(1);
    });

    it('reset with field array with shouldUnregister set to false', () => {
      const { result } = renderHook(() => {
        const { register, reset, control } = useForm({
          defaultValues: {
            test: [{ value: 'default' }],
          },
        });
        const { fields, append } = useFieldArray({
          name: 'test',
          control,
        });
        return { register, reset, fields, append };
      });

      act(() => {
        result.current.append({ value: 'test' });
      });

      result.current.register('test.0.value');

      act(() => {
        result.current.reset();
      });

      expect(result.current.fields).toEqual([
        { key: '2', value: { value: 'default' } },
      ]);

      act(() => {
        result.current.reset({
          test: [{ value: 'data' }],
        });
      });

      expect(result.current.fields).toEqual([
        { key: '3', value: { value: 'data' } },
      ]);
    });

    it('reset with async', async () => {
      type FormValues = {
        test: {
          value: string;
          nestedArray: {
            value: string;
          }[];
        }[];
      };

      const Nested = ({
        index,
        control,
      }: {
        control: Control<FormValues>;
        index: number;
      }) => {
        const { fields } = useFieldArray<FormValues>({
          name: `test.${index}.nestedArray` as const,
          control,
        });

        return (
          <div>
            {fields.map((item, i) => (
              <input
                key={item.key}
                {...control.register(
                  `test.${index}.nestedArray.${i}.value` as const,
                )}
              />
            ))}
          </div>
        );
      };

      const Component = () => {
        const { register, reset, control } = useForm<FormValues>();
        const { fields } = useFieldArray({
          name: 'test',
          control,
        });

        React.useEffect(() => {
          setTimeout(() => {
            reset({
              test: [
                { value: '1', nestedArray: [{ value: '2' }] },
                { value: '3', nestedArray: [{ value: '4' }] },
              ],
            });
          });
        }, [reset]);

        return (
          <form>
            {fields.map((item, i) => (
              <fieldset key={item.key}>
                <input {...register(`test.${i}.value` as const)} />

                <Nested control={control} index={i} />
              </fieldset>
            ))}
          </form>
        );
      };

      render(<Component />);

      await waitFor(() =>
        expect(screen.getAllByRole('textbox')).toHaveLength(4),
      );
    });

    it('update isDirty after reset when using fieldArray operations with useFormState subscription', () => {
      const { result } = renderHook(() => {
        const { control, reset } = useForm({
          defaultValues: {
            test: [{ value: 'default' }],
          },
        });
        const { fields, append, remove } = useFieldArray({
          name: 'test',
          control,
        });
        const { isDirty } = useFormState({ control });

        return { fields, append, remove, reset, isDirty };
      });

      expect(result.current.isDirty).toBeFalsy();

      act(() => {
        result.current.append({ value: 'new' });
      });

      expect(result.current.isDirty).toBeTruthy();
      expect(result.current.fields.length).toBe(2);

      act(() => {
        result.current.reset();
      });

      expect(result.current.isDirty).toBeFalsy();
      expect(result.current.fields.length).toBe(1);
    });
  });

  describe('with setValue', () => {
    it.each(['setValue', 'setValues'])(
      'clear the displayed rows when %s sets a field array to null',
      (method) => {
        const { result } = renderHook(() => {
          const { control, getValues, setValue, setValues } = useForm<{
            items: { name: string }[] | null;
          }>({ defaultValues: { items: [{ name: 'old' }] } });
          const { fields, append } = useFieldArray({ control, name: 'items' });

          return { fields, append, getValues, setValue, setValues };
        });
        const oldKey = result.current.fields[0].key;

        act(() => {
          if (method === 'setValue') {
            result.current.setValue('items', null);
          } else {
            result.current.setValues({ items: null });
          }
        });

        expect(result.current.getValues('items')).toBeNull();
        expect(result.current.fields).toEqual([]);

        act(() => result.current.append({ name: 'new' }));
        expect(result.current.fields[0].value.name).toBe('new');
        expect(result.current.fields[0].key).not.toBe(oldKey);
      },
    );

    it.each([
      ['setValue', 'null'],
      ['setValue', 'an object without the array'],
      ['setValues', 'null'],
    ])(
      'clear the displayed rows when %s sets the parent of a field array to %s',
      async (method, parent) => {
        let methods: UseFormReturn<{
          group: { title: string; items?: { name: string }[] } | null;
        }>;

        const App = () => {
          methods = useForm<{
            group: { title: string; items?: { name: string }[] } | null;
          }>({
            defaultValues: {
              group: { title: 'title', items: [{ name: 'old' }] },
            },
          });
          const { fields } = useFieldArray({
            control: methods.control,
            name: 'group.items',
          });

          return (
            <form>
              <input {...methods.register('group.title')} />
              {fields.map((field, index) => (
                <input
                  key={field.key}
                  {...methods.register(`group.items.${index}.name`)}
                />
              ))}
            </form>
          );
        };

        render(<App />);

        expect(screen.getByDisplayValue('old')).toBeVisible();

        const group = parent === 'null' ? null : { title: 'new title' };

        act(() => {
          if (method === 'setValue') {
            methods.setValue('group', group);
          } else {
            methods.setValues({ group });
          }
        });

        expect(methods.getValues('group.items')).toBeUndefined();
        await waitFor(() =>
          expect(screen.queryByDisplayValue('old')).not.toBeInTheDocument(),
        );
      },
    );

    it('clear the rows of a nested field array that setValue drops from a row', async () => {
      type FormValues = {
        group: { items: { name: string; tags?: { value: string }[] }[] };
      };
      let methods: UseFormReturn<FormValues>;

      const Tags = () => {
        const { fields } = useFieldArray({
          control: methods.control,
          name: 'group.items.0.tags',
        });

        return <p>tags: {fields.length}</p>;
      };

      const App = () => {
        methods = useForm<FormValues>({
          defaultValues: {
            group: { items: [{ name: 'item', tags: [{ value: 'tag' }] }] },
          },
        });

        return <Tags />;
      };

      render(<App />);

      expect(screen.getByText('tags: 1')).toBeVisible();

      act(() => methods.setValue('group', { items: [{ name: 'item' }] }));

      expect(await screen.findByText('tags: 0')).toBeVisible();
    });

    it.each(['setValue', 'setValues'])(
      'clear the rows of a nested field array when %s replaces the rows of its registered parent',
      (method) => {
        const { result } = renderHook(() => {
          const methods = useForm<{
            items: { name: string; tags?: { value: string }[] }[];
          }>({
            defaultValues: {
              items: [{ name: 'old', tags: [{ value: 'tag' }] }],
            },
          });
          const { control } = methods;
          const items = useFieldArray({ control, name: 'items' });
          const tags = useFieldArray({ control, name: 'items.0.tags' });

          return { ...methods, items, tags };
        });

        expect(result.current.tags.fields).toHaveLength(1);

        act(() => {
          if (method === 'setValue') {
            result.current.setValue('items', [{ name: 'new' }]);
          } else {
            result.current.setValues({ items: [{ name: 'new' }] });
          }
        });

        expect(result.current.items.fields).toEqual([
          { key: expect.any(String), value: { name: 'new' } },
        ]);
        expect(result.current.tags.fields).toEqual([]);
      },
    );

    it('not notify a field array that was already absent when setValues updates another field', () => {
      const { result } = renderHook(() => {
        const methods = useForm<{
          title: string;
          group: { items?: { name: string }[] };
        }>({
          defaultValues: { title: '', group: {} },
        });
        const { fields } = useFieldArray({
          control: methods.control,
          name: 'group.items',
        });

        return { ...methods, fields };
      });

      act(() => result.current.setValue('group', {}));

      expect(result.current.getValues('group.items')).toBeUndefined();

      const next = jest.spyOn(result.current.control._subjects.array, 'next');

      act(() => result.current.setValues({ title: 'new', group: {} }));

      expect(result.current.getValues('title')).toBe('new');
      expect(next).not.toHaveBeenCalled();
    });

    it.each([null, undefined])(
      'notify a field array once when setValue sets it to %s through its parent',
      (items) => {
        const { result } = renderHook(() => {
          const methods = useForm<{
            group: { items?: { name: string }[] | null };
          }>({
            defaultValues: { group: { items: [{ name: 'old' }] } },
          });
          const { fields } = useFieldArray({
            control: methods.control,
            name: 'group.items',
          });
          methods.register('group.items.0.name');

          return { ...methods, fields };
        });
        const next = jest.spyOn(result.current.control._subjects.array, 'next');

        act(() => result.current.setValue('group', { items }));

        expect(next.mock.calls.map(([{ name }]) => name)).toEqual([
          'group.items',
        ]);
        expect(result.current.fields).toEqual([]);
      },
    );

    it('only notify the field arrays that setValue removes', () => {
      const { result } = renderHook(() => {
        const methods = useForm<{
          title: string;
          first: { items: { name: string }[] } | null;
          second: { items: { name: string }[] };
        }>({
          defaultValues: {
            title: '',
            first: { items: [{ name: 'a' }] },
            second: { items: [{ name: 'b' }] },
          },
        });
        const { control } = methods;
        const first = useFieldArray({ control, name: 'first.items' });
        const second = useFieldArray({ control, name: 'second.items' });

        return { ...methods, first, second };
      });
      const next = jest.spyOn(result.current.control._subjects.array, 'next');

      act(() => result.current.setValue('title', 'new'));

      expect(next).not.toHaveBeenCalled();

      act(() => result.current.setValue('first', null));

      expect(next.mock.calls.map(([{ name }]) => name)).toEqual([
        'first.items',
      ]);
      expect(result.current.first.fields).toEqual([]);
      expect(result.current.second.fields).toHaveLength(1);
    });

    it.each(['isDirty', 'dirtyFields'])(
      'should set name to dirtyFieldRef if array field values are different with default value when formState.%s is defined',
      async (property) => {
        let setValue: any;
        let formState: any;
        const Component = () => {
          const {
            register,
            control,
            formState: tempFormState,
            setValue: tempSetValue,
            watch,
          } = useForm({
            defaultValues: {
              test: [
                { name: 'default' },
                { name: 'default1' },
                { name: 'default2' },
              ],
            },
          });
          const { fields } = useFieldArray({ name: 'test', control });
          watch();

          setValue = tempSetValue;
          formState = tempFormState;
          formState[property];

          return (
            <form>
              {fields.map((field, i) => (
                <input
                  key={field.key}
                  {...register(`test.${i}.name` as const)}
                />
              ))}
            </form>
          );
        };

        render(<Component />);

        await act(async () => {
          setValue(
            'test',
            [
              { name: 'default_update' },
              { name: 'default1' },
              { name: 'default2' },
            ],
            { shouldDirty: true },
          );
        });

        if (property === 'dirtyFields') {
          expect(formState.dirtyFields).toEqual({
            test: [{ name: true }, undefined, undefined],
          });
        } else {
          expect(formState.isDirty).toBeTruthy();
        }
      },
    );

    it('not remount field-array rows on consecutive descendant setValue calls (key thrashing regression, #13420)', async () => {
      const mountCounts: number[] = [0, 0, 0];

      const Row = ({
        index,
        register,
      }: {
        index: number;
        register: UseFormReturn<{
          test: { name: string }[];
        }>['register'];
      }) => {
        React.useEffect(() => {
          mountCounts[index] += 1;
        }, [index]);

        return <input {...register(`test.${index}.name` as const)} />;
      };

      let setValue: UseFormReturn<{
        test: { name: string }[];
      }>['setValue'];

      const Component = () => {
        const {
          register,
          control,
          setValue: tempSetValue,
        } = useForm({
          defaultValues: {
            test: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
          },
        });
        const { fields } = useFieldArray({ name: 'test', control });

        setValue = tempSetValue;

        return (
          <form>
            {fields.map((field, i) => (
              <Row key={field.key} index={i} register={register} />
            ))}
          </form>
        );
      };

      render(<Component />);

      // Each row mounts exactly once on initial render.
      expect(mountCounts).toEqual([1, 1, 1]);

      // These are sibling-field writes on the same rows. useFieldArray is
      // supposed to decouple row rendering from descendant value changes, so
      // none of the rows should unmount/remount.
      await act(async () => {
        setValue('test.0.name', 'a1');
      });
      await act(async () => {
        setValue('test.1.name', 'b1');
      });
      await act(async () => {
        setValue('test.2.name', 'c1');
      });

      // When useFieldArray receives an array notification for the `test` root
      // on a descendant setValue, it regenerates every field id, so React
      // unmounts and remounts every row on each call -> mount counts climb
      // (key thrashing, the regression introduced by #13420).
      expect(mountCounts).toEqual([1, 1, 1]);
    });

    it('not re-render the useFieldArray host on a descendant setValue (#13420)', async () => {
      let renderCount = 0;

      let setValue: UseFormReturn<{
        test: { name: string }[];
      }>['setValue'];

      const Component = () => {
        const {
          register,
          control,
          setValue: tempSetValue,
        } = useForm({
          defaultValues: {
            test: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
          },
        });
        const { fields } = useFieldArray({ name: 'test', control });

        setValue = tempSetValue;
        renderCount += 1;

        return (
          <form>
            {fields.map((field, i) => (
              <input key={field.key} {...register(`test.${i}.name` as const)} />
            ))}
          </form>
        );
      };

      render(<Component />);

      const rendersAfterMount = renderCount;

      // A descendant write only changes a single leaf value; it must not push
      // a new array snapshot into useFieldArray, so the component owning the
      // field array should not re-render.
      await act(async () => {
        setValue('test.0.name', 'a1');
      });
      await act(async () => {
        setValue('test.1.name', 'b1');
      });
      await act(async () => {
        setValue('test.2.name', 'c1');
      });

      // #13420 emitted an array notification for the `test` root on every
      // descendant setValue, which called setFields and re-rendered the host
      // on every keystroke-equivalent write.
      expect(renderCount).toBe(rendersAfterMount);
    });

    it('resize a nested field array when setValue targets an ancestor object path (#13621)', async () => {
      let setValue: UseFormReturn<{
        myForm: { userDetails: { firstName: string; lastName: string }[] };
      }>['setValue'];
      let fieldsLength = 0;

      const Component = () => {
        const {
          register,
          control,
          setValue: tempSetValue,
        } = useForm({
          defaultValues: {
            myForm: {
              userDetails: [{ firstName: '', lastName: '' }],
            },
          },
        });
        const { fields } = useFieldArray({
          name: 'myForm.userDetails',
          control,
        });

        setValue = tempSetValue;
        fieldsLength = fields.length;

        return (
          <form>
            {fields.map((field, i) => (
              <input
                key={field.key}
                {...register(`myForm.userDetails.${i}.firstName` as const)}
              />
            ))}
          </form>
        );
      };

      render(<Component />);

      expect(fieldsLength).toBe(1);

      await act(async () => {
        setValue('myForm', {
          userDetails: [
            { firstName: 'Foo', lastName: 'Far' },
            { firstName: 'Boo', lastName: 'Bar' },
          ],
        });
      });

      expect(fieldsLength).toBe(2);
    });

    describe('when setValue targets the parent object', () => {
      type FormValues = {
        section: { title: string; items: { value: string }[] };
      };
      let setValue: UseFormReturn<FormValues>['setValue'];
      let getValues: UseFormReturn<FormValues>['getValues'];

      const renderSection = (
        items: { value: string }[],
        rules?: UseFieldArrayProps<FormValues, 'section.items'>['rules'],
      ) => {
        const Component = () => {
          const {
            register,
            control,
            formState,
            setValue: tempSetValue,
            getValues: tempGetValues,
          } = useForm<FormValues>({
            defaultValues: { section: { title: '', items } },
          });
          const { fields } = useFieldArray({
            control,
            name: 'section.items',
            rules,
          });
          setValue = tempSetValue;
          getValues = tempGetValues;

          return (
            <form>
              <input {...register('section.title')} />
              {fields.map((field, index) => (
                <input
                  key={field.key}
                  data-testid="row"
                  {...register(`section.items.${index}.value`)}
                />
              ))}
              <p>{formState.errors.section?.items?.root?.message}</p>
            </form>
          );
        };

        render(<Component />);
      };

      const rows = (values: string[]) => values.map((value) => ({ value }));

      it.each([
        ['grow an array with rules', ['a'], ['x', 'y', 'z'], true],
        ['fill an empty array with rules', [], ['x', 'y', 'z'], true],
        ['fill an empty array without rules', [], ['x', 'y'], false],
        ['shrink an array with rules', ['a', 'b', 'c'], ['z'], true],
        ['keep the rows on an unchanged write', ['a'], ['a'], true],
      ])('%s', async (_, before, after, withRules) => {
        renderSection(rows(before), withRules ? { required: true } : undefined);

        act(() => {
          setValue('section', {
            title: 'title',
            items: rows(after),
          });
        });

        await waitFor(() =>
          expect(
            screen
              .getAllByTestId('row')
              .map((row) => (row as HTMLInputElement).value),
          ).toEqual(after),
        );
        expect(getValues('section.items')).toEqual(rows(after));
      });

      it('validate the array rules against the new rows with shouldValidate', async () => {
        renderSection(rows(['a']), {
          maxLength: { value: 2, message: 'at most 2 rows' },
        });

        act(() => {
          setValue(
            'section',
            { title: 'title', items: rows(['x', 'y', 'z']) },
            { shouldValidate: true },
          );
        });

        expect(await screen.findByText('at most 2 rows')).toBeVisible();
        expect(screen.getAllByTestId('row')).toHaveLength(3);
      });

      it('render the rows of an empty nested field array when its row object is set', async () => {
        type NestedValues = {
          rows: { name: string; tags: { label: string }[] }[];
        };
        let setValue: UseFormReturn<NestedValues>['setValue'];

        const Tags = ({
          control,
          register,
        }: {
          control: Control<NestedValues>;
          register: UseFormRegister<NestedValues>;
        }) => {
          const { fields } = useFieldArray({ control, name: 'rows.0.tags' });

          return fields.map((field, index) => (
            <input
              key={field.key}
              data-testid="tag"
              {...register(`rows.0.tags.${index}.label`)}
            />
          ));
        };

        const Component = () => {
          const {
            control,
            register,
            setValue: tempSetValue,
          } = useForm<NestedValues>({
            defaultValues: { rows: [{ name: 'row', tags: [] }] },
          });
          useFieldArray({ control, name: 'rows' });
          setValue = tempSetValue;

          return (
            <form>
              <input {...register('rows.0.name')} />
              <Tags control={control} register={register} />
            </form>
          );
        };

        render(<Component />);

        act(() => {
          setValue('rows.0', {
            name: 'row',
            tags: [{ label: 'one' }, { label: 'two' }],
          });
        });

        await waitFor(() =>
          expect(screen.getAllByTestId('tag')).toHaveLength(2),
        );
        expect(screen.getAllByTestId('tag')[1]).toHaveValue('two');
      });
    });

    it.each(['dirtyFields'])(
      'should unset name from dirtyFieldRef if array field values are not different with default value when formState.%s is defined',
      (property) => {
        let setValue: any;
        let formState: any;
        const Component = () => {
          const {
            register,
            control,
            formState: tempFormState,
            setValue: tempSetValue,
          } = useForm({
            defaultValues: {
              test: [
                { name: 'default' },
                { name: 'default1' },
                { name: 'default2' },
              ],
            },
          });
          const { fields } = useFieldArray({ name: 'test', control });

          setValue = tempSetValue;
          formState = tempFormState;
          formState[property];

          return (
            <form>
              {fields.map((field, i) => (
                <input
                  key={field.key}
                  {...register(`test.${i}.name` as const)}
                />
              ))}
            </form>
          );
        };

        render(<Component />);

        act(() => {
          setValue(
            'test',
            [
              { name: 'default_update' },
              { name: 'default1' },
              { name: 'default2' },
            ],
            { shouldDirty: true },
          );
        });

        if (property === 'dirtyFields') {
          expect(formState.dirtyFields).toEqual({
            test: [{ name: true }, undefined, undefined],
          });
        } else {
          expect(formState.isDirty).toBeTruthy();
        }

        act(() => {
          setValue(
            'test',
            [{ name: 'default' }, { name: 'default1' }, { name: 'default2' }],
            { shouldDirty: true },
          );
        });

        expect(formState.dirtyFields).toEqual({
          test: undefined,
        });
        expect(formState.isDirty).toBeFalsy();
      },
    );

    it('set nested field array correctly', async () => {
      type FormValues = {
        test: {
          firstName: string;
          lastName: string;
          keyValue: { name: string }[];
        }[];
      };

      function NestedArray({
        control,
        index,
      }: {
        control: Control<FormValues>;
        index: number;
      }) {
        const { fields } = useFieldArray({
          name: `test.${index}.keyValue` as 'test.0.keyValue',
          control,
        });

        return (
          <ul>
            {fields.map((item, i) => (
              <Controller
                key={item.key}
                render={({ field }) => (
                  <input
                    {...field}
                    aria-label={`test.${index}.keyValue.${i}.name`}
                  />
                )}
                name={`test.${index}.keyValue.${i}.name` as const}
                control={control}
              />
            ))}
          </ul>
        );
      }

      function Component() {
        const { register, control, setValue } = useForm<FormValues>({
          defaultValues: {
            test: [
              {
                firstName: 'Bill',
                lastName: 'Luo',
                keyValue: [{ name: '1a' }, { name: '1c' }],
              },
            ],
          },
        });
        const { fields } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <form>
            {fields.map((item, index) => {
              return (
                <div key={item.key}>
                  <input
                    aria-label={`test.${index}.firstName`}
                    {...register(`test.${index}.firstName` as const)}
                  />
                  <NestedArray control={control} index={index} />
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setValue('test.0.keyValue', [{ name: '2a' }])}
            >
              setValue
            </button>
          </form>
        );
      }

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'setValue' }));

      const input = screen.getByLabelText(
        'test.0.keyValue.0.name',
      ) as HTMLInputElement;

      expect(input.value).toEqual('2a');

      expect(
        (screen.getByLabelText('test.0.firstName') as HTMLInputElement).value,
      ).toEqual('Bill');
    });
  });

  describe('array of array fields', () => {
    it('remove correctly with nested field array and set shouldUnregister to false', () => {
      type FormValues = {
        fieldArray: {
          value: string;
          nestedFieldArray: {
            value: string;
          }[];
        }[];
      };

      const ArrayField = ({
        arrayIndex,
        register,
        control,
      }: {
        arrayIndex: number;
        register: UseFormReturn<FormValues>['register'];
        arrayField: Partial<FieldValues>;
        control: Control<FormValues>;
      }) => {
        const { fields, append, remove } = useFieldArray<FormValues>({
          name: `fieldArray.${arrayIndex}.nestedFieldArray` as const,
          control,
        });

        return (
          <div>
            <input {...register(`fieldArray.${arrayIndex}.value` as const)} />
            {fields.map((nestedField, index) => (
              <div key={nestedField.key}>
                <input
                  {...register(
                    `fieldArray.${arrayIndex}.nestedFieldArray.${index}.value` as const,
                  )}
                />
                <button type="button" onClick={() => remove(index)}>
                  remove
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                append({
                  value:
                    `fieldArray.${arrayIndex}.nestedFieldArray.${fields.length}.value` as const,
                });
              }}
            >
              Add nested array
            </button>
          </div>
        );
      };

      const Component = () => {
        const { register, control } = useForm<FormValues>();
        const { fields, append } = useFieldArray({
          name: 'fieldArray',
          control,
        });

        return (
          <form>
            {fields.map((field, index) => (
              <ArrayField
                key={field.key}
                arrayIndex={index}
                arrayField={field}
                register={register}
                control={control}
              />
            ))}

            <button
              type="button"
              onClick={() => {
                append({
                  value: `fieldArray[${fields.length}].value`,
                  nestedFieldArray: [],
                });
              }}
            >
              Add array
            </button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Add array',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Add nested array',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Add nested array',
        }),
      );

      fireEvent.click(
        screen.getAllByRole('button', {
          name: 'remove',
        })[0],
      );

      fireEvent.click(
        screen.getAllByRole('button', {
          name: 'remove',
        })[0],
      );

      expect(screen.getAllByRole('textbox').length).toEqual(1);
    });

    it('prepend correctly with default values on nested array fields', () => {
      type FormInputs = {
        nest: {
          test: {
            value: string;
            nestedArray: { value: string }[];
          }[];
        };
      };

      const ChildComponent = ({
        index,
        control,
      }: {
        control: Control<FormInputs>;
        index: number;
      }) => {
        const { fields } = useFieldArray<FormInputs>({
          name: `nest.test.${index}.nestedArray` as const,
          control,
        });

        return (
          <>
            {fields.map((item, i) => (
              <input
                key={item.key}
                {...control.register(
                  `nest.test.${index}.nestedArray.${i}.value` as const,
                )}
              />
            ))}
          </>
        );
      };

      const Component = () => {
        const { register, control } = useForm<FormInputs>({
          defaultValues: {
            nest: {
              test: [
                { value: '1', nestedArray: [{ value: '2' }, { value: '3' }] },
                { value: '4', nestedArray: [{ value: '5' }] },
              ],
            },
          },
        });
        const { fields, prepend } = useFieldArray({
          name: 'nest.test',
          control,
        });

        return (
          <>
            {fields.map((item, i) => (
              <div key={item.key}>
                <input {...register(`nest.test.${i}.value` as const)} />
                <ChildComponent control={control} index={i} />
              </div>
            ))}

            <button
              type={'button'}
              onClick={() => prepend({ value: 'test', nestedArray: [] })}
            >
              prepend
            </button>
          </>
        );
      };

      render(<Component />);

      expect(screen.getAllByRole('textbox')).toHaveLength(5);

      fireEvent.click(screen.getByRole('button', { name: /prepend/i }));

      expect(screen.getAllByRole('textbox')).toHaveLength(6);

      expect(
        (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
      ).toEqual('test');
    });

    it('render correct amount of child array fields', async () => {
      type FormValues = {
        nest: {
          test: {
            value: string;
            nestedArray: {
              value: string;
            }[];
          }[];
        };
      };
      const ChildComponent = ({
        index,
        control,
      }: {
        control: Control<FormValues>;
        index: number;
      }) => {
        const { fields } = useFieldArray<FormValues>({
          name: `nest.test.${index}.nestedArray` as const,
          control,
        });

        return (
          <div>
            {fields.map((item, i) => (
              <input
                key={item.key}
                {...control.register(
                  `nest.test.${index}.nestedArray.${i}.value` as const,
                )}
              />
            ))}
          </div>
        );
      };

      const Component = () => {
        const { register, control } = useForm({
          defaultValues: {
            nest: {
              test: [
                { value: '1', nestedArray: [{ value: '2' }] },
                { value: '3', nestedArray: [{ value: '4' }] },
              ],
            },
          },
        });
        const { fields, remove, append } = useFieldArray({
          name: 'nest.test',
          control,
        });

        return (
          <div>
            {fields.map((item, i) => (
              <div key={item.key}>
                <input {...register(`nest.test.${i}.value` as const)} />

                <ChildComponent control={control} index={i} />

                <button
                  type={'button'}
                  onClick={() => remove(i)}
                  data-testid={item.value.value}
                >
                  remove
                </button>
              </div>
            ))}

            <button
              type={'button'}
              onClick={() => append({ value: 'test', nestedArray: [] })}
            >
              append
            </button>
          </div>
        );
      };

      render(<Component />);

      expect(screen.getAllByRole('textbox')).toHaveLength(4);

      fireEvent.click(screen.getByTestId('1'));

      expect(screen.getAllByRole('textbox')).toHaveLength(2);

      fireEvent.click(screen.getByRole('button', { name: /append/i }));

      expect(screen.getAllByRole('textbox')).toHaveLength(3);
    });

    it('populate all array fields with setValue when name match Field Array', () => {
      type FormInputs = {
        nest: {
          value: number;
          nestedArray: {
            value: number;
          }[];
        }[];
      };

      const ChildComponent = ({
        index,
        control,
      }: {
        control: Control<FormInputs>;
        index: number;
      }) => {
        const { fields } = useFieldArray<FormInputs>({
          name: `nest.${index}.nestedArray` as const,
          control,
        });

        return (
          <div>
            {fields.map((item, i) => (
              <label key={item.key}>
                {`nest.${index}.nestedArray.${i}.value`}
                <input
                  {...control.register(
                    `nest.${index}.nestedArray.${i}.value` as const,
                  )}
                />
              </label>
            ))}
          </div>
        );
      };

      const Component = () => {
        const { register, control, setValue } = useForm<FormInputs>();
        const { fields } = useFieldArray({
          name: 'nest',
          control,
        });

        React.useEffect(() => {
          setValue('nest', [
            {
              value: 1,
              nestedArray: [
                {
                  value: 11,
                },
              ],
            },
            {
              value: 2,
              nestedArray: [
                {
                  value: 21,
                },
              ],
            },
          ]);
        }, [setValue]);

        return (
          <div>
            {fields.map((item, i) => (
              <div key={item.key}>
                <label>
                  {`nest.${i}.value`}
                  <input {...register(`nest.${i}.value` as const)} />
                </label>

                <ChildComponent control={control} index={i} />
              </div>
            ))}
          </div>
        );
      };

      render(<Component />);

      const nestInput0 = screen.getByRole('textbox', {
        name: 'nest.0.value',
      });
      const nestInput1 = screen.getByRole('textbox', { name: 'nest.1.value' });
      const nestedArrayInput0 = screen.getByRole('textbox', {
        name: 'nest.0.nestedArray.0.value',
      });
      const nestedArrayInput1 = screen.getByRole('textbox', {
        name: 'nest.1.nestedArray.0.value',
      });

      expect(nestInput0).toHaveValue('1');
      expect(nestedArrayInput0).toHaveValue('11');
      expect(nestInput1).toHaveValue('2');
      expect(nestedArrayInput1).toHaveValue('21');
    });

    it('populate all array fields correctly with setValue', () => {
      type FormValues = {
        nest: {
          value: number;
          nestedArray: { value: number }[];
        }[];
      };

      const ChildComponent = ({
        index,
        control,
      }: {
        control: Control<FormValues>;
        index: number;
      }) => {
        const { fields } = useFieldArray<FormValues>({
          name: `nest.${index}.nestedArray` as const,
          control,
        });

        return (
          <div>
            {fields.map((item, i) => (
              <label key={item.key}>
                {`nest.${index}.nestedArray.${i}.value`}
                <input
                  {...control.register(
                    `nest.${index}.nestedArray.${i}.value` as const,
                  )}
                />
              </label>
            ))}
          </div>
        );
      };

      const Component = () => {
        const { register, control, setValue } = useForm<FormValues>();
        const { fields } = useFieldArray({
          name: 'nest',
          control,
        });

        React.useEffect(() => {
          setValue(
            'nest',
            [
              {
                value: 1,
                nestedArray: [
                  {
                    value: 11,
                  },
                ],
              },
              {
                value: 2,
                nestedArray: [
                  {
                    value: 21,
                  },
                ],
              },
            ],
            { shouldDirty: true },
          );
        }, [setValue]);

        return (
          <div>
            {fields.map((item, i) => (
              <div key={item.key}>
                <label>
                  {`nest.${i}.value`}
                  <input {...register(`nest.${i}.value` as const)} />
                </label>

                <ChildComponent control={control} index={i} />
              </div>
            ))}
          </div>
        );
      };

      render(<Component />);

      const nestInput0 = screen.getByRole('textbox', { name: 'nest.0.value' });
      const nestInput1 = screen.getByRole('textbox', { name: 'nest.1.value' });
      const nestedArrayInput0 = screen.getByRole('textbox', {
        name: 'nest.0.nestedArray.0.value',
      });
      const nestedArrayInput1 = screen.getByRole('textbox', {
        name: 'nest.1.nestedArray.0.value',
      });

      expect(nestInput0).toHaveValue('1');
      expect(nestedArrayInput0).toHaveValue('11');
      expect(nestInput1).toHaveValue('2');
      expect(nestedArrayInput1).toHaveValue('21');
    });

    it('worked with deep nested field array without chaining useFieldArray', () => {
      type FormValues = {
        nest: {
          value: string;
          nestedArray: { deepNest: { value: string }[] };
        }[];
      };

      const ChildComponent = ({
        index,
        control,
      }: {
        control: Control<FormValues>;
        index: number;
      }) => {
        const { fields, append } = useFieldArray<FormValues>({
          name: `nest.${index}.nestedArray.deepNest` as const,
          control,
        });

        return (
          <div>
            {fields.map((item, i) => (
              <label key={item.key}>
                {`nest.${index}.nestedArray.deepNest.${i}.value`}
                <input
                  {...control.register(
                    `nest.${index}.nestedArray.deepNest.${i}.value` as const,
                  )}
                />
              </label>
            ))}
            <button type={'button'} onClick={() => append({ value: 'test' })}>
              append
            </button>
          </div>
        );
      };

      const Component = () => {
        const { register, control, setValue, reset } = useForm<FormValues>();
        const { fields } = useFieldArray({
          name: 'nest',
          control,
        });

        React.useEffect(() => {
          reset({
            nest: [
              {
                value: '1',
                nestedArray: {
                  deepNest: [
                    {
                      value: '1',
                    },
                  ],
                },
              },
            ],
          });
        }, [reset]);

        return (
          <div>
            {fields.map((item, i) => (
              <div key={item.key}>
                <label>
                  {`nest.${i}.value`}
                  <input {...register(`nest.${i}.value` as const)} />
                </label>
                <ChildComponent control={control} index={i} />
                <button
                  type={'button'}
                  onClick={() => {
                    setValue(
                      'nest',
                      [
                        {
                          value: 'newV1',
                          nestedArray: {
                            deepNest: [
                              {
                                value: 'new1',
                              },
                              {
                                value: 'new2',
                              },
                              {
                                value: 'new3',
                              },
                            ],
                          },
                        },
                      ],
                      { shouldDirty: true },
                    );
                  }}
                >
                  setValue
                </button>
              </div>
            ))}
          </div>
        );
      };

      render(<Component />);

      expect(screen.getAllByRole('textbox')).toHaveLength(2);
      const nestInput = screen.getByRole('textbox', { name: 'nest.0.value' });
      const deepNestInput0 = screen.getByRole('textbox', {
        name: 'nest.0.nestedArray.deepNest.0.value',
      });

      expect(nestInput).toHaveValue('1');
      expect(deepNestInput0).toHaveValue('1');

      fireEvent.click(screen.getByRole('button', { name: 'setValue' }));

      const deepNestInput1 = screen.getByRole('textbox', {
        name: 'nest.0.nestedArray.deepNest.1.value',
      });
      const deepNestInput2 = screen.getByRole('textbox', {
        name: 'nest.0.nestedArray.deepNest.2.value',
      });

      expect(screen.getByRole('textbox', { name: 'nest.0.value' })).toHaveValue(
        'newV1',
      );
      expect(
        screen.getByRole('textbox', {
          name: 'nest.0.nestedArray.deepNest.0.value',
        }),
      ).toHaveValue('new1');
      expect(deepNestInput1).toHaveValue('new2');
      expect(deepNestInput2).toHaveValue('new3');

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      const deepNestInput3 = screen.getByRole('textbox', {
        name: 'nest.0.nestedArray.deepNest.3.value',
      });
      expect(deepNestInput3).toHaveValue('test');
    });

    it('allow append with deeply nested field array even with flat structure', async () => {
      const watchValue: unknown[] = [];

      const App = () => {
        const [data, setData] = React.useState({});
        const { control, handleSubmit, watch } = useForm<{
          test: {
            yourDetails: {
              firstName: string[];
              lastName: string[];
            };
          }[];
        }>();
        const { fields, append } = useFieldArray({
          control,
          name: 'test',
        });

        watchValue.push(watch());

        return (
          <form
            onSubmit={handleSubmit((data) => {
              setData(data);
            })}
          >
            {fields.map((field) => {
              return <div key={field.key} />;
            })}
            <button
              type={'button'}
              onClick={() => {
                append({
                  yourDetails: {
                    firstName: ['test', 'test1'],
                    lastName: ['test', 'test1'],
                  },
                });
              }}
            >
              append
            </button>
            <button>submit</button>
            <p>{JSON.stringify(data)}</p>
          </form>
        );
      };

      render(<App />);

      expect(watchValue[watchValue.length - 1]).toEqual({ test: [] });

      fireEvent.click(screen.getByRole('button', { name: 'append' }));

      expect(watchValue[watchValue.length - 1]).toEqual({
        test: [
          {
            yourDetails: {
              firstName: ['test', 'test1'],
              lastName: ['test', 'test1'],
            },
          },
        ],
      });

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(
        await screen.findByText(
          '{"test":[{"yourDetails":{"firstName":["test","test1"],"lastName":["test","test1"]}}]}',
        ),
      ).toBeVisible();

      // Let's check all values of renders with implicitly the number of render (for each value)
      expect(watchValue).toMatchSnapshot();
    });
  });

  describe('submit form', () => {
    it('not leave defaultValues as empty array', async () => {
      let submitData: any;
      type FormValues = {
        test: {
          value: string;
        }[];
      };
      const Component = () => {
        const { register, control, handleSubmit } = useForm<FormValues>({
          defaultValues: {
            test: [],
          },
        });
        const { fields } = useFieldArray({
          control,
          name: 'test',
        });
        const onSubmit: SubmitHandler<FormValues> = (data) => {
          submitData = data;
        };

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            {fields.map((field, i) => (
              <input
                key={field.key}
                {...register(`test.${i}.value` as const)}
              />
            ))}
            <button>submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(submitData).toEqual({
          test: [],
        }),
      );
    });
  });

  it('custom register append, prepend and insert inputs with values', () => {
    type FormValues = {
      test: {
        test: string;
        test1: string;
        test2: {
          test: string;
        }[];
      }[];
    };
    const watchValues: unknown[] = [];

    const Component = () => {
      const { control, watch } = useForm<FormValues>({
        defaultValues: {
          test: [],
        },
      });
      const { append, prepend, insert } = useFieldArray({
        control,
        name: 'test',
      });

      watchValues.push(watch('test'));

      React.useEffect(() => {
        append({
          test: 'append',
          test1: 'append',
          test2: [],
        });
      }, [append]);

      return (
        <form>
          <button
            type={'button'}
            onClick={() =>
              prepend({
                test: 'prepend',
                test1: 'prepend',
                test2: [],
              })
            }
          >
            prepend
          </button>
          <button
            type={'button'}
            onClick={() =>
              insert(1, {
                test: 'insert',
                test1: 'insert',
                test2: [],
              })
            }
          >
            insert
          </button>

          <button
            type={'button'}
            onClick={() =>
              append({
                test: 'append',
                test2: [
                  {
                    test: 'test',
                  },
                ],
                test1: '',
              })
            }
          >
            deep append
          </button>
          <button
            type={'button'}
            onClick={() =>
              prepend({
                test: 'prepend',
                test2: [
                  {
                    test: 'test',
                  },
                ],
                test1: '',
              })
            }
          >
            deep prepend
          </button>
          <button
            type={'button'}
            onClick={() =>
              insert(1, {
                test: 'insert',
                test2: [
                  {
                    test: 'test',
                  },
                ],
                test1: '',
              })
            }
          >
            deep insert
          </button>
        </form>
      );
    };

    render(<Component />);

    expect(watchValues[watchValues.length - 1]).toEqual([
      {
        test: 'append',
        test1: 'append',
        test2: [],
      },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'prepend' }));

    expect(watchValues[watchValues.length - 1]).toEqual([
      { test: 'prepend', test1: 'prepend', test2: [] },
      {
        test: 'append',
        test1: 'append',
        test2: [],
      },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'insert' }));

    expect(watchValues[watchValues.length - 1]).toEqual([
      { test: 'prepend', test1: 'prepend', test2: [] },
      {
        test: 'insert',
        test1: 'insert',
        test2: [],
      },
      {
        test: 'append',
        test1: 'append',
        test2: [],
      },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'deep append' }));

    expect(watchValues[watchValues.length - 1]).toEqual([
      { test: 'prepend', test1: 'prepend', test2: [] },
      {
        test: 'insert',
        test1: 'insert',
        test2: [],
      },
      {
        test: 'append',
        test1: 'append',
        test2: [],
      },
      {
        test: 'append',
        test1: '',
        test2: [
          {
            test: 'test',
          },
        ],
      },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'deep prepend' }));

    expect(watchValues[watchValues.length - 1]).toEqual([
      {
        test: 'prepend',
        test1: '',
        test2: [
          {
            test: 'test',
          },
        ],
      },
      { test: 'prepend', test1: 'prepend', test2: [] },
      {
        test: 'insert',
        test1: 'insert',
        test2: [],
      },
      {
        test: 'append',
        test1: 'append',
        test2: [],
      },
      {
        test: 'append',
        test1: '',
        test2: [
          {
            test: 'test',
          },
        ],
      },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'deep insert' }));

    expect(watchValues[watchValues.length - 1]).toEqual([
      {
        test: 'prepend',
        test1: '',
        test2: [
          {
            test: 'test',
          },
        ],
      },
      {
        test: 'insert',
        test1: '',
        test2: [
          {
            test: 'test',
          },
        ],
      },
      { test: 'prepend', test1: 'prepend', test2: [] },
      {
        test: 'insert',
        test1: 'insert',
        test2: [],
      },
      {
        test: 'append',
        test1: 'append',
        test2: [],
      },
      {
        test: 'append',
        test1: '',
        test2: [
          {
            test: 'test',
          },
        ],
      },
    ]);

    // Let's check all values of renders with implicitly the number of render (for each value)
    expect(watchValues).toMatchSnapshot();
  });

  it('append multiple inputs correctly', () => {
    type FormValues = {
      test: {
        value: string;
      }[];
    };

    const watchedValue: unknown[] = [];

    const Component = () => {
      const { register, control, watch } = useForm<FormValues>({
        defaultValues: {
          test: [
            {
              value: 'data',
            },
          ],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'test',
      });

      watchedValue.push(watch());

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.key} {...register(`test.${i}.value` as const)} />
          ))}
          <button
            type="button"
            onClick={() => {
              append([{ value: 'test' }, { value: 'test1' }]);
            }}
          >
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    expect(watchedValue[watchedValue.length - 1]).toEqual({
      test: [
        {
          value: 'data',
        },
      ],
    });

    fireEvent.click(screen.getByRole('button'));

    expect(watchedValue[watchedValue.length - 1]).toEqual({
      test: [
        {
          value: 'data',
        },
        { value: 'test' },
        { value: 'test1' },
      ],
    });

    // Let's check all values of renders with implicitly the number of render (for each value)
    expect(watchedValue).toMatchSnapshot();
  });

  it('update field array defaultValues when invoke setValue', async () => {
    type FormValues = {
      names: {
        name: string;
      }[];
    };

    const result: unknown[] = [];

    const Child = () => {
      const { fields } = useFieldArray<FormValues>({
        name: 'names',
      });

      return (
        <>
          {fields.map((item, index) => (
            <Controller
              key={item.key}
              name={`names.${index}.name` as const}
              render={({ field }) => <input {...field} />}
            />
          ))}
        </>
      );
    };

    function Component() {
      const [hide, setHide] = React.useState(true);
      const methods = useForm<FormValues>({
        defaultValues: {
          names: [{ name: 'will' }, { name: 'Mike' }],
        },
      });
      const { setValue, watch } = methods;

      result.push(watch());

      return (
        <form>
          <FormProvider {...methods}>{hide && <Child />}</FormProvider>
          <button type={'button'} onClick={() => setValue('names', [])}>
            Change value
          </button>
          <button type={'button'} onClick={() => setHide(!hide)}>
            Toggle hide
          </button>
        </form>
      );
    }

    render(<Component />);

    expect(result[result.length - 1]).toEqual({
      names: [
        {
          name: 'will',
        },
        {
          name: 'Mike',
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Toggle hide' }));

    expect(screen.queryAllByRole('textbox')).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Change value' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle hide' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    expect(result[result.length - 1]).toEqual({ names: [] });

    // Let's check all values of renders with implicitly the number of render (for each value)
    expect(result).toEqual([
      {
        names: [
          {
            name: 'will',
          },
          {
            name: 'Mike',
          },
        ],
      },
      {
        names: [
          {
            name: 'will',
          },
          {
            name: 'Mike',
          },
        ],
      },
      {
        names: [
          {
            name: 'will',
          },
          {
            name: 'Mike',
          },
        ],
      },
      {
        names: [],
      },
      {
        names: [],
      },
      {
        names: [],
      },
    ]);
  });

  it('unregister field array when shouldUnregister set to true', () => {
    type FormValues = {
      test: {
        value: string;
      }[];
    };

    const watchedValues: FormValues[] = [];

    const Child = ({
      control,
      register,
    }: {
      show: boolean;
      control: Control<FormValues>;
      register: UseFormRegister<FormValues>;
    }) => {
      const { fields } = useFieldArray({
        control,
        name: 'test',
        shouldUnregister: true,
      });

      return (
        <>
          {fields.map((field, i) => (
            <input key={field.key} {...register(`test.${i}.value` as const)} />
          ))}
        </>
      );
    };

    const Component = () => {
      const { register, control, watch } = useForm<FormValues>({
        defaultValues: {
          test: [{ value: 'test' }, { value: 'test1' }],
        },
      });
      const [show, setShow] = React.useState(true);

      watchedValues.push(watch());

      return (
        <form>
          {show && <Child register={register} control={control} show={show} />}
          <button type="button" onClick={() => setShow(!show)}>
            toggle
          </button>
        </form>
      );
    };

    render(<Component />);

    expect(watchedValues[watchedValues.length - 1]).toEqual({
      test: [{ value: 'test' }, { value: 'test1' }],
    });

    fireEvent.click(screen.getByRole('button'));

    expect(watchedValues[watchedValues.length - 1]).toEqual({});

    // Let's check all values of renders with implicitly the number of render (for each value)
    expect(watchedValues).toEqual([
      {
        test: [
          {
            value: 'test',
          },
          {
            value: 'test1',
          },
        ],
      },
      {
        test: [
          {
            value: 'test',
          },
          {
            value: 'test1',
          },
        ],
      },
      {
        test: [
          {
            value: 'test',
          },
          {
            value: 'test1',
          },
        ],
      },
      {},
    ]);
  });

  it('keep field values when field array gets unmounted and mounted', async () => {
    type FormValues = {
      test: { firstName: string }[];
    };

    const Test = ({
      register,
      control,
    }: {
      register: UseFormRegister<FormValues>;
      control: Control<FormValues>;
    }) => {
      const { fields, append } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <div>
          {fields.map((field, i) => {
            return (
              <input
                key={field.key}
                {...register(`test.${i}.firstName` as const)}
              />
            );
          })}
          <button
            onClick={() =>
              append({
                firstName: 'test',
              })
            }
          >
            append
          </button>
        </div>
      );
    };

    const App = () => {
      const { control, register } = useForm<FormValues>();
      const [show, setShow] = React.useState(true);

      return (
        <>
          {show && <Test control={control} register={register} />}
          <button onClick={() => setShow(!show)}>show</button>
        </>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    fireEvent.click(screen.getByRole('button', { name: 'show' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'show' }));

    expect(screen.getAllByRole('textbox').length).toEqual(2);
  });

  type Methods = {
    append: (value: { value: string }) => void;
    prepend: (value: { value: string }) => void;
    insert: (index: number, value: { value: string }) => void;
  };

  it.each([
    {
      action: 'append',
      expectedValues: ['firstItem', 'newItem'],
      mutate: (methods: Methods) => methods.append({ value: 'newItem' }),
    },
    {
      action: 'prepend',
      expectedValues: ['newItem', 'firstItem'],
      mutate: (methods: Methods) => methods.prepend({ value: 'newItem' }),
    },
    {
      action: 'insert',
      expectedValues: ['newItem', 'firstItem'],
      mutate: (methods: Methods) => methods.insert(0, { value: 'newItem' }),
    },
  ])(
    'should update watched field array when $action and unmount happen in one event',
    ({ action, expectedValues, mutate }) => {
      type FormValues = {
        list: {
          value: string;
        }[];
      };

      const Display = ({ control }: { control: Control<FormValues> }) => {
        const list = useWatch({ control, name: 'list' }) || [];

        return (
          <div data-testid="list-display">
            {list.map((item, index) => (
              <p key={index}>{item.value}</p>
            ))}
          </div>
        );
      };

      const Dialog = ({
        control,
        onClose,
      }: {
        control: Control<FormValues>;
        onClose: () => void;
      }) => {
        const { append, prepend, insert } = useFieldArray({
          control,
          name: 'list',
        });

        return (
          <button
            type="button"
            onClick={() => {
              mutate({ append, prepend, insert });
              onClose();
            }}
          >
            {action}
          </button>
        );
      };

      const App = () => {
        const { control } = useForm<FormValues>({
          defaultValues: {
            list: [{ value: 'firstItem' }],
          },
        });
        const [open, setOpen] = React.useState(true);

        return (
          <>
            <Display control={control} />
            {open ? (
              <Dialog control={control} onClose={() => setOpen(false)} />
            ) : (
              <button type="button" onClick={() => setOpen(true)}>
                open
              </button>
            )}
          </>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: action }));

      const renderedValues = screen
        .getByTestId('list-display')
        .querySelectorAll('p');

      expect(
        Array.from(renderedValues, (element) => element.textContent),
      ).toEqual(expectedValues);
    },
  );

  it('append deep nested field array correctly with strict mode', async () => {
    function App() {
      const { control, register, handleSubmit } = useForm<{
        test: {
          yourDetail: {
            firstName: string;
            lastName: string;
          };
        }[];
      }>();
      const { fields, append } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          {fields.map((field, index) => {
            return (
              <div key={field.key}>
                <input {...register(`test.${index}.yourDetail.firstName`)} />
                <input {...register(`test.${index}.yourDetail.lastName`)} />
              </div>
            );
          })}
          <button
            type="button"
            onClick={() =>
              append({
                yourDetail: {
                  firstName: 'bill',
                  lastName: 'luo',
                },
              })
            }
          >
            Append
          </button>
          <input type="submit" />
        </form>
      );
    }

    render(<App />, { reactStrictMode: true });

    fireEvent.click(screen.getByRole('button', { name: 'Append' }));

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('bill');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('luo');
  });

  it('not populate defaultValue when field array is already mounted', async () => {
    type FormValues = {
      root: {
        test: string;
        children: { name: string }[];
      }[];
    };

    const Child = ({
      control,
      index,
      register,
    }: {
      control: Control<FormValues>;
      index: number;
      register: UseFormRegister<FormValues>;
    }) => {
      const { fields, append } = useFieldArray({
        name: `root.${index}.children`,
        control,
      });

      return (
        <div>
          {fields.map((field, k) => {
            return (
              <div key={field.key}>
                <input {...register(`root.${index}.children.${k}.name`)} />
              </div>
            );
          })}

          <button
            onClick={() => {
              append({
                name: 'test',
              });
            }}
          >
            append
          </button>
        </div>
      );
    };

    const App = () => {
      const { register, control } = useForm<FormValues>({
        defaultValues: {
          root: [
            {
              test: 'default',
              children: [
                {
                  name: 'child of index 0',
                },
              ],
            },
            {
              test: 'default1',
              children: [],
            },
          ],
        },
      });
      const { fields, swap } = useFieldArray({
        control,
        name: 'root',
      });

      return (
        <div>
          {fields.map((field, index) => {
            return (
              <div key={field.key}>
                <input {...register(`root.${index}.test` as const)} />
                <Child control={control} register={register} index={index} />
              </div>
            );
          })}
          <button
            type={'button'}
            onClick={() => {
              swap(0, 1);
            }}
          >
            swap
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'swap' }));

    fireEvent.click(screen.getAllByRole('button', { name: 'append' })[0]);

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('default1');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('test');
    expect(
      (screen.getAllByRole('textbox')[2] as HTMLInputElement).value,
    ).toEqual('default');
    expect(
      (screen.getAllByRole('textbox')[3] as HTMLInputElement).value,
    ).toEqual('child of index 0');
  });

  it('update field array correctly when unmounted field', () => {
    type FormValues = {
      nest: {
        value: string;
        nested: {
          value: string;
        }[];
      }[];
    };

    function Nested({
      control,
      register,
      index,
    }: {
      control: Control<FormValues>;
      register: UseFormRegister<FormValues>;
      index: number;
    }) {
      const { fields } = useFieldArray({
        control,
        name: `nest.${index}.nested`,
      });

      return (
        <>
          {fields.map((field, i) => (
            <input
              key={field.key}
              {...register(`nest.${index}.nested.${i}.value`)}
            />
          ))}
        </>
      );
    }

    function App() {
      const { control, register, setValue, getValues } = useForm<FormValues>({
        defaultValues: {
          nest: [
            { value: '0', nested: [{ value: '0sub1' }, { value: '0sub2' }] },
            { value: '1', nested: [{ value: '1sub1' }, { value: '1sub2' }] },
            { value: '2', nested: [{ value: '2sub1' }, { value: '2sub2' }] },
          ],
        },
      });
      const { fields, remove } = useFieldArray({
        control,
        name: 'nest',
      });

      function handleAddInner() {
        setValue(`nest.1.nested`, [
          ...getValues(`nest.1.nested`),
          { value: `1sub-new` },
        ]);
      }

      return (
        <>
          {fields.map((field, index) => (
            <div key={field.key}>
              <input {...register(`nest.${index}.value`)} />
              <button type={'button'} onClick={() => remove(index)}>
                remove{index}
              </button>
              <Nested index={index} {...{ control, register }} />
            </div>
          ))}

          <button onClick={handleAddInner}>set</button>
        </>
      );
    }

    render(<App />);

    expect(screen.getAllByRole('textbox').length).toEqual(9);

    fireEvent.click(screen.getByRole('button', { name: 'remove1' }));

    expect(screen.getAllByRole('textbox').length).toEqual(6);

    fireEvent.click(screen.getByRole('button', { name: 'set' }));

    expect(screen.getAllByRole('textbox').length).toEqual(7);
    expect(
      (screen.getAllByRole('textbox')[6] as HTMLInputElement).value,
    ).toEqual('1sub-new');
  });

  it('update field array correctly with async invocation', async () => {
    type FormValues = {
      items: { id: string; name: string }[];
    };

    let controlObj: any = {};

    const App = () => {
      const { register, control } = useForm<FormValues>({
        mode: 'onChange',
        defaultValues: {
          items: [{ name: 'one' }, { name: 'two' }],
        },
      });

      controlObj = control;

      const { fields, remove, insert } = useFieldArray({
        control,
        name: 'items',
      });

      return (
        <form>
          {fields.map((field, index) => {
            return (
              <div key={field.key}>
                <button
                  type="button"
                  onClick={() => {
                    setTimeout(() => {
                      remove(index);
                    });
                  }}
                >
                  remove
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimeout(() => {
                      insert(index + 1, {
                        name: 'test',
                        id: '',
                      });
                    });
                  }}
                >
                  copy
                </button>
                <input
                  {...register(`items.${index}.name` as const, {
                    required: true,
                  })}
                />
              </div>
            );
          })}
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getAllByRole('button', { name: 'copy' })[0]);

    fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[0]);

    expect(controlObj._fields.items.length).toEqual(2);
  });

  it('avoid omit keyName when defaultValues contains keyName attribute', () => {
    let getValuesMethod: Function = noop;

    const App = () => {
      const { control, getValues } = useForm({
        defaultValues: {
          test: [{ id: '1234', test: 'data' }],
        },
      });

      getValuesMethod = getValues;

      useFieldArray({
        control,
        name: 'test',
      });

      return null;
    };

    render(<App />);

    expect(getValuesMethod()).toEqual({
      test: [{ id: '1234', test: 'data' }],
    });
  });

  describe('with rules', () => {
    it('preserve separately registered rules when switching to another array without rules', async () => {
      type FormValues = {
        first: { value: string }[];
        second: { value: string }[];
      };
      const { result, rerender } = renderHook(
        ({ name }: { name: 'first' | 'second' }) => {
          const methods = useForm<FormValues>({
            defaultValues: {
              first: [{ value: 'first' }],
              second: [{ value: 'second' }],
            },
          });
          methods.register('second', { minLength: 2 });
          useFieldArray({
            control: methods.control,
            name,
            rules: name === 'first' ? { minLength: 2 } : undefined,
          });
          return methods;
        },
        { initialProps: { name: 'first' } },
      );

      rerender({ name: 'second' });
      await act(async () => {
        expect(await result.current.trigger('second')).toBe(false);
      });
      expect(result.current.getFieldState('second').error?.root?.type).toBe(
        'minLength',
      );
    });

    it.each(['omitted', 'undefined'] as const)(
      'stop applying rules when the rules prop is %s',
      async (removedRules) => {
        type FormValues = { items: { value: string }[] };
        const rules = { minLength: { value: 2, message: 'add two items' } };
        const { result, rerender } = renderHook(
          ({ enabled }) => {
            const methods = useForm<FormValues>({
              defaultValues: { items: [{ value: 'kept' }] },
            });
            methods.register('items.0.value', { required: true });
            const fieldArray = useFieldArray({
              control: methods.control,
              name: 'items',
              ...(enabled
                ? { rules }
                : removedRules === 'undefined'
                  ? { rules: undefined }
                  : {}),
            });

            return { ...methods, fieldArray };
          },
          { initialProps: { enabled: true } },
        );
        const initialFields = result.current.fieldArray.fields;

        await act(async () => {
          expect(await result.current.trigger('items')).toBe(false);
        });
        expect(result.current.getFieldState('items').error?.root?.message).toBe(
          'add two items',
        );

        rerender({ enabled: false });
        await act(async () => {
          expect(await result.current.trigger('items')).toBe(true);
        });
        expect(result.current.getFieldState('items').error).toBeUndefined();
        expect(result.current.fieldArray.fields).toEqual(initialFields);

        const onValid = jest.fn();
        await act(async () => {
          await result.current.handleSubmit(onValid)();
        });
        expect(onValid).toHaveBeenCalledWith(
          { items: [{ value: 'kept' }] },
          undefined,
        );

        act(() => result.current.setValue('items.0.value', ''));
        await act(async () => {
          expect(await result.current.trigger('items')).toBe(false);
        });
        expect(result.current.getFieldState('items.0.value').error?.type).toBe(
          'required',
        );

        act(() => result.current.setValue('items.0.value', 'kept'));
        rerender({ enabled: true });
        await act(async () => {
          expect(await result.current.trigger('items')).toBe(false);
        });
      },
    );

    it('validate the minLength of the entire field array after submit and correct accordingly', async () => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
        } = useForm({
          defaultValues: {
            test: [{ test: '' }],
          },
        });

        const { append } = useFieldArray({
          control,
          name: 'test',
          rules: {
            minLength: {
              value: 2,
              message: 'Min length should be 2',
            },
          },
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            <p>{errors.test?.root?.message}</p>
            <button>submit</button>
            <button
              type={'button'}
              onClick={() => {
                append({
                  test: '',
                });
              }}
            >
              append
            </button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      screen.getByText('Min length should be 2');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      expect(screen.queryByAltText('Min length should be 2')).toBeNull();
    });

    it('validate with custom validation after submit and correct accordingly', async () => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
        } = useForm({
          defaultValues: {
            test: [{ test: '' }],
          },
        });

        const { append } = useFieldArray({
          control,
          name: 'test',
          rules: {
            validate: (values) => {
              if (Array.isArray(values) && values.length < 2) {
                return 'Min length should be 2';
              }

              return true;
            },
          },
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            <p>{errors.test?.root?.message}</p>
            <button>submit</button>
            <button
              type={'button'}
              onClick={() => {
                append({
                  test: '',
                });
              }}
            >
              append
            </button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      screen.getByText('Min length should be 2');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      expect(screen.queryByAltText('Min length should be 2')).toBeNull();
    });

    it('respect rules passed from parent component', async () => {
      const onValid = jest.fn();
      const onInvalid = jest.fn();

      type FormValues = {
        items: { value: string }[];
      };

      const FieldArray = ({
        control,
        register,
        rules,
      }: {
        control: Control<FormValues>;
        register: UseFormReturn<FormValues>['register'];
        rules: NonNullable<UseFieldArrayProps<FormValues, 'items'>['rules']>;
      }) => {
        const { fields, append, remove } = useFieldArray<FormValues, 'items'>({
          name: 'items',
          control,
          rules,
        });

        return (
          <>
            {fields.map((field, index) => (
              <fieldset key={field.key}>
                <input {...register(`items.${index}.value` as const)} />
                <button type="button" onClick={() => remove(index)}>
                  remove
                </button>
              </fieldset>
            ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
          </>
        );
      };

      const App = () => {
        const { control, handleSubmit, register } = useForm<FormValues>({
          defaultValues: {
            items: [],
          },
        });

        const rules = React.useMemo(
          () => ({
            minLength: {
              value: 4,
              message: 'Min length 4',
            },
          }),
          [],
        );

        return (
          <form onSubmit={handleSubmit(onValid, onInvalid)}>
            <FieldArray control={control} register={register} rules={rules} />
            <button type="submit">submit</button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        const appendButton = screen.getByRole('button', { name: 'append' });
        fireEvent.click(appendButton);
        fireEvent.click(appendButton);
        fireEvent.click(appendButton);
        fireEvent.click(appendButton);
      });

      await act(async () => {
        fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[0]);
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      await waitFor(() => expect(onInvalid).toHaveBeenCalledTimes(1));
      expect(onValid).not.toHaveBeenCalled();
    });

    describe('when the form is reset', () => {
      type FormValues = { items: { value: string }[] };

      const required = { required: 'add an item' };
      const minLength = { minLength: { value: 2, message: 'add two items' } };

      const App = ({
        rules,
        defaultItems,
        resetItems,
        resetOptions,
        onValid,
      }: {
        rules: NonNullable<UseFieldArrayProps<FormValues, 'items'>['rules']>;
        defaultItems: FormValues['items'];
        resetItems?: FormValues['items'];
        resetOptions?: KeepStateOptions;
        onValid: (data: FormValues) => void;
      }) => {
        const { control, register, handleSubmit, reset, formState } =
          useForm<FormValues>({
            defaultValues: { items: defaultItems },
          });
        const { fields } = useFieldArray({ control, name: 'items', rules });

        return (
          <form onSubmit={handleSubmit(onValid)}>
            {fields.map((field, index) => (
              <input key={field.key} {...register(`items.${index}.value`)} />
            ))}
            <p>{formState.errors.items?.root?.message}</p>
            <p>{formState.isValid ? 'valid' : 'invalid'}</p>
            <p>{`submitted ${formState.submitCount}`}</p>
            <button
              type="button"
              onClick={() =>
                reset(
                  resetItems ? { items: resetItems } : undefined,
                  resetOptions,
                )
              }
            >
              reset
            </button>
            <button>submit</button>
          </form>
        );
      };

      const clickAndSubmit = async (name: string) => {
        fireEvent.click(screen.getByRole('button', { name }));
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        await screen.findByText('submitted 1');
      };

      it('keep the array rules after reset without values', async () => {
        const onValid = jest.fn();
        render(<App rules={required} defaultItems={[]} onValid={onValid} />);

        await clickAndSubmit('reset');

        expect(onValid).not.toHaveBeenCalled();
        expect(screen.getByText('add an item')).toBeVisible();
      });

      it('keep the array rules after reset with the same number of rows', async () => {
        const onValid = jest.fn();
        render(
          <App
            rules={minLength}
            defaultItems={[{ value: 'a' }]}
            resetItems={[{ value: 'b' }]}
            onValid={onValid}
          />,
        );

        await clickAndSubmit('reset');

        expect(onValid).not.toHaveBeenCalled();
        expect(screen.getByText('add two items')).toBeVisible();
      });

      it('keep isValid false after reset when the array breaks its rules', async () => {
        render(<App rules={required} defaultItems={[]} onValid={noop} />);

        expect(await screen.findByText('invalid')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'reset' }));

        await act(async () => {});

        expect(screen.getByText('invalid')).toBeVisible();
      });

      it('keep the array rules after reset in strict mode', async () => {
        const onValid = jest.fn();
        render(
          <React.StrictMode>
            <App rules={required} defaultItems={[]} onValid={onValid} />
          </React.StrictMode>,
        );

        await clickAndSubmit('reset');

        expect(onValid).not.toHaveBeenCalled();
        expect(screen.getByText('add an item')).toBeVisible();
      });

      it('keep the array rules after reset with keepValues', async () => {
        const onValid = jest.fn();
        render(
          <App
            rules={required}
            defaultItems={[]}
            resetOptions={{ keepValues: true }}
            onValid={onValid}
          />,
        );

        await clickAndSubmit('reset');

        expect(onValid).not.toHaveBeenCalled();
        expect(screen.getByText('add an item')).toBeVisible();
      });

      it('keep the array rules when the values prop updates', async () => {
        const onValid = jest.fn();
        const Values = () => {
          const [values, setValues] = useState<FormValues>({
            items: [{ value: 'a' }],
          });
          const { control, register, handleSubmit, formState } =
            useForm<FormValues>({ values });
          const { fields } = useFieldArray({
            control,
            name: 'items',
            rules: minLength,
          });

          return (
            <form onSubmit={handleSubmit(onValid)}>
              {fields.map((field, index) => (
                <input key={field.key} {...register(`items.${index}.value`)} />
              ))}
              <p>{formState.errors.items?.root?.message}</p>
              <p>{`submitted ${formState.submitCount}`}</p>
              <button
                type="button"
                onClick={() => setValues({ items: [{ value: 'b' }] })}
              >
                update values
              </button>
              <button>submit</button>
            </form>
          );
        };
        render(<Values />);

        await clickAndSubmit('update values');

        expect(onValid).not.toHaveBeenCalled();
        expect(screen.getByText('add two items')).toBeVisible();
      });

      it('submit after reset when the rows meet the array rules', async () => {
        const onValid = jest.fn();
        render(
          <App
            rules={minLength}
            defaultItems={[{ value: 'a' }, { value: 'b' }]}
            onValid={onValid}
          />,
        );

        await clickAndSubmit('reset');

        expect(onValid).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('add two items')).not.toBeInTheDocument();
      });
    });

    describe('when the field array remounts', () => {
      type FormValues = { items: { value: string }[] };

      const required = { required: 'add an item' };

      const Items = ({
        control,
        register,
      }: {
        control: Control<FormValues>;
        register: UseFormRegister<FormValues>;
      }) => {
        const { fields } = useFieldArray({
          control,
          name: 'items',
          rules: required,
        });

        return (
          <>
            {fields.map((field, index) => (
              <input key={field.key} {...register(`items.${index}.value`)} />
            ))}
          </>
        );
      };

      const App = ({ onValid }: { onValid: (data: FormValues) => void }) => {
        const [key, setKey] = useState(0);
        const { control, register, handleSubmit, formState } =
          useForm<FormValues>({
            defaultValues: { items: [] },
          });

        return (
          <form onSubmit={handleSubmit(onValid)}>
            <Items key={key} control={control} register={register} />
            <p>{formState.errors.items?.root?.message}</p>
            <p>{`submitted ${formState.submitCount}`}</p>
            <button type="button" onClick={() => setKey((key) => key + 1)}>
              remount
            </button>
            <button>submit</button>
          </form>
        );
      };

      const submit = async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        await screen.findByText('submitted 1');
      };

      it('keep the array rules in strict mode', async () => {
        const onValid = jest.fn();
        render(
          <React.StrictMode>
            <App onValid={onValid} />
          </React.StrictMode>,
        );

        await submit();

        expect(onValid).not.toHaveBeenCalled();
        expect(screen.getByText('add an item')).toBeVisible();
      });

      it('keep the array rules after the component holding it remounts', async () => {
        const onValid = jest.fn();
        render(<App onValid={onValid} />);

        fireEvent.click(screen.getByRole('button', { name: 'remount' }));
        await submit();

        expect(onValid).not.toHaveBeenCalled();
        expect(screen.getByText('add an item')).toBeVisible();
      });
    });

    it('validate the maxLength of the entire field array after submit and correct accordingly', async () => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
        } = useForm({
          defaultValues: {
            test: [{ test: '' }, { test: '' }, { test: '' }, { test: '' }],
          },
        });

        const { remove } = useFieldArray({
          control,
          name: 'test',
          rules: {
            maxLength: {
              value: 2,
              message: 'Max length should be 2',
            },
          },
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            <p>{errors.test?.root?.message}</p>
            <button>submit</button>
            <button
              type={'button'}
              onClick={() => {
                remove();
              }}
            >
              remove
            </button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      screen.getByText('Max length should be 2');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'remove' }));
      });

      expect(screen.queryByAltText('Max length should be 2')).toBeNull();
    });

    it('respect the validation mode and trigger validation after each field array action', async () => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
        } = useForm({
          defaultValues: {
            test: [{ test: '' }, { test: '' }, { test: '' }, { test: '' }],
          },
          mode: 'onChange',
        });

        const { remove, append } = useFieldArray({
          control,
          name: 'test',
          rules: {
            maxLength: {
              value: 2,
              message: 'Max length should be 2',
            },
          },
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            <p>{errors.test?.root?.message}</p>
            <button>submit</button>
            <button
              type={'button'}
              onClick={() => {
                remove();
              }}
            >
              remove
            </button>

            <button
              type={'button'}
              onClick={() => {
                append({
                  test: '',
                });
              }}
            >
              append
            </button>
          </form>
        );
      };

      render(<App />);

      expect(screen.queryByAltText('Max length should be 2')).toBeNull();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      screen.getByText('Max length should be 2');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'remove' }));
      });

      expect(screen.queryByAltText('Max length should be 2')).toBeNull();
    });

    it('no longer validate when unmounted', async () => {
      const ArrayField = () => {
        const { fields } = useFieldArray({
          name: 'array',
          rules: {
            required: {
              value: true,
              message: 'This is required',
            },
            minLength: {
              value: 2,
              message: 'Min length should be 2',
            },
          },
        });

        return (
          <div>
            <div>
              {fields.map((item, index) => (
                <Controller
                  key={item.key}
                  name={`array.${index}.value` as const}
                  render={({ field }) => <input {...field} />}
                />
              ))}
            </div>
          </div>
        );
      };

      const App = () => {
        const [displayArray, setDisplayArray] = useState(true);

        const formValues = useForm({
          defaultValues: { array: [{ value: '' }] },
        });

        return (
          <FormProvider {...formValues}>
            <form onSubmit={formValues.handleSubmit(noop)}>
              <button
                type="button"
                onClick={() => setDisplayArray((current) => !current)}
              >
                Toggle
              </button>

              {displayArray && <ArrayField />}

              <p>{formValues.formState.errors.array?.root?.message}</p>

              <button type="submit">Submit</button>
            </form>
          </FormProvider>
        );
      };

      render(<App />);

      expect(
        screen.queryByText('Min length should be 2'),
      ).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /submit/i }));
      });

      expect(screen.queryByText('Min length should be 2')).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /toggle/i }));
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /submit/i }));
      });

      expect(
        screen.queryByText('Min length should be 2'),
      ).not.toBeInTheDocument();
    });

    it('not conflict with field level error', async () => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
          register,
        } = useForm({
          defaultValues: {
            test: [{ test: '' }, { test: '' }, { test: '' }, { test: '' }],
          },
          mode: 'onChange',
        });

        const { remove, append, fields } = useFieldArray({
          control,
          name: 'test',
          rules: {
            maxLength: {
              value: 2,
              message: 'Max length should be 2',
            },
          },
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            {fields.map((field, index) => {
              return (
                <div key={field.key}>
                  <input
                    {...register(`test.${index}.test`, {
                      required: 'This is required',
                    })}
                  />
                  <p>{errors.test?.[index]?.test?.message}</p>
                </div>
              );
            })}
            <p>{errors.test?.root?.message}</p>
            <button>submit</button>
            <button
              type={'button'}
              onClick={() => {
                remove();
              }}
            >
              remove
            </button>

            <button
              type={'button'}
              onClick={() => {
                append({
                  test: '',
                });
              }}
            >
              append
            </button>
          </form>
        );
      };

      render(<App />);

      expect(screen.queryByAltText('Max length should be 2')).toBeNull();
      expect(screen.queryByAltText('This is required')).toBeNull();

      await act(async () => {
        fireEvent.change(screen.getAllByRole('textbox')[0], {
          target: {
            value: '1',
          },
        });
      });

      await act(async () => {
        fireEvent.change(screen.getAllByRole('textbox')[0], {
          target: {
            value: '',
          },
        });
      });

      screen.getByText('This is required');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      expect(screen.queryByAltText('Max length should be 2')).toBeNull();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'remove' }));
      });

      expect(screen.queryByAltText('Max length should be 2')).toBeNull();
    });

    it('not throw error when required is not defined but minLength', async () => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
          register,
        } = useForm<{ test: { test: string }[] }>({
          defaultValues: {
            test: [],
          },
        });

        const { fields } = useFieldArray({
          control,
          name: 'test',
          rules: {
            maxLength: {
              value: 2,
              message: 'Max length should be 2',
            },
          },
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            {fields.map((field, index) => {
              return (
                <div key={field.key}>
                  <input
                    {...register(`test.${index}.test`, {
                      required: 'This is required',
                    })}
                  />
                  <p>{errors.test?.[index]?.test?.message}</p>
                </div>
              );
            })}
            <p>{errors.test?.root?.message}</p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button'));
      });

      expect(screen.queryByAltText('Max length should be 2')).toBeNull();
    });

    it('throw error when required is defined', async () => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
          register,
        } = useForm<{ test: { test: string }[] }>({
          defaultValues: {
            test: [],
          },
        });

        const { fields } = useFieldArray({
          control,
          name: 'test',
          rules: {
            required: 'Please enter some data',
          },
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            {fields.map((field, index) => {
              return (
                <div key={field.key}>
                  <input
                    {...register(`test.${index}.test`, {
                      required: 'This is required',
                    })}
                  />
                  <p>{errors.test?.[index]?.test?.message}</p>
                </div>
              );
            })}
            <p>{errors.test?.root?.message}</p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button'));
      });

      expect(screen.queryByAltText('Please enter some data')).toBeNull();
    });

    it('keep the root error after append/prepend/insert/remove when triggered before submit', async () => {
      const App = () => {
        const {
          control,
          trigger,
          formState: { errors },
        } = useForm({
          defaultValues: {
            test: [{ test: '' }],
          },
        });

        const { append } = useFieldArray({
          control,
          name: 'test',
          rules: {
            validate: (values) =>
              (Array.isArray(values) && values.length >= 3) ||
              'Min length should be 3',
          },
        });

        return (
          <div>
            <p>{errors.test?.root?.message}</p>
            <button type={'button'} onClick={() => trigger('test')}>
              trigger
            </button>
            <button type={'button'} onClick={() => append({ test: '' })}>
              append
            </button>
          </div>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
      });

      screen.getByText('Min length should be 3');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      screen.getByText('Min length should be 3');
    });

    it('keep the root error after swap/move when triggered before submit', async () => {
      const App = () => {
        const {
          control,
          trigger,
          formState: { errors },
        } = useForm({
          defaultValues: {
            test: [{ test: 'a' }, { test: 'b' }, { test: 'c' }],
          },
        });

        const { swap, move } = useFieldArray({
          control,
          name: 'test',
          rules: {
            validate: (values) =>
              (Array.isArray(values) && values.length >= 5) ||
              'Min length should be 5',
          },
        });

        return (
          <div>
            <p>{errors.test?.root?.message}</p>
            <button type={'button'} onClick={() => trigger('test')}>
              trigger
            </button>
            <button type={'button'} onClick={() => swap(0, 1)}>
              swap
            </button>
            <button type={'button'} onClick={() => move(0, 2)}>
              move
            </button>
          </div>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
      });

      screen.getByText('Min length should be 5');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'swap' }));
      });

      screen.getByText('Min length should be 5');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'move' }));
      });

      screen.getByText('Min length should be 5');
    });

    it('clear the root error after append satisfies the array rule', async () => {
      const App = () => {
        const {
          control,
          trigger,
          formState: { errors, isValid },
        } = useForm({
          mode: 'onChange',
          defaultValues: {
            test: [{ test: 'a' }],
          },
        });

        const { append } = useFieldArray({
          control,
          name: 'test',
          rules: {
            validate: (values) =>
              (Array.isArray(values) && values.length >= 2) ||
              'Min length should be 2',
          },
        });

        return (
          <div>
            <p>{errors.test?.root?.message}</p>
            <p>{isValid ? 'valid' : 'invalid'}</p>
            <button type={'button'} onClick={() => trigger('test')}>
              trigger
            </button>
            <button type={'button'} onClick={() => append({ test: 'b' })}>
              append
            </button>
          </div>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
      });

      screen.getByText('Min length should be 2');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      await waitFor(() =>
        expect(screen.queryByText('Min length should be 2')).toBeNull(),
      );
      screen.getByText('valid');
    });

    it('clear the required root error after append to an empty array', async () => {
      const App = () => {
        const {
          control,
          trigger,
          formState: { errors },
        } = useForm({
          mode: 'onChange',
          defaultValues: {
            test: [] as { test: string }[],
          },
        });

        const { append } = useFieldArray({
          control,
          name: 'test',
          rules: {
            required: 'At least one item is required',
          },
        });

        return (
          <div>
            <p>{errors.test?.root?.message}</p>
            <button type={'button'} onClick={() => trigger('test')}>
              trigger
            </button>
            <button type={'button'} onClick={() => append({ test: 'a' })}>
              append
            </button>
          </div>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
      });

      screen.getByText('At least one item is required');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      await waitFor(() =>
        expect(screen.queryByText('At least one item is required')).toBeNull(),
      );
    });

    it('keep row errors when append clears the array root error', async () => {
      const App = () => {
        const {
          control,
          register,
          trigger,
          formState: { errors },
        } = useForm({
          mode: 'onChange',
          defaultValues: {
            test: [{ test: '' }],
          },
        });

        const { fields, append } = useFieldArray({
          control,
          name: 'test',
          rules: {
            validate: (values) =>
              (Array.isArray(values) && values.length >= 2) ||
              'Min length should be 2',
          },
        });

        return (
          <div>
            {fields.map((field, index) => (
              <div key={field.key}>
                <input
                  {...register(`test.${index}.test` as const, {
                    required: 'Row value is required',
                  })}
                />
                <p>{errors.test?.[index]?.test?.message}</p>
              </div>
            ))}
            <p>{errors.test?.root?.message}</p>
            <button type={'button'} onClick={() => trigger()}>
              trigger
            </button>
            <button type={'button'} onClick={() => append({ test: 'b' })}>
              append
            </button>
          </div>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'trigger' }));
      });

      screen.getByText('Min length should be 2');
      screen.getByText('Row value is required');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      await waitFor(() =>
        expect(screen.queryByText('Min length should be 2')).toBeNull(),
      );
      screen.getByText('Row value is required');
    });

    it.each([false, true])(
      'keep row checkboxes at their new indexes after swap and prepend (rules: %s)',
      async (withRules) => {
        const onSubmit = jest.fn();

        const App = () => {
          const { control, register, handleSubmit } = useForm<{
            items: { tags?: string[] }[];
          }>({
            defaultValues: { items: [{ tags: ['a'] }, { tags: ['b'] }] },
          });
          const { fields, prepend, swap } = useFieldArray({
            control,
            name: 'items',
            ...(withRules ? { rules: { minLength: 1 } } : {}),
          });

          return (
            <form onSubmit={handleSubmit(onSubmit)}>
              {fields.map((field, index) => (
                <div key={field.key}>
                  {['a', 'b', 'c'].map((value) => (
                    <input
                      key={value}
                      type="checkbox"
                      value={value}
                      aria-label={`row ${index} ${value}`}
                      {...register(`items.${index}.tags`, { required: true })}
                    />
                  ))}
                </div>
              ))}
              <button type="button" onClick={() => swap(0, 1)}>
                swap
              </button>
              <button type="button" onClick={() => prepend({})}>
                prepend
              </button>
              <button>submit</button>
            </form>
          );
        };

        render(<App />);

        fireEvent.click(screen.getByRole('button', { name: 'swap' }));
        fireEvent.click(screen.getByLabelText('row 0 c'));

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        expect(onSubmit.mock.calls[0][0]).toEqual({
          items: [{ tags: ['b', 'c'] }, { tags: ['a'] }],
        });

        fireEvent.click(screen.getByRole('button', { name: 'prepend' }));

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        expect(onSubmit).toHaveBeenCalledTimes(1);
      },
    );

    it('keep the array rules after replace', async () => {
      const rules = {
        validate: (items: { value: string }[]) =>
          items.every(({ value }) => value),
      };
      const onSubmit = jest.fn();

      const App = () => {
        const { control, register, handleSubmit } = useForm<{
          items: { value: string }[];
        }>({
          defaultValues: { items: [{ value: 'a' }] },
        });
        const { fields, replace } = useFieldArray({
          control,
          name: 'items',
          rules,
        });

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            {fields.map((field, index) => (
              <input key={field.key} {...register(`items.${index}.value`)} />
            ))}
            <button type="button" onClick={() => replace([{ value: '' }])}>
              replace
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'replace' }));

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it.each([false, true])(
      'keep no stale row checkboxes or radios after replace changes the length (rules: %s)',
      async (withRules) => {
        const onSubmit = jest.fn();

        const App = () => {
          const { control, register, handleSubmit } = useForm<{
            items: { tags: string[]; size: string }[];
          }>({
            defaultValues: {
              items: [
                { tags: ['a'], size: 's' },
                { tags: ['b'], size: 'm' },
                { tags: ['a', 'b'], size: 'l' },
              ],
            },
          });
          const { fields, replace } = useFieldArray({
            control,
            name: 'items',
            ...(withRules ? { rules: { minLength: 1 } } : {}),
          });

          return (
            <form onSubmit={handleSubmit(onSubmit)}>
              {fields.map((field, index) => (
                <div key={field.key}>
                  {['a', 'b'].map((value) => (
                    <input
                      key={value}
                      type="checkbox"
                      value={value}
                      aria-label={`row ${index} ${value}`}
                      {...register(`items.${index}.tags`)}
                    />
                  ))}
                  {['s', 'm', 'l'].map((value) => (
                    <input
                      key={value}
                      type="radio"
                      value={value}
                      aria-label={`row ${index} ${value}`}
                      {...register(`items.${index}.size`)}
                    />
                  ))}
                </div>
              ))}
              <button
                type="button"
                onClick={() => replace([{ tags: ['b'], size: 'l' }])}
              >
                shrink
              </button>
              <button
                type="button"
                onClick={() =>
                  replace([
                    { tags: [], size: 'm' },
                    { tags: ['a'], size: 's' },
                  ])
                }
              >
                grow
              </button>
              <button>submit</button>
            </form>
          );
        };

        render(<App />);

        fireEvent.click(screen.getByRole('button', { name: 'shrink' }));

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        expect(onSubmit.mock.calls[0][0]).toEqual({
          items: [{ tags: ['b'], size: 'l' }],
        });

        fireEvent.click(screen.getByRole('button', { name: 'grow' }));
        fireEvent.click(screen.getByLabelText('row 1 b'));

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        expect(onSubmit.mock.calls[1][0]).toEqual({
          items: [
            { tags: [], size: 'm' },
            { tags: ['a', 'b'], size: 's' },
          ],
        });
      },
    );

    it.each([false, true])(
      'keep row checkboxes and errors at their new indexes after move (rules: %s)',
      async (withRules) => {
        const onSubmit = jest.fn();

        const App = () => {
          const {
            control,
            register,
            handleSubmit,
            formState: { errors },
          } = useForm<{ items: { tags: string[] }[] }>({
            defaultValues: {
              items: [{ tags: ['a'] }, { tags: ['b'] }, { tags: [] }],
            },
          });
          const { fields, move } = useFieldArray({
            control,
            name: 'items',
            ...(withRules ? { rules: { minLength: 1 } } : {}),
          });

          return (
            <form onSubmit={handleSubmit(onSubmit)}>
              {fields.map((field, index) => (
                <div key={field.key}>
                  {['a', 'b', 'c'].map((value) => (
                    <input
                      key={value}
                      type="checkbox"
                      value={value}
                      aria-label={`row ${index} ${value}`}
                      {...register(`items.${index}.tags`, { required: true })}
                    />
                  ))}
                  {errors.items?.[index]?.tags && (
                    <p>row {index} is required</p>
                  )}
                </div>
              ))}
              <button type="button" onClick={() => move(2, 0)}>
                move
              </button>
              <button>submit</button>
            </form>
          );
        };

        render(<App />);

        fireEvent.click(screen.getByRole('button', { name: 'move' }));

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        screen.getByText('row 0 is required');
        expect(onSubmit).not.toHaveBeenCalled();

        fireEvent.click(screen.getByLabelText('row 0 c'));

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        expect(onSubmit.mock.calls[0][0]).toEqual({
          items: [{ tags: ['c'] }, { tags: ['a'] }, { tags: ['b'] }],
        });
      },
    );

    it.each(['append', 'setValue'])(
      'ignore an async validate result that settles after a later %s',
      async (action) => {
        const pending: (() => void)[] = [];
        const validate = (items: { value: string }[]) =>
          new Promise<string | true>((resolve) => {
            const result = items.length < 3 ? 'too few' : true;
            pending.push(() => resolve(result));
          });

        const Component = () => {
          const {
            control,
            setValue,
            formState: { errors },
          } = useForm<{ test: { value: string }[] }>({
            mode: 'onChange',
            defaultValues: { test: [{ value: '1' }] },
          });
          const { fields, append } = useFieldArray({
            control,
            name: 'test',
            rules: { validate },
          });

          return (
            <div>
              <p>{fields.length} rows</p>
              <p>{errors.test?.root?.message}</p>
              <button onClick={() => append({ value: '2' })}>append</button>
              <button
                onClick={() =>
                  setValue('test', [
                    { value: '1' },
                    { value: '2' },
                    { value: '3' },
                  ])
                }
              >
                setValue
              </button>
            </div>
          );
        };

        render(<Component />);

        fireEvent.click(screen.getByRole('button', { name: 'append' }));
        fireEvent.click(screen.getByRole('button', { name: action }));

        for (const settle of [...pending].reverse()) {
          await act(async () => settle());
        }

        expect(screen.getByText('3 rows')).toBeVisible();
        expect(screen.queryByText('too few')).not.toBeInTheDocument();
      },
    );
  });

  describe('with nested field array ', () => {
    type FormValues = {
      fieldArray: {
        value: string;
        nestedFieldArray: {
          value: string;
        }[];
      }[];
    };

    const ArrayField = ({
      arrayIndex,
      register,
      control,
    }: {
      arrayIndex: number;
      register: UseFormReturn<FormValues>['register'];
      arrayField: Partial<FieldValues>;
      control: Control<FormValues>;
    }) => {
      const { fields, append } = useFieldArray({
        name: `fieldArray.${arrayIndex}.nestedFieldArray` as const,
        control,
        rules: {
          required: 'This is required',
          minLength: {
            value: 3,
            message: 'Min length of 3',
          },
        },
      });

      return (
        <div>
          {fields.map((nestedField, index) => (
            <div key={nestedField.key}>
              <input
                {...register(
                  `fieldArray.${arrayIndex}.nestedFieldArray.${index}.value` as const,
                )}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              append({
                value:
                  `fieldArray.${arrayIndex}.nestedFieldArray.${fields.length}.value` as const,
              });
            }}
          >
            Add nested array
          </button>
        </div>
      );
    };

    it('report field array error at the nested useFieldArray level when form submitted', async () => {
      const Component = () => {
        const {
          register,
          control,
          handleSubmit,
          formState: { errors },
        } = useForm<FormValues>();
        const { fields, append } = useFieldArray({
          name: 'fieldArray',
          control,
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            {fields.map((field, index) => {
              return (
                <div key={field.key}>
                  <ArrayField
                    arrayIndex={index}
                    arrayField={field}
                    register={register}
                    control={control}
                  />
                  <p>
                    {errors?.fieldArray?.[0]?.nestedFieldArray?.root?.message}
                  </p>
                </div>
              );
            })}
            <button
              onClick={() =>
                append({
                  value: '',
                  nestedFieldArray: [],
                })
              }
              type={'button'}
            >
              append
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<Component />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      screen.getByText('This is required');
    });

    it('report field array error at the nested useFieldArray level during field level action', async () => {
      const Component = () => {
        const {
          register,
          control,
          handleSubmit,
          formState: { errors },
        } = useForm<FormValues>({
          mode: 'onChange',
        });
        const { fields, append } = useFieldArray({
          name: 'fieldArray',
          control,
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            {fields.map((field, index) => {
              return (
                <div key={field.key}>
                  <ArrayField
                    arrayIndex={index}
                    arrayField={field}
                    register={register}
                    control={control}
                  />
                  <p>
                    {errors?.fieldArray?.[0]?.nestedFieldArray?.root?.message}
                  </p>
                </div>
              );
            })}
            <button
              onClick={() =>
                append({
                  value: '',
                  nestedFieldArray: [],
                })
              }
              type={'button'}
            >
              append
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<Component />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Add nested array' }),
        );
      });

      screen.getByText('Min length of 3');
    });
  });

  it('update isValid correctly with rules props and inline validation', async () => {
    const App = () => {
      const {
        control,
        register,
        formState: { isValid },
      } = useForm({
        defaultValues: {
          test: [{ value: '1' }],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'test',
        rules: {
          required: true,
        },
      });

      return (
        <div>
          {fields.map((field, index) => (
            <input
              key={field.key}
              {...register(`test.${index}.value`, { required: true })}
            />
          ))}

          <button
            onClick={() =>
              append({
                value: '',
              })
            }
          >
            Append
          </button>

          <p>{isValid ? 'valid' : 'invalid'}</p>
        </div>
      );
    };

    render(<App />);

    await waitFor(() => {
      screen.getByText('valid');
    });

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      screen.getByText('invalid');
    });
  });

  describe('with formState observers', () => {
    it('trigger reRender when user subscribes to root formState', async () => {
      type FormValues = { test: { value: string }[] };

      const FieldArray = ({
        register,
        control,
      }: {
        register: UseFormRegister<FormValues>;
        control: Control<FormValues>;
      }) => {
        const { fields, append } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <>
            {fields.map((field, i) => (
              <input
                key={field.key}
                {...register(`test.${i}.value` as const)}
              />
            ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
          </>
        );
      };

      let renderCount = 0;
      const Component = () => {
        const { register, control, formState } = useForm<FormValues>();

        formState.isDirty;
        formState.dirtyFields;
        formState.errors;

        renderCount++;

        return (
          <form>
            <FieldArray register={register} control={control} />
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: /append/i }));
      await waitFor(() => expect(renderCount).toEqual(3));
    });

    it('trigger reRender on components that subscribe to useFieldArray fieldState', async () => {
      type FormValues = { test: { value: string }[] };
      let rootRenderCount = 0;
      let observerRenderCount = 0;

      const FieldArray = ({
        register,
        control,
      }: {
        register: UseFormRegister<FormValues>;
        control: Control<FormValues>;
      }) => {
        const { fields, append } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <>
            {fields.map((field, i) => (
              <input
                key={field.key}
                {...register(`test.${i}.value` as const)}
              />
            ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
          </>
        );
      };

      const Observer = ({ control }: { control: Control<FormValues> }) => {
        const { isDirty, dirtyFields, errors } = useFormState({
          name: 'test',
          control,
        });

        observerRenderCount++;

        return <p>{JSON.stringify({ isDirty, dirtyFields, errors })}</p>;
      };

      const Component = () => {
        const { register, control } = useForm<FormValues>();

        rootRenderCount++;

        return (
          <form>
            <FieldArray register={register} control={control} />
            <Observer control={control} />
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: /append/i }));

      await waitFor(() => {
        expect(rootRenderCount).toEqual(2);
        expect(observerRenderCount).toEqual(3);
      });
    });

    it('unmount field array and remove its reference with shouldUnregister: true', () => {
      type FormValues = {
        type: string;
        array: {
          data: string;
        }[];
      };

      let array: { data: string }[] = [];

      function FieldArray({ control }: { control: Control<FormValues> }) {
        useFieldArray({
          name: 'array' as const,
          control,
          shouldUnregister: true,
        });
        return null;
      }

      function App() {
        const methods = useForm({
          defaultValues: {
            type: 'NO_CART',
            array: [],
          },
          shouldUnregister: true,
        });
        const [toggle, setToggle] = useState(false);
        const { control, watch } = methods;
        array = watch('array');

        return (
          <>
            <button onClick={() => setToggle(!toggle)} />
            <form>{toggle && <FieldArray control={control} />}</form>
          </>
        );
      }

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(array).toEqual([]);

      fireEvent.click(screen.getByRole('button'));

      expect(array).toBeUndefined();
    });

    it('not trigger reRender on components that do not subscribe to useFieldArray fieldState', async () => {
      type FormValues = { test: { value: string }[]; other: string };
      let rootRenderCount = 0;
      let notObserverRenderCount = 0;

      const FieldArray = ({
        register,
        control,
      }: {
        register: UseFormRegister<FormValues>;
        control: Control<FormValues>;
      }) => {
        const { fields, append } = useFieldArray({
          control,
          name: 'test',
        });

        return (
          <>
            {fields.map((field, i) => (
              <input
                key={field.key}
                {...register(`test.${i}.value` as const)}
              />
            ))}
            <button type="button" onClick={() => append({ value: '' })}>
              append
            </button>
          </>
        );
      };

      const NotObserver = ({ control }: { control: Control<FormValues> }) => {
        const { isDirty, dirtyFields, errors } = useFormState({
          name: 'other',
          control,
        });

        notObserverRenderCount++;

        return <p>{JSON.stringify({ isDirty, dirtyFields, errors })}</p>;
      };

      const Component = () => {
        const { register, control } = useForm<FormValues>();

        rootRenderCount++;

        return (
          <form>
            <FieldArray register={register} control={control} />
            <NotObserver control={control} />
            <input {...register('other')} />
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: /append/i }));

      expect(rootRenderCount).toEqual(2);
      expect(notObserverRenderCount).toEqual(2);
    });
  });
});

describe('useFieldArray with checkbox', () => {
  it('keeps the value of a checkbox group with one option as an array in an appended row', () => {
    let getValues: () => unknown = noop;

    const App = () => {
      const { register, control, ...form } = useForm({
        defaultValues: { test: [{ tags: [] as string[] }] },
      });
      const { fields, append } = useFieldArray({ control, name: 'test' });
      getValues = form.getValues;

      return (
        <form>
          {fields.map((field, index) => (
            <input
              key={field.key}
              type="checkbox"
              value="a"
              {...register(`test.${index}.tags`)}
            />
          ))}
          <button type="button" onClick={() => append({ tags: [] })}>
            append
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    const checkboxes = screen.getAllByRole('checkbox');

    checkboxes.forEach((checkbox) => fireEvent.click(checkbox));

    expect(getValues()).toEqual({ test: [{ tags: ['a'] }, { tags: ['a'] }] });

    checkboxes.forEach((checkbox) => fireEvent.click(checkbox));

    expect(getValues()).toEqual({ test: [{ tags: [] }, { tags: [] }] });
  });

  it('keeps the array of an appended row when its only checkbox has defaultChecked', () => {
    let getValues: () => unknown = noop;

    const App = () => {
      const { register, control, ...form } = useForm({
        defaultValues: { test: [] as { tags: string[] }[] },
      });
      const { fields, append } = useFieldArray({ control, name: 'test' });
      getValues = form.getValues;

      return (
        <form>
          {fields.map((field, index) => (
            <input
              key={field.key}
              type="checkbox"
              value="a"
              defaultChecked
              {...register(`test.${index}.tags`)}
            />
          ))}
          <button type="button" onClick={() => append({ tags: ['a'] })}>
            append
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect(getValues()).toEqual({ test: [{ tags: ['a'] }] });

    fireEvent.click(screen.getByRole('checkbox'));

    expect(getValues()).toEqual({ test: [{ tags: [] }] });

    fireEvent.click(screen.getByRole('checkbox'));

    expect(getValues()).toEqual({ test: [{ tags: ['a'] }] });
  });

  it('correctly duplicate checkbox items with their values', async () => {
    const App = () => {
      const methods = useForm<{
        checkboxes: {
          label: string;
          value: boolean;
        }[];
      }>({
        defaultValues: {
          checkboxes: [
            { label: 'Option 1', value: true },
            { label: 'Option 2', value: true },
          ],
        },
      });

      const { register, control } = methods;
      const { fields, insert } = useFieldArray({
        control,
        name: 'checkboxes',
        rules: {
          minLength: {
            value: 1,
            message: 'At least one checkbox is required',
          },
        },
      });

      const handleDuplicate = (index: number) => {
        const currentItem = methods.getValues(`checkboxes.${index}`);
        insert(index + 1, {
          label: `${currentItem.label} (copy)`,
          value: currentItem.value,
        });
      };

      return (
        <FormProvider {...methods}>
          <form>
            {fields.map((field, index) => (
              <label key={field.key} data-testid={`checkbox-item-${index}`}>
                <span>{field.value.label}</span>
                <input
                  type="checkbox"
                  id={field.key}
                  {...register(`checkboxes.${index}.value`)}
                  data-testid={`checkbox-${index}`}
                />
                <button
                  type="button"
                  onClick={() => handleDuplicate(index)}
                  data-testid={`duplicate-button-${index}`}
                >
                  Duplicate
                </button>
              </label>
            ))}
          </form>
        </FormProvider>
      );
    };

    render(<App />);

    expect(screen.getByTestId('checkbox-0')).toBeChecked();
    expect(screen.getByTestId('checkbox-1')).toBeChecked();

    fireEvent.click(screen.getByTestId('duplicate-button-0'));

    await waitFor(() => {
      expect(screen.getByText('Option 1 (copy)')).toBeInTheDocument();
      expect(screen.getByTestId('checkbox-1')).toBeChecked();
    });

    fireEvent.click(screen.getByTestId('duplicate-button-2'));

    await waitFor(() => {
      expect(screen.getByText('Option 2 (copy)')).toBeInTheDocument();
      expect(screen.getByTestId('checkbox-2')).toBeChecked();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(4);
    checkboxes.forEach((checkbox) => {
      expect(checkbox).toBeChecked();
    });
  });

  it('maintain correct checkbox states after multiple duplications', async () => {
    const App = () => {
      const methods = useForm<{
        checkboxes: {
          label: string;
          value: boolean;
        }[];
      }>({
        defaultValues: {
          checkboxes: [
            { label: 'Option 1', value: true },
            { label: 'Option 2', value: false },
          ],
        },
      });

      const { register, control } = methods;
      const { fields, insert } = useFieldArray({
        control,
        name: 'checkboxes',
        rules: {
          minLength: {
            value: 1,
            message: 'At least one checkbox is required',
          },
        },
      });

      const handleDuplicate = (index: number) => {
        const currentItem = methods.getValues(`checkboxes.${index}`);
        insert(index + 1, {
          label: `${currentItem.label} (copy)`,
          value: currentItem.value,
        });
      };

      return (
        <FormProvider {...methods}>
          <form>
            {fields.map((field, index) => (
              <label key={field.key} data-testid={`checkbox-item-${index}`}>
                <span>{field.value.label}</span>
                <input
                  type="checkbox"
                  {...register(`checkboxes.${index}.value`)}
                  data-testid={`checkbox-${index}`}
                />
                <button
                  type="button"
                  onClick={() => handleDuplicate(index)}
                  data-testid={`duplicate-button-${index}`}
                >
                  Duplicate
                </button>
              </label>
            ))}
          </form>
        </FormProvider>
      );
    };

    render(<App />);

    expect(screen.getByTestId('checkbox-0')).toBeChecked();
    expect(screen.getByTestId('checkbox-1')).not.toBeChecked();

    fireEvent.click(screen.getByTestId('duplicate-button-0'));

    await waitFor(() => {
      expect(screen.getByText('Option 1 (copy)')).toBeInTheDocument();
      expect(screen.getByTestId('checkbox-1')).toBeChecked();
    });

    fireEvent.click(screen.getByTestId('checkbox-1'));

    fireEvent.click(screen.getByTestId('duplicate-button-1'));

    await waitFor(() => {
      const checkboxes = screen.getAllByRole('checkbox');
      expect(checkboxes).toHaveLength(4);
      expect(checkboxes[0]).toBeChecked(); // Option 1
      expect(checkboxes[1]).not.toBeChecked(); // Option 1 (copy)
      expect(checkboxes[2]).not.toBeChecked(); // Option 1 (copy) (copy)
      expect(checkboxes[3]).not.toBeChecked(); // Option 2
    });
  });

  it('skip validation for field array operations when mode is onBlur', async () => {
    const App = () => {
      const {
        control,
        handleSubmit,
        formState: { errors },
        register,
      } = useForm({
        mode: 'onBlur',
        defaultValues: {
          test: [{ name: '' }],
        },
      });

      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
        rules: {
          minLength: {
            value: 2,
            message: 'Min length should be 2',
          },
        },
      });

      return (
        <form onSubmit={handleSubmit(() => {})}>
          {errors.test?.root?.message && (
            <p data-testid="error">{errors.test.root.message}</p>
          )}

          {fields.map((field, index) => (
            <input
              key={field.key}
              {...register(`test.${index}.name` as const, {
                required: 'Name is required',
              })}
              data-testid={`input-${index}`}
            />
          ))}

          <button type="button" onClick={() => append({ name: '' })}>
            append
          </button>
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
          <button type="submit">submit</button>
        </form>
      );
    };

    render(<App />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'append' }));
    });

    expect(screen.queryByTestId('error')).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'remove' }));
    });

    expect(screen.queryByTestId('error')).not.toBeInTheDocument();
  });

  it.each([
    { reValidateMode: 'onChange', errorAfterAppend: undefined },
    { reValidateMode: 'onBlur', errorAfterAppend: 'Add an item' },
  ] as const)(
    'follow reValidateMode $reValidateMode for field array operations after submit when mode is onBlur',
    async ({ reValidateMode, errorAfterAppend }) => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
        } = useForm({
          mode: 'onBlur',
          reValidateMode,
          defaultValues: {
            test: [{ name: 'a' }],
          },
        });

        const { fields, append, remove } = useFieldArray({
          control,
          name: 'test',
          rules: { required: 'Add an item' },
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            {errors.test?.root?.message && (
              <p data-testid="error">{errors.test.root.message}</p>
            )}
            <p>rows: {fields.length}</p>

            <button type="button" onClick={() => append({ name: 'b' })}>
              append
            </button>
            <button type="button" onClick={() => remove(0)}>
              remove
            </button>
            <button type="submit">submit</button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'remove' }));
      });

      screen.getByText('rows: 0');
      expect(screen.queryByTestId('error')).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      expect(screen.getByTestId('error')).toHaveTextContent('Add an item');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      screen.getByText('rows: 1');
      expect(screen.queryByTestId('error')?.textContent).toBe(errorAfterAppend);
    },
  );

  it.each(['onChange', 'onTouched', 'all'] as const)(
    'validate field array operations before submit when mode is %s and reValidateMode is onSubmit',
    async (mode) => {
      const App = () => {
        const {
          control,
          handleSubmit,
          formState: { errors },
        } = useForm({
          mode,
          reValidateMode: 'onSubmit',
          defaultValues: {
            test: [{ name: 'a' }],
          },
        });

        const { fields, append, remove } = useFieldArray({
          control,
          name: 'test',
          rules: { required: 'Add an item' },
        });

        return (
          <form onSubmit={handleSubmit(() => {})}>
            {errors.test?.root?.message && (
              <p data-testid="error">{errors.test.root.message}</p>
            )}
            <p>rows: {fields.length}</p>

            <button type="button" onClick={() => append({ name: 'b' })}>
              append
            </button>
            <button type="button" onClick={() => remove(0)}>
              remove
            </button>
            <button type="submit">submit</button>
          </form>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'remove' }));
      });

      screen.getByText('rows: 0');
      expect(await screen.findByTestId('error')).toHaveTextContent(
        'Add an item',
      );

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      expect(screen.getByTestId('error')).toHaveTextContent('Add an item');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'append' }));
      });

      screen.getByText('rows: 1');
      expect(screen.getByTestId('error')).toHaveTextContent('Add an item');
    },
  );
});

it('not lose defaultValues when useFieldArray and watch are used together', async () => {
  type FormValues = {
    pets: { name: string }[];
  };

  const defaultValues: FormValues = {
    pets: [],
  };

  const defaultValuesSnapshots: unknown[] = [];

  const App = () => {
    const {
      control,
      watch,
      formState: { defaultValues: formDefaultValues },
    } = useForm<FormValues>({ defaultValues });

    const { fields } = useFieldArray({ control, name: 'pets' });

    watch();

    defaultValuesSnapshots.push(formDefaultValues);

    return (
      <ul>
        {fields.map((field, index) => (
          <li key={field.key}>{index}</li>
        ))}
      </ul>
    );
  };

  render(<App />);

  await waitFor(() => {
    expect(defaultValuesSnapshots.length).toBeGreaterThan(0);
  });

  for (const val of defaultValuesSnapshots) {
    expect(val).toEqual(defaultValues);
  }
});

it('not corrupt parent state when remove is called with values prop', async () => {
  type Item = { name: string; text: string };
  type FormValues = { myfield: Item[] };

  const onUpdateCalls: FormValues[] = [];

  const App = () => {
    const [model, setModel] = useState<FormValues>({ myfield: [] });

    const onUpdate = (updated: FormValues) => {
      onUpdateCalls.push(JSON.parse(JSON.stringify(updated)));
      setModel(updated);
    };

    const {
      control,
      watch,
      formState: { isValid, isDirty },
    } = useForm<FormValues>({
      mode: 'onChange',
      defaultValues: { myfield: model.myfield ? [...model.myfield] : [] },
      values: model,
    });

    const { fields, append, remove } = useFieldArray({
      control,
      name: 'myfield',
    });

    const watchedValues = watch();

    React.useEffect(() => {
      if (isValid && isDirty) {
        onUpdate(watchedValues);
      }
    }, [watchedValues, isValid, isDirty]);

    return (
      <div>
        {fields.map((item, index) => (
          <div key={item.key}>
            <Controller
              control={control}
              name={`myfield.${index}.name` as const}
              rules={{ required: true }}
              render={({ field }) => (
                <input data-testid={`name-${index}`} {...field} />
              )}
            />
            <Controller
              control={control}
              name={`myfield.${index}.text` as const}
              rules={{ required: true }}
              render={({ field }) => (
                <input data-testid={`text-${index}`} {...field} />
              )}
            />
            <button type="button" onClick={() => remove(index)}>
              remove-{index}
            </button>
          </div>
        ))}
        <button type="button" onClick={() => append({ name: '', text: '' })}>
          add
        </button>
      </div>
    );
  };

  render(<App />);

  fireEvent.click(screen.getByText('add'));

  await waitFor(() => screen.getByTestId('name-0'));

  fireEvent.change(screen.getByTestId('name-0'), {
    target: { value: 'Alice' },
  });
  fireEvent.change(screen.getByTestId('text-0'), {
    target: { value: 'hello' },
  });

  await waitFor(() =>
    expect(onUpdateCalls.some((c) => c.myfield[0]?.name === 'Alice')).toBe(
      true,
    ),
  );

  fireEvent.click(screen.getByText('add'));

  await waitFor(() => screen.getByTestId('name-1'));

  fireEvent.change(screen.getByTestId('name-1'), {
    target: { value: 'Bob' },
  });
  fireEvent.change(screen.getByTestId('text-1'), {
    target: { value: 'world' },
  });

  await waitFor(() =>
    expect(onUpdateCalls.some((c) => c.myfield[1]?.name === 'Bob')).toBe(true),
  );

  onUpdateCalls.length = 0;

  fireEvent.click(screen.getByText('remove-0'));

  await waitFor(() => {
    const lastUpdate = onUpdateCalls[onUpdateCalls.length - 1];
    if (lastUpdate) {
      expect(lastUpdate.myfield).toHaveLength(1);
      expect(lastUpdate.myfield[0].name).toBe('Bob');
      expect(lastUpdate.myfield[0].text).toBe('world');
    }
  });

  for (const call of onUpdateCalls) {
    expect(call.myfield).toHaveLength(1);
  }
});

it('not restore defaultValues when appending null after remove in same action', async () => {
  type FormValues = {
    items: { obj: { value: string } | null }[];
  };

  const watchedValues: FormValues['items'][] = [];

  const App = () => {
    const { control, register } = useForm<FormValues>({
      defaultValues: { items: [{ obj: { value: 'A' } }] },
    });
    const { fields, append, remove } = useFieldArray({
      control,
      name: 'items',
    });
    const watchedItems = useWatch({ control, name: 'items' });

    watchedValues.push(watchedItems);

    return (
      <>
        {fields.map((field, index) => (
          <div key={field.key}>
            <label>
              A
              <input
                type="radio"
                value="A"
                {...register(`items.${index}.obj.value` as const)}
              />
            </label>
            <label>
              C
              <input
                type="radio"
                value="C"
                {...register(`items.${index}.obj.value` as const)}
              />
            </label>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            remove(0);
            append({ obj: null });
          }}
        >
          remove and append
        </button>
      </>
    );
  };

  render(<App />);

  fireEvent.click(screen.getByRole('radio', { name: 'C' }));
  fireEvent.click(screen.getByRole('button', { name: 'remove and append' }));

  await waitFor(() => {
    expect(watchedValues[watchedValues.length - 1]).toEqual([{ obj: null }]);
  });
});

it('not initialize array in form values when disabled', () => {
  type FormValues = {
    name: string;
    union: { type: 'empty' } | { type: 'array'; values: string[] };
  };

  const { result } = renderHook(() => {
    const form = useForm<FormValues>({
      defaultValues: { name: '', union: { type: 'empty' } },
    });
    const fieldArray = useFieldArray({
      control: form.control,
      name: 'union.values' as any,
      disabled: true,
    });
    return { form, fieldArray };
  });

  expect(result.current.form.getValues()).toEqual({
    name: '',
    union: { type: 'empty' },
  });
  expect(result.current.fieldArray.fields).toEqual([]);
});

it('not modify form values when disabled methods are called', () => {
  type FormValues = { items: { value: string }[] };

  const { result } = renderHook(() => {
    const form = useForm<FormValues>({ defaultValues: { items: [] } });
    const fieldArray = useFieldArray({
      control: form.control,
      name: 'items',
      disabled: true,
    });
    return { form, fieldArray };
  });

  act(() => {
    result.current.fieldArray.append({ value: 'test' });
    result.current.fieldArray.prepend({ value: 'test' });
    result.current.fieldArray.insert(0, { value: 'test' });
  });

  expect(result.current.fieldArray.fields).toEqual([]);
  expect(result.current.form.getValues('items')).toEqual([]);
});

it('not modify existing items when disabled remove, swap, move, update and replace are called', () => {
  type FormValues = { items: { value: string }[] };

  const { result } = renderHook(() => {
    const form = useForm<FormValues>({
      defaultValues: { items: [{ value: 'a' }, { value: 'b' }] },
    });
    const fieldArray = useFieldArray({
      control: form.control,
      name: 'items',
      disabled: true,
    });
    return { form, fieldArray };
  });

  act(() => {
    result.current.fieldArray.remove(0);
    result.current.fieldArray.swap(0, 1);
    result.current.fieldArray.move(0, 1);
    result.current.fieldArray.update(0, { value: 'x' });
    result.current.fieldArray.replace([{ value: 'z' }]);
  });

  expect(
    result.current.fieldArray.fields.map((field) => field.value.value),
  ).toEqual(['a', 'b']);
  expect(result.current.form.getValues('items')).toEqual([
    { value: 'a' },
    { value: 'b' },
  ]);
});

it('propagate disabled to field objects when disabled is set', () => {
  type FormValues = { items: { value: string }[] };

  const { result } = renderHook(() => {
    const form = useForm<FormValues>({
      defaultValues: { items: [{ value: 'a' }, { value: 'b' }] },
    });
    const fieldArray = useFieldArray({
      control: form.control,
      name: 'items',
      disabled: true,
    });
    return { form, fieldArray };
  });

  expect(result.current.fieldArray.fields).toHaveLength(2);
  expect(result.current.fieldArray.fields[0].disabled).toBe(true);
  expect(result.current.fieldArray.fields[1].disabled).toBe(true);
  expect(result.current.fieldArray.fields[0].value.value).toBe('a');
  expect(result.current.fieldArray.fields[1].value.value).toBe('b');
});

describe('useFieldArray with radio', () => {
  type FormValues = {
    test: { name: string; choice: string }[];
  };

  let methods: UseFieldArrayReturn<FormValues, 'test'>;
  let getValues: UseFormReturn<FormValues>['getValues'];

  const App = ({ onSubmit = noop }: { onSubmit?: () => void }) => {
    const { register, control, handleSubmit, ...form } = useForm<FormValues>({
      defaultValues: {
        test: [
          { name: 'first', choice: 'yes' },
          { name: 'second', choice: 'no' },
          { name: 'third', choice: 'yes' },
        ],
      },
    });
    methods = useFieldArray({ control, name: 'test' });
    getValues = form.getValues;

    return (
      <form onSubmit={handleSubmit(onSubmit)}>
        {methods.fields.map((field, index) => (
          <fieldset key={field.key} aria-label={field.value.name}>
            {['yes', 'no'].map((value) => (
              <input
                key={value}
                type="radio"
                value={value}
                {...register(`test.${index}.choice`, { required: true })}
              />
            ))}
          </fieldset>
        ))}
        <button>submit</button>
      </form>
    );
  };

  const getCheckedRadios = () =>
    screen.getAllByRole('group').map((group) => ({
      name: group.getAttribute('aria-label'),
      choice: within(group)
        .getAllByRole<HTMLInputElement>('radio')
        .find((radio) => radio.checked)?.value,
    }));

  it.each<[string, () => void]>([
    ['swap', () => methods.swap(0, 1)],
    ['move', () => methods.move(0, 2)],
    ['prepend', () => methods.prepend({ name: 'new', choice: 'no' })],
    ['insert', () => methods.insert(1, { name: 'new', choice: 'no' })],
  ])('should keep the radio of every row checked after %s', (_, action) => {
    render(<App />);

    act(action);

    expect(getCheckedRadios()).toEqual(getValues('test'));
  });

  it('should submit the radio values of swapped rows', async () => {
    const onSubmit = jest.fn();

    render(<App onSubmit={onSubmit} />);

    act(() => methods.swap(0, 1));

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        {
          test: [
            { name: 'second', choice: 'no' },
            { name: 'first', choice: 'yes' },
            { name: 'third', choice: 'yes' },
          ],
        },
        expect.anything(),
      ),
    );
  });
});

describe('useFieldArray with Activity', () => {
  type FormValues = { test: { value: string }[] };

  const ActivityContent = ({ control }: { control: Control<FormValues> }) => {
    const { fields } = useFieldArray({ control, name: 'test' });

    return (
      <span data-testid="field-array">
        {fields.map((field) => field.value.value).join(',')}
      </span>
    );
  };

  itWithActivity(
    'should synchronize field array values when an Activity subtree becomes visible for the first time',
    () => {
      const Component = () => {
        const { control, reset } = useForm<FormValues>({
          defaultValues: { test: [{ value: 'a' }] },
        });
        const [mode, setMode] = useState<'hidden' | 'visible'>('hidden');

        return (
          <>
            <button
              type="button"
              onClick={() => reset({ test: [{ value: 'b' }, { value: 'c' }] })}
            >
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
      fireEvent.click(screen.getByRole('button', { name: 'Show' }));

      expect(screen.getByTestId('field-array')).toHaveTextContent('b,c');
    },
  );

  itWithActivity(
    'should synchronize field array values after Activity restoration',
    () => {
      const Component = () => {
        const { control, setValue } = useForm<FormValues>({
          defaultValues: { test: [{ value: 'a' }] },
        });
        const [mode, setMode] = useState<'hidden' | 'visible'>('visible');

        return (
          <>
            <button
              type="button"
              onClick={() => setValue('test', [{ value: 'b' }, { value: 'c' }])}
            >
              Update
            </button>
            <button type="button" onClick={() => setMode('hidden')}>
              Hide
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

      expect(screen.getByTestId('field-array')).toHaveTextContent('a');

      fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
      fireEvent.click(screen.getByRole('button', { name: 'Update' }));
      fireEvent.click(screen.getByRole('button', { name: 'Show' }));

      expect(screen.getByTestId('field-array')).toHaveTextContent('b,c');
    },
  );

  itWithActivity(
    'should not bring back a removed row when hidden controlled rows reconnect after reset',
    () => {
      const Component = () => {
        const { control, reset, watch } = useForm<FormValues>({
          defaultValues: { test: [] },
        });
        const { fields, append } = useFieldArray({ control, name: 'test' });
        const [open, setOpen] = useState(false);

        React.useEffect(() => {
          if (open) {
            reset({ test: [] });
          }
        }, [open, reset]);

        return (
          <>
            <p data-testid="values">{JSON.stringify(watch('test'))}</p>
            <button type="button" onClick={() => setOpen(true)}>
              Open
            </button>
            <Activity mode={open ? 'visible' : 'hidden'}>
              {fields.map((field, index) => (
                <Controller
                  key={field.key}
                  control={control}
                  name={`test.${index}.value`}
                  render={({ field }) => <input {...field} />}
                />
              ))}
              <button type="button" onClick={() => append({ value: '' })}>
                Append
              </button>
              <button type="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
            </Activity>
          </>
        );
      };

      render(
        <React.StrictMode>
          <Component />
        </React.StrictMode>,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      fireEvent.click(screen.getByRole('button', { name: 'Append' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));

      expect(screen.getByTestId('values')).toHaveTextContent('[]');

      fireEvent.click(screen.getByRole('button', { name: 'Append' }));

      expect(screen.getByTestId('values')).toHaveTextContent('[{"value":""}]');
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
    },
  );
});

it('should not add an array row when a frozen controlled row re-renders after reset', () => {
  type FormValues = { cart: { name: string }[] };

  let isDirty = false;

  const Frozen = React.memo(
    ({ children }: { children: React.ReactNode; open: boolean }) => (
      <>{children}</>
    ),
    (_, next) => !next.open,
  );

  const Input = ({ name }: { name: `cart.${number}.name` }) => {
    const {
      field,
      fieldState: { error },
    } = useController<FormValues>({ name });

    return <input {...field} aria-invalid={!!error} />;
  };

  function App() {
    const methods = useForm<FormValues>({
      defaultValues: { cart: [] },
      mode: 'onBlur',
    });
    const [open, setOpen] = React.useState(false);
    const { fields, append } = useFieldArray({
      name: 'cart',
      control: methods.control,
    });

    isDirty = methods.formState.isDirty;

    return (
      <>
        <button onClick={() => methods.reset({ cart: [] })}>reset</button>
        <button onClick={() => setOpen(!open)}>toggle</button>
        <Frozen open={open}>
          <FormProvider {...methods}>
            {fields.map((field, index) => (
              <Input key={field.key} name={`cart.${index}.name`} />
            ))}
          </FormProvider>
          <button onClick={() => append({ name: '' })}>append</button>
        </Frozen>
      </>
    );
  }

  render(<App />);

  fireEvent.click(screen.getByText('toggle'));
  fireEvent.click(screen.getByText('append'));
  fireEvent.click(screen.getByText('toggle'));
  fireEvent.click(screen.getByText('reset'));
  fireEvent.click(screen.getByText('toggle'));

  expect(isDirty).toBe(false);

  fireEvent.click(screen.getByText('append'));

  expect(screen.getAllByRole('textbox')).toHaveLength(1);
});

describe('nested field array with shouldUnregister when the parent rows are replaced', () => {
  type FormValues = {
    orders: { items: { id: number; sku: string }[] }[];
  };

  let methods: UseFormReturn<FormValues>;
  let isDirty: boolean;

  function Items({ index }: { index: number }) {
    const { fields } = useFieldArray({
      control: methods.control,
      name: `orders.${index}.items`,
    });

    return fields.map((field, itemIndex) => (
      <input
        key={field.key}
        {...methods.register(`orders.${index}.items.${itemIndex}.sku`)}
      />
    ));
  }

  function App() {
    methods = useForm<FormValues>({
      shouldUnregister: true,
      defaultValues: { orders: [{ items: [{ id: 1, sku: 'a' }] }] },
    });
    isDirty = methods.formState.isDirty;
    const { fields } = useFieldArray({
      control: methods.control,
      name: 'orders',
    });

    return fields.map((field, index) => (
      <Items key={field.key} index={index} />
    ));
  }

  it('should keep the values set with setValue', () => {
    render(<App />);

    const orders = [
      {
        items: [
          { id: 2, sku: 'b' },
          { id: 3, sku: 'c' },
        ],
      },
    ];

    act(() => methods.setValue('orders', orders));

    expect(
      screen
        .getAllByRole<HTMLInputElement>('textbox')
        .map(({ value }) => value),
    ).toEqual(['b', 'c']);
    expect(methods.getValues()).toEqual({ orders });
  });

  it('should not be dirty after resetField', () => {
    render(<App />);

    act(() => methods.resetField('orders'));

    expect(isDirty).toBe(false);
    expect(methods.getValues()).toEqual({
      orders: [{ items: [{ id: 1, sku: 'a' }] }],
    });
  });

  it('should still unregister the nested field array of a removed row', () => {
    render(<App />);

    act(() => methods.setValue('orders', []));

    expect(methods.getValues()).toEqual({ orders: [] });
    expect(methods.control._names.array.has('orders.0.items')).toBe(false);
  });

  it('should not change the default values when typing in a row with rules and shouldUnregister', async () => {
    const App = () => {
      const {
        control,
        register,
        reset,
        formState: { isDirty },
      } = useForm({
        defaultValues: { items: [{ name: 'a' }] },
        shouldUnregister: true,
      });
      const { fields } = useFieldArray({
        control,
        name: 'items',
        rules: { maxLength: 5 },
      });

      return (
        <>
          {fields.map((field, index) => (
            <input key={field.key} {...register(`items.${index}.name`)} />
          ))}
          <p>{isDirty ? 'dirty' : 'pristine'}</p>
          <button onClick={() => reset()}>reset</button>
        </>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'b' } });

    expect(await screen.findByText('dirty')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('pristine')).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveValue('a');
  });

  it('should render the default rows when mounted after the form with shouldUnregister', () => {
    let form: UseFormReturn<{ items: { name: string }[] }>;

    const Items = () => {
      const { fields } = useFieldArray({
        control: form.control,
        name: 'items',
      });

      return (
        <>
          {fields.map((field, index) => (
            <input key={field.key} {...form.register(`items.${index}.name`)} />
          ))}
        </>
      );
    };
    const App = ({ show }: { show: boolean }) => {
      form = useForm({
        shouldUnregister: true,
        defaultValues: { items: [{ name: 'a' }, { name: 'b' }] },
      });

      return show ? <Items /> : null;
    };

    const { rerender } = render(<App show={false} />);
    rerender(<App show />);

    expect(
      screen
        .getAllByRole<HTMLInputElement>('textbox')
        .map(({ value }) => value),
    ).toEqual(['a', 'b']);
  });
});
