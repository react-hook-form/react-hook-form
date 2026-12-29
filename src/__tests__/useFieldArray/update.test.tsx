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
import type { Control, FormState } from '../../types';
import { useController } from '../../useController';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';

let i = 0;

jest.mock('../../logic/generateId', () => () => String(i++));

describe('update', () => {
  beforeEach(() => {
    i = 0;
  });

  it('update dirtyFields fields correctly', async () => {
    let dirtyInputs = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: {
          test: [
            { value: 'plz change' },
            { value: 'dont change' },
            { value: 'dont change' },
          ],
        },
      });
      const { fields, update } = useFieldArray({
        control,
        name: 'test',
      });

      dirtyInputs = dirtyFields;

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`test.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => update(0, { value: 'changed' })}>
            update
          </button>
          {dirtyFields.test?.length && 'dirty'}
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('dirty')).toBeVisible();

    expect(dirtyInputs).toEqual({
      test: [{ value: true }, undefined, undefined],
    });
  });

  it.each(['isDirty', 'dirtyFields'])('should update state with %s', () => {
    let isDirtyValue;
    let dirtyValue;

    const Component = () => {
      const {
        register,
        control,
        formState: { isDirty, dirtyFields },
      } = useForm<{
        test: { test: string }[];
      }>({
        defaultValues: {},
      });
      const { fields, update } = useFieldArray({
        control,
        name: 'test',
      });

      isDirtyValue = isDirty;
      dirtyValue = dirtyFields;

      return (
        <form>
          {fields.map((field, index) => {
            return (
              <input
                key={field.id}
                {...register(`test.${index}.test` as const)}
              />
            );
          })}
          <button type={'button'} onClick={() => update(2, { test: 'test1' })}>
            update
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'update' }));

    expect(isDirtyValue).toBeTruthy();
    expect(dirtyValue).toEqual({
      test: [undefined, undefined, { test: true }],
    });
  });

  it('trigger reRender when user update input and is watching the all field array', () => {
    const watched: any[] = [];
    const Component = () => {
      const { register, watch, control } = useForm<{
        test: { value: string }[];
      }>();
      const { fields, update } = useFieldArray({
        control,
        name: 'test',
      });
      watched.push(watch());

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`test.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => update(0, { value: '' })}>
            update
          </button>
        </form>
      );
    };

    render(<Component />);

    expect(watched).toEqual([
      {},
      {
        test: [],
      },
    ]);

    fireEvent.click(screen.getByRole('button', { name: /update/i }));

    expect(watched).toEqual([
      {},
      {
        test: [],
      },
      {
        test: [
          {
            value: '',
          },
        ],
      },
      {
        test: [
          {
            value: '',
          },
        ],
      },
    ]);
  });

  it('return watched value with update and watch API', async () => {
    const renderedItems: any = [];
    const Component = () => {
      const { watch, register, control } = useForm<{
        test: { value: string }[];
      }>();
      const { fields, update } = useFieldArray({
        name: 'test',
        control,
      });
      const watched = watch('test');
      renderedItems.push(watched);
      return (
        <div>
          {fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`test.${i}.value` as const)} />
            </div>
          ))}
          <button onClick={() => update(0, { value: 'test' })}>update</button>
        </div>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /update/i }));

    await waitFor(() =>
      expect(renderedItems).toEqual([
        undefined,
        [],
        [{ value: 'test' }],
        [{ value: 'test' }],
      ]),
    );
  });

  it('update group input correctly', () => {
    type FormValues = {
      test: {
        value: {
          firstName: string;
          lastName: string;
        };
      }[];
    };

    const fieldArrayValues: unknown[] = [];

    const GroupInput = ({
      control,
      index,
    }: {
      control: Control<FormValues>;
      index: number;
    }) => {
      const { field } = useController({
        control,
        name: `test.${index}.value` as const,
      });

      return (
        <div>
          <input
            value={field.value.firstName}
            onChange={(e) => {
              field.onChange({
                ...field.value,
                firstName: e.target.name,
              });
            }}
          />
          <input
            value={field.value.lastName}
            onChange={(e) => {
              field.onChange({
                ...field.value,
                lastName: e.target.name,
              });
            }}
          />
        </div>
      );
    };

    const App = () => {
      const { control } = useForm<FormValues>({
        defaultValues: {
          test: [
            {
              value: {
                firstName: 'bill',
                lastName: 'luo',
              },
            },
          ],
        },
      });
      const { fields, update } = useFieldArray({
        name: 'test',
        control,
      });

      fieldArrayValues.push(fields);

      return (
        <div>
          {fields.map((field, i) => (
            <div key={field.id}>
              <GroupInput control={control} index={i} />
            </div>
          ))}
          <button
            onClick={() =>
              update(0, {
                value: { firstName: 'firstName', lastName: 'lastName' },
              })
            }
          >
            update
          </button>
        </div>
      );
    };

    render(<App />);

    expect(fieldArrayValues.at(-1)).toEqual([
      {
        id: '0',
        value: {
          firstName: 'bill',
          lastName: 'luo',
        },
      },
    ]);

    fireEvent.click(screen.getByRole('button'));

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('firstName');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('lastName');

    // Let's check all values of renders with implicitly the number of render (for each value)
    expect(fieldArrayValues).toEqual([
      [
        {
          id: '0',
          value: {
            firstName: 'bill',
            lastName: 'luo',
          },
        },
      ],
      [
        {
          id: '0',
          value: {
            firstName: 'bill',
            lastName: 'luo',
          },
        },
      ],
      [
        {
          id: '2',
          value: {
            firstName: 'firstName',
            lastName: 'lastName',
          },
        },
      ],
    ]);
  });

  it('update field array with single value', () => {
    let fieldArrayValues: { value: string }[] | [] = [];
    const App = () => {
      const { register, control } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: {
          test: [
            {
              value: 'bill',
            },
          ],
        },
      });
      const { fields, update } = useFieldArray({
        name: 'test',
        control,
      });

      fieldArrayValues = fields;

      return (
        <div>
          {fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`test.${i}.value` as const)} />
            </div>
          ))}
          <button onClick={() => update(0, { value: 'test' })}>update</button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'test',
    );

    expect(fieldArrayValues[0].value).toEqual('test');
  });

  it('update field array with multiple values', () => {
    let fieldArrayValues: { firstName: string; lastName: string }[] | [] = [];

    const App = () => {
      const { register, control } = useForm<{
        test: { firstName: string; lastName: string }[];
      }>({
        defaultValues: {
          test: [
            {
              firstName: 'bill',
              lastName: 'luo',
            },
            {
              firstName: 'bill1',
              lastName: 'luo1',
            },
          ],
        },
      });
      const { fields, update } = useFieldArray({
        name: 'test',
        control,
      });

      fieldArrayValues = fields;

      return (
        <div>
          {fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`test.${i}.firstName` as const)} />
              <input {...register(`test.${i}.lastName` as const)} />
            </div>
          ))}
          <button
            onClick={() => {
              update(0, { firstName: 'test1', lastName: 'test2' });
              update(1, { firstName: 'test3', lastName: 'test4' });
            }}
          >
            update
          </button>
        </div>
      );
    };

    render(<App />);

    expect(fieldArrayValues).toEqual([
      {
        firstName: 'bill',
        id: '0',
        lastName: 'luo',
      },
      {
        firstName: 'bill1',
        id: '1',
        lastName: 'luo1',
      },
    ]);

    fireEvent.click(screen.getByRole('button'));

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('test1');
    expect(
      (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
    ).toEqual('test2');
    expect(
      (screen.getAllByRole('textbox')[2] as HTMLInputElement).value,
    ).toEqual('test3');
    expect(
      (screen.getAllByRole('textbox')[3] as HTMLInputElement).value,
    ).toEqual('test4');

    expect(fieldArrayValues).toEqual([
      {
        firstName: 'test1',
        id: '4',
        lastName: 'test2',
      },
      {
        firstName: 'test3',
        id: '5',
        lastName: 'test4',
      },
    ]);
  });

  describe('with resolver', () => {
    it('invoke resolver when formState.isValid true', async () => {
      const resolver = jest.fn().mockReturnValue({});

      const { result } = renderHook(() => {
        const { formState, control } = useForm({
          mode: VALIDATION_MODE.onChange,
          resolver,
        });
        const { update } = useFieldArray({ control, name: 'test' });
        return { formState, update };
      });

      result.current.formState.isValid;

      await act(async () => {
        result.current.update(0, { value: '1' });
      });

      expect(resolver).toHaveBeenCalledWith(
        {
          test: [{ value: '1' }],
        },
        undefined,
        {
          criteriaMode: undefined,
          fields: {},
          names: [],
        },
      );
    });

    it('not invoke resolver when formState.isValid false', () => {
      const resolver = jest.fn().mockReturnValue({});

      const { result } = renderHook(() => {
        const { formState, control } = useForm({
          mode: VALIDATION_MODE.onChange,
          resolver,
        });
        const { update } = useFieldArray({ control, name: 'test' });
        return { formState, update };
      });

      act(() => {
        result.current.update(0, { value: '1' });
      });

      expect(resolver).toHaveBeenCalled();
    });

    it('not invoke resolver per register during update; only array-scoped + final isValid', async () => {
      const resolver = jest
        .fn()
        .mockImplementation((values) => ({ values, errors: {} }));

      const App = () => {
        const { register, formState, control } = useForm<{
          test: { value: string }[];
        }>({
          mode: VALIDATION_MODE.onTouched,
          resolver,
          defaultValues: {
            test: [{ value: 'a' }, { value: 'b' }, { value: 'c' }],
          },
        });

        formState.isValid;

        const { fields, update } = useFieldArray({ control, name: 'test' });

        return (
          <form>
            <input {...register('test' as const)} />
            {fields.map((f, i) => (
              <input key={f.id} {...register(`test.${i}.value` as const)} />
            ))}
            <button type="button" onClick={() => update(1, { value: 'x' })}>
              update
            </button>
          </form>
        );
      };

      render(<App />);

      await waitFor(() =>
        expect(resolver.mock.calls.length).toBeGreaterThanOrEqual(1),
      );
      const initialCalls = resolver.mock.calls.length;

      fireEvent.click(screen.getByRole('button', { name: 'update' }));

      await waitFor(async () => {
        expect((await screen.findAllByRole('textbox')).length).toBe(4);
      });

      await waitFor(() =>
        expect(resolver.mock.calls.length).toBe(initialCalls + 2),
      );
    });
  });

  it('not omit keyName when provided', async () => {
    type FormValues = {
      test: {
        test: string;
        id: string;
      }[];
    };

    const App = () => {
      const [data, setData] = React.useState<FormValues>();
      const { control, register, handleSubmit } = useForm<FormValues>({
        defaultValues: {
          test: [{ id: '1234', test: 'data' }],
        },
      });

      const { fields, update } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form onSubmit={handleSubmit(setData)}>
          {fields.map((field, index) => {
            return <input key={field.id} {...register(`test.${index}.test`)} />;
          })}
          <button
            type={'button'}
            onClick={() => {
              update(0, {
                id: 'whatever',
                test: '1234',
              });
            }}
          >
            update
          </button>
          <button>submit</button>
          <p>{JSON.stringify(data)}</p>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'update' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(
      await screen.findByText('{"test":[{"id":"whatever","test":"1234"}]}'),
    ).toBeVisible();
  });

  it('not omit keyName when provided and defaultValue is empty', async () => {
    type FormValues = {
      test: {
        test: string;
        id: string;
      }[];
    };

    const App = () => {
      const [data, setData] = React.useState<FormValues>();
      const { control, register, handleSubmit } = useForm<FormValues>();

      const { fields, update } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form onSubmit={handleSubmit(setData)}>
          {fields.map((field, index) => {
            return <input key={field.id} {...register(`test.${index}.test`)} />;
          })}
          <button
            type={'button'}
            onClick={() => {
              update(0, {
                id: 'whatever',
                test: '1234',
              });
            }}
          >
            update
          </button>
          <button>submit</button>
          <p>{JSON.stringify(data)}</p>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'update' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(
      await screen.findByText('{"test":[{"id":"whatever","test":"1234"}]}'),
    ).toBeVisible();
  });

  it('remove stale errors for the updated field', async () => {
    const App = () => {
      const {
        control,
        register,
        trigger,
        formState: { errors },
      } = useForm({
        defaultValues: {
          test: [
            {
              firstName: '',
            },
          ],
        },
      });
      const { fields, update } = useFieldArray({
        name: 'test',
        control,
      });

      React.useEffect(() => {
        trigger();
      }, [trigger]);

      return (
        <form>
          {fields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.${i}.firstName` as const, {
                required: 'This is required',
              })}
            />
          ))}
          <p>{errors?.test?.[0]?.firstName?.message}</p>
          <button
            type={'button'}
            onClick={() =>
              update(0, {
                firstName: 'firstName',
              })
            }
          >
            update
          </button>
        </form>
      );
    };

    render(<App />);

    expect(await screen.findByText('This is required')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(screen.queryByText('This is required')).toBeNull(),
    );
  });

  it('keep errors of other fields when updating an index', async () => {
    const App = () => {
      const {
        control,
        register,
        trigger,
        formState: { errors },
      } = useForm({
        defaultValues: {
          test: [
            {
              firstName: '',
            },
            {
              firstName: '',
            },
          ],
        },
      });
      const { fields, update } = useFieldArray({
        name: 'test',
        control,
      });

      React.useEffect(() => {
        trigger();
      }, [trigger]);

      return (
        <form>
          {fields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.${i}.firstName` as const, {
                required: true,
              })}
            />
          ))}
          <p>{errors?.test?.[0]?.firstName ? 'error0' : 'noError0'}</p>
          <p>{errors?.test?.[1]?.firstName ? 'error1' : 'noError1'}</p>
          <button
            type={'button'}
            onClick={() =>
              update(1, {
                firstName: 'firstName',
              })
            }
          >
            update
          </button>
        </form>
      );
    };

    render(<App />);

    expect(await screen.findByText('error0')).toBeVisible();
    expect(screen.getByText('error1')).toBeVisible();

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('noError1')).toBeVisible();
    expect(screen.getByText('error0')).toBeVisible();
  });

  it('clear touched state for the updated field', async () => {
    const App = () => {
      const {
        control,
        register,
        formState: { touchedFields },
      } = useForm({
        defaultValues: {
          test: [
            {
              firstName: '',
            },
          ],
        },
      });
      const { fields, update } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <form>
          {fields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.${i}.firstName` as const)}
            />
          ))}
          <p>{touchedFields.test?.[0]?.firstName ? 'touched' : 'untouched'}</p>
          <button
            type={'button'}
            onClick={() =>
              update(0, {
                firstName: 'firstName',
              })
            }
          >
            update
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.blur(screen.getByRole('textbox'));

    expect(await screen.findByText('touched')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'update' }));

    expect(await screen.findByText('untouched')).toBeVisible();
  });

  describe('array rows', () => {
    type State = FormState<{ test: string[][] }>;
    let errors: State['errors'];
    let touchedFields: State['touchedFields'];

    const App = ({ value = ['updated'], otherError = false }) => {
      const { control, setError, setValue, formState } = useForm({
        defaultValues: { test: [[''], ['']] },
      });
      const { update } = useFieldArray({ control, name: 'test' });

      errors = formState.errors;
      touchedFields = formState.touchedFields;

      React.useEffect(() => {
        setValue('test.0.0', '', { shouldTouch: true });
        setError('test.0.0', { type: 'required' });
        if (otherError) {
          setError('test.1.0', { type: 'required' });
        }
      }, [otherError, setError, setValue]);

      return (
        <button type="button" onClick={() => update(0, value)}>
          update
        </button>
      );
    };

    it.each([{ value: ['updated'] }, { value: [] }])(
      'clear the last error when updating a row with $value',
      ({ value }) => {
        render(<App value={value} />);

        expect(errors.test?.[0]?.[0]?.type).toBe('required');

        fireEvent.click(screen.getByRole('button'));

        expect(errors).toStrictEqual({});
      },
    );

    it('clear only the updated row error', () => {
      render(<App otherError />);

      expect(errors.test?.[0]?.[0]?.type).toBe('required');
      expect(errors.test?.[1]?.[0]?.type).toBe('required');

      fireEvent.click(screen.getByRole('button'));

      expect(errors.test?.[0]).toBeUndefined();
      expect(errors.test?.[1]?.[0]?.type).toBe('required');
    });

    it('clear the touched state of the updated row', () => {
      render(<App />);

      expect(touchedFields.test?.[0]).toEqual([true]);

      fireEvent.click(screen.getByRole('button'));

      expect(touchedFields.test?.[0]).toBeUndefined();
    });

    it('clear errors and touched state when an updated row remounts', async () => {
      const Form = () => {
        const { control, register, trigger, formState } = useForm({
          defaultValues: { test: [['']] },
        });
        const { fields, update } = useFieldArray({ control, name: 'test' });

        errors = formState.errors;
        touchedFields = formState.touchedFields;

        return (
          <>
            {fields.map((field, i) => (
              <input
                key={field.id}
                {...register(`test.${i}.0` as const, { required: true })}
              />
            ))}
            <button type="button" onClick={() => trigger()}>
              validate
            </button>
            <button type="button" onClick={() => update(0, ['updated'])}>
              update
            </button>
          </>
        );
      };

      render(<Form />);

      fireEvent.blur(screen.getByRole('textbox'));
      fireEvent.click(screen.getByRole('button', { name: 'validate' }));
      await waitFor(() => expect(errors.test?.[0]?.[0]?.type).toBe('required'));
      expect(touchedFields.test?.[0]).toEqual([true]);

      fireEvent.click(screen.getByRole('button', { name: 'update' }));

      expect(screen.getByRole('textbox')).toHaveValue('updated');
      expect(errors).toStrictEqual({});
      expect(touchedFields.test?.[0]).toBeUndefined();
    });
  });

  describe('negative index', () => {
    it('leaves fields, values, and dirty state untouched when index is negative', () => {
      const { result } = renderHook(() => {
        const form = useForm({
          defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
        });
        return {
          form,
          isDirty: form.formState.isDirty,
          dirtyFields: form.formState.dirtyFields,
          ...useFieldArray({ control: form.control, name: 'test' }),
        };
      });
      const initialIds = result.current.fields.map((field) => field.id);

      act(() => result.current.update(-1, { value: 'ghost' }));

      const values = result.current.form.getValues('test');
      expect(result.current.fields.map((field) => field.id)).toEqual(
        initialIds,
      );
      expect(result.current.fields.map((field) => field.value)).toEqual([
        'a',
        'b',
      ]);
      expect(values).toEqual([{ value: 'a' }, { value: 'b' }]);
      expect(Object.prototype.hasOwnProperty.call(values, '-1')).toBe(false);
      expect(result.current.isDirty).toBe(false);
      expect(result.current.dirtyFields).toStrictEqual({});
    });

    it('keeps existing row state and submitted values untouched when index is negative', async () => {
      const onSubmit = jest.fn();
      const { result } = renderHook(() => {
        const form = useForm({
          defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
        });
        return {
          form,
          errors: form.formState.errors,
          touchedFields: form.formState.touchedFields,
          ...useFieldArray({ control: form.control, name: 'test' }),
        };
      });

      act(() => {
        result.current.form.setValue('test.0.value', 'edited', {
          shouldTouch: true,
        });
        result.current.form.setError('test.0.value', {
          type: 'manual',
          message: 'err',
        });
      });

      act(() => result.current.update(-1, { value: 'ghost' }));

      const values = result.current.form.getValues('test');
      expect(values[0].value).toBe('edited');
      expect(Object.prototype.hasOwnProperty.call(values, '-1')).toBe(false);
      expect(result.current.errors.test?.[0]?.value?.type).toBe('manual');
      expect(
        Object.prototype.hasOwnProperty.call(
          result.current.errors.test ?? [],
          '-1',
        ),
      ).toBe(false);
      expect(result.current.touchedFields.test?.[0]?.value).toBe(true);
      expect(
        Object.prototype.hasOwnProperty.call(
          result.current.touchedFields.test ?? [],
          '-1',
        ),
      ).toBe(false);

      await act(async () => {
        result.current.form.clearErrors();
        await result.current.form.handleSubmit(onSubmit)();
      });

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(
        Object.prototype.hasOwnProperty.call(
          onSubmit.mock.calls[0][0].test,
          '-1',
        ),
      ).toBe(false);
    });
  });
});
