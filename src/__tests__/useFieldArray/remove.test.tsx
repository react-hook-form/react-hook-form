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
import type {
  Control,
  DeepMap,
  FieldError,
  UseFormRegister,
} from '../../types';
import { useController } from '../../useController';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { useFormState } from '../../useFormState';
import { useWatch } from '../../useWatch';
import noop from '../../utils/noop';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

let i = 0;

jest.mock('../../logic/generateId', () => () => String(i++));

describe('remove', () => {
  beforeEach(() => {
    i = 0;
  });

  it('not copy deleted fields onto a surviving row rendered from useWatch', async () => {
    type FormValues = {
      items: {
        id: string;
        title?: string;
        description?: { safeString: string };
      }[];
    };
    const remaining = { id: 'b', description: { safeString: 'A description' } };
    let getValues: () => FormValues;

    const App = () => {
      const methods = useForm<FormValues>({
        defaultValues: {
          items: [{ id: 'a', title: 'Test Position' }, remaining],
        },
      });
      getValues = methods.getValues;
      const { remove } = useFieldArray({
        control: methods.control,
        name: 'items',
      });
      const items = useWatch({ control: methods.control, name: 'items' });

      return (
        <>
          {items.map((item, index) => (
            <Controller
              key={item.id}
              control={methods.control}
              name={
                item.description
                  ? `items.${index}.description.safeString`
                  : `items.${index}.title`
              }
              render={({ field }) => <input {...field} />}
            />
          ))}
          <button onClick={() => remove(0)}>remove</button>
        </>
      );
    };

    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'remove' }));
    });

    await waitFor(() => {
      expect(getValues!()).toEqual({ items: [remaining] });
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
      expect(screen.getByRole('textbox')).toHaveValue('A description');
    });
  });

  it('update isDirty formState when item removed', async () => {
    let formState: any;
    const Component = () => {
      const {
        register,
        control,
        formState: tempFormState,
      } = useForm({
        defaultValues: {
          test: [{ name: 'default' }],
        },
      });
      const { fields, remove, append } = useFieldArray({
        name: 'test',
        control,
      });

      formState = tempFormState;
      formState.isDirty;

      return (
        <form>
          {fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`test.${i}.name` as const)} />
              <button type={'button'} onClick={() => remove(i)}>
                remove
              </button>
            </div>
          ))}

          <button
            type={'button'}
            onClick={() =>
              append({
                name: '',
              })
            }
          >
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    expect(formState.isDirty).toBeFalsy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /append/i }));
    });

    await waitFor(() => expect(formState.isDirty).toBeTruthy());

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /remove/i })[1]);
    });

    await waitFor(() => expect(formState.isDirty).toBeFalsy());
  });

  it('not mark unrelated fields as dirty when removing from field array', async () => {
    let dirtyInputs = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        items: { value: string }[];
      }>({
        defaultValues: {
          name: 'John',
          items: [{ value: 'first' }, { value: 'second' }],
        },
      });
      const { fields, remove } = useFieldArray({
        control,
        name: 'items',
      });

      dirtyInputs = dirtyFields;

      return (
        <form>
          <input {...register('name')} />
          {fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`items.${i}.value` as const)} />
              <button type="button" onClick={() => remove(i)}>
                remove{i}
              </button>
            </div>
          ))}
        </form>
      );
    };

    render(<Component />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /remove0/i }));
    });

    await waitFor(() => {
      expect(dirtyInputs).not.toHaveProperty('name');
      expect(dirtyInputs).toHaveProperty('items');
    });
  });

  it('update isValid formState when item removed', async () => {
    let formState: any;
    const Component = () => {
      const {
        register,
        control,
        formState: tempFormState,
      } = useForm({
        mode: 'onChange',
        defaultValues: {
          test: [{ name: 'default' }],
        },
      });
      const { fields, remove, append } = useFieldArray({
        name: 'test',
        control,
      });

      formState = tempFormState;

      formState.isValid;

      return (
        <form>
          {fields.map((field, i) => (
            <div key={field.id}>
              <input
                {...register(`test.${i}.name` as const, { required: true })}
              />
              <button type={'button'} onClick={() => remove(i)}>
                remove
              </button>
            </div>
          ))}

          <button
            type={'button'}
            onClick={() =>
              append({
                name: '',
              })
            }
          >
            append
          </button>

          <p>{formState.isValid ? 'isValid' : 'notValid'}</p>
        </form>
      );
    };

    render(<Component />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /append/i }));
    });

    expect(await screen.findByText('notValid')).toBeVisible();

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /remove/i })[1]);
    });

    expect(await screen.findByText('isValid')).toBeVisible();
  });

  it('remove field according index', async () => {
    const { result } = renderHook(() => {
      const { control } = useForm({
        defaultValues: {
          test: [{ value: 'default' }],
        },
      });
      return useFieldArray({
        control,
        name: 'test',
      });
    });

    await act(async () => {
      result.current.append({ value: 'test' });
    });

    await act(async () => {
      result.current.remove(1);
    });

    expect(result.current.fields).toEqual([{ id: '0', value: 'default' }]);

    await act(async () => {
      result.current.remove(0);
    });

    expect(result.current.fields).toEqual([]);
  });

  it('remove all field', async () => {
    const { result } = renderHook(() => {
      const { control } = useForm({
        defaultValues: {
          test: [{ value: 'default' }],
        },
      });
      return useFieldArray({
        control,
        name: 'test',
      });
    });

    await act(async () => {
      result.current.append({ value: 'test' });
    });

    await act(async () => {
      result.current.remove();
    });

    expect(result.current.fields).toEqual([]);
  });

  it('remove specific fields when index is array', () => {
    const { result } = renderHook(() => {
      const { control } = useForm({
        defaultValues: {
          test: [{ value: 'default' }],
        },
      });
      return useFieldArray({
        control,
        name: 'test',
      });
    });

    act(() => {
      result.current.append({ value: 'test' });
    });

    act(() => {
      result.current.remove([0, 1]);
    });

    expect(result.current.fields).toEqual([]);
  });

  it.each(['isDirty', 'dirtyFields'])(
    'should be dirtyFields when value is remove with %s',
    () => {
      const { result } = renderHook(() => {
        const { register, formState, control } = useForm({
          defaultValues: {
            test: [{ value: 'default' }],
          },
        });
        const { fields, append, remove } = useFieldArray({
          control,
          name: 'test',
        });

        return { register, formState, fields, append, remove };
      });

      result.current.formState.isDirty;
      result.current.formState.dirtyFields;

      act(() => {
        result.current.append({ value: 'test' });
      });

      act(() => {
        result.current.append({ value: 'test' });
      });

      act(() => {
        result.current.remove(0);
      });

      expect(result.current.formState.isDirty).toBeTruthy();
      expect(result.current.formState.dirtyFields).toEqual({
        test: [{ value: true }, { value: true }],
      });

      act(() => {
        result.current.remove();
      });

      expect(result.current.formState.isDirty).toBeTruthy();
      expect(result.current.formState.dirtyFields).toEqual({
        test: [{ value: true }],
      });
    },
  );

  it('remove values from formState.touchedFields', () => {
    let touched: any;

    const Component = () => {
      const { register, formState, control } = useForm();
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });

      touched = formState.touchedFields;

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`test.${i}.value`)} />
          ))}
          <button type="button" onClick={() => append({ value: 'append' })}>
            append
          </button>
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
          <button type="button" onClick={() => remove()}>
            remove all
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    const inputs = screen.getAllByRole('textbox');

    fireEvent.blur(inputs[0]);
    fireEvent.blur(inputs[1]);
    fireEvent.blur(inputs[2]);

    expect(touched).toEqual({
      test: [{ value: true }, { value: true }, { value: true }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    expect(touched).toEqual({
      test: [{ value: true }, { value: true }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'remove all' }));

    expect(touched).toEqual({ test: [] });
  });

  it('remove specific field if isValid is true', async () => {
    const Component = () => {
      const { register, formState, control } = useForm({
        mode: VALIDATION_MODE.onChange,
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });

      formState.isValid;

      return (
        <form>
          {fields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.${i}.value` as const, { required: true })}
            />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button type="button" onClick={() => remove(1)}>
            remove
          </button>
          <p>{formState.isValid ? 'valid' : 'notValid'}</p>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    expect(await screen.findByText('notValid')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    const inputs = screen.getAllByRole('textbox');

    fireEvent.input(inputs[0], {
      target: { value: 'test' },
    });

    fireEvent.input(inputs[2], {
      target: { value: 'test' },
    });

    fireEvent.input(inputs[3], {
      target: { value: 'test' },
    });

    expect(await screen.findByText('notValid')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    expect(await screen.findByText('valid')).toBeVisible();
  });

  it('remove all field if isValid is true', async () => {
    let isValid = false;
    const Component = () => {
      const { register, formState, control } = useForm({
        mode: VALIDATION_MODE.onChange,
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });
      isValid = formState.isValid;

      return (
        <form>
          {fields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.${i}.value` as const, { required: true })}
            />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button type="button" onClick={() => remove()}>
            remove
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    await waitFor(() => expect(isValid).toBeFalsy());
    expect(screen.getAllByRole('textbox')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    expect(screen.getAllByRole('textbox')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    await waitFor(() => expect(isValid).toBeFalsy());
    expect(screen.getAllByRole('textbox')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));
    await waitFor(() => expect(isValid).toBe(true));
  });

  it('remove error', async () => {
    let errors: any;
    const Component = () => {
      const {
        register,
        formState: { errors: tempErrors },
        handleSubmit,
        control,
      } = useForm();
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });
      errors = tempErrors;

      return (
        <form onSubmit={handleSubmit(noop)}>
          {fields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.${i}.value` as const, { required: true })}
            />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
          <button type="button" onClick={() => remove()}>
            remove all
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.click(screen.getByRole('button', { name: /submit/i }));

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    await waitFor(() => expect(errors.test).toHaveLength(2));

    fireEvent.click(screen.getByRole('button', { name: 'remove all' }));

    expect(errors.test).toBeUndefined();
  });

  it('remove nested field array error', async () => {
    type FormValues = {
      test: {
        nested: {
          test: string;
          key: number;
        }[];
      }[];
    };

    let mockKey = 0;
    const callback = jest.fn();

    const Nested = ({
      errors,
      control,
      index,
    }: {
      control: Control<FormValues>;
      errors: DeepMap<Record<string, any>, FieldError>;
      index: number;
    }) => {
      const { fields, append, remove } = useFieldArray<
        FormValues,
        'test.0.nested'
      >({
        name: `test.${index}.nested` as 'test.0.nested',
        control,
      });

      return (
        <fieldset>
          {fields.map((field, i) => (
            <div key={field.id}>
              <input
                {...control.register(
                  `test.${index}.nested.${i}.test` as const,
                  {
                    required: 'required',
                  },
                )}
              />
              {errors?.test &&
                errors.test[index]?.nested &&
                errors.test[index].nested[i]?.test && (
                  <span data-testid="nested-error">
                    {errors.test[index].nested[i].test.message}
                  </span>
                )}
              <button type="button" onClick={() => remove(i)}>
                nested delete
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => append({ test: 'test', key: mockKey++ })}
          >
            nested append
          </button>
        </fieldset>
      );
    };

    const Component = () => {
      const {
        formState: { errors, isValid },
        handleSubmit,
        control,
      } = useForm<FormValues>({
        defaultValues: {
          test: [{ nested: [{ test: '', key: mockKey }] }],
        },
      });
      const { fields } = useFieldArray({ name: 'test', control });

      return (
        <>
          <p>Valid: {isValid.toString()}</p>
          <form onSubmit={handleSubmit(callback)}>
            {fields.map((_, i) => (
              <Nested
                key={i.toString()}
                errors={errors}
                control={control}
                index={i}
              />
            ))}
            <button>submit</button>
          </form>
        </>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /submit/i }));
    expect(await screen.findByTestId('nested-error')).toBeVisible();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nested delete/i }));
    });
    await waitFor(() =>
      expect(screen.queryByTestId('nested-error')).not.toBeInTheDocument(),
    );
    expect(await screen.findByText('Valid: true')).toBeVisible();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nested append/i }));
    });

    expect(screen.queryByTestId('nested-error')).not.toBeInTheDocument();
  });

  it('trigger reRender when user is watching the all field array', () => {
    const watched: any[] = [];
    const Component = () => {
      const { register, watch, control } = useForm<{
        test: {
          value: string;
        }[];
      }>();
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });
      watched.push(watch());

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`test.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    expect(watched).toEqual([
      {}, // first render
      { test: [] }, // render inside useEffect in useFieldArray
      { test: [{ value: '' }] }, // render inside append method
      { test: [{ value: '' }] }, // render inside useEffect in useFieldArray
      { test: [] }, // render inside remove method
      { test: [] }, // render inside useEffect in useFieldArray
    ]);
  });

  it('return watched value with watch API', async () => {
    const renderedItems: any = [];
    const Component = () => {
      const { watch, register, control } = useForm<{
        test: {
          value: string;
        }[];
      }>();
      const { fields, append, remove } = useFieldArray({
        name: 'test',
        control,
      });
      const watched = watch('test');
      const isRemoved = React.useRef(false);
      if (isRemoved.current) {
        renderedItems.push(watched);
      }

      return (
        <div>
          {fields.map((field, i) => (
            <div key={`${field.id}`}>
              <input {...register(`test.${i}.value` as const)} />
            </div>
          ))}
          <button onClick={() => append({ value: '' })}>append</button>
          <button
            onClick={() => {
              remove(2);
              isRemoved.current = true;
            }}
          >
            remove
          </button>
        </div>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    const inputs = screen.getAllByRole('textbox');

    fireEvent.change(inputs[0], {
      target: { name: 'test[0].value', value: '111' },
    });
    fireEvent.change(inputs[1], {
      target: { name: 'test[1].value', value: '222' },
    });
    fireEvent.change(inputs[2], {
      target: { name: 'test[2].value', value: '333' },
    });

    fireEvent.click(screen.getByRole('button', { name: /remove/i }));

    await waitFor(() =>
      expect(renderedItems).toEqual([
        [{ value: '111' }, { value: '222' }],
        [{ value: '111' }, { value: '222' }],
      ]),
    );
  });

  it('remove dirtyFields fields with nested field inputs', () => {
    const { result } = renderHook(() => {
      const { register, formState, control } = useForm({
        defaultValues: {
          test: {
            data: [{ value: 'default' }],
          },
        },
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test.data',
      });

      return { register, formState, fields, append, remove };
    });

    result.current.formState.dirtyFields as Record<string, any>;
    result.current.formState.isDirty;

    act(() => {
      result.current.append({ value: 'test' });
    });

    expect(result.current.formState.isDirty).toBeTruthy();
    expect(result.current.formState.dirtyFields).toEqual({
      test: { data: [undefined, { value: true }] },
    });

    act(() => {
      result.current.remove(1);
    });

    expect(result.current.formState.isDirty).toBeFalsy();
    expect(result.current.formState.dirtyFields).toEqual({});
  });

  it('remove Controller by index without error', () => {
    const Component = () => {
      const { control, handleSubmit } = useForm<{
        test: {
          firstName: string;
        }[];
      }>({
        defaultValues: {
          test: [],
        },
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <ul>
            {fields.map((item, index) => {
              return (
                <li key={item.id}>
                  <Controller
                    render={({ field }) => <input {...field} />}
                    name={`test.${index}.firstName` as const}
                    control={control}
                  />
                  <button type="button" onClick={() => remove(index)}>
                    delete
                  </button>
                </li>
              );
            })}
          </ul>
          <section>
            <button
              type="button"
              onClick={() => {
                append({ firstName: 'appendBill' });
              }}
            >
              append
            </button>
          </section>

          <input type="submit" />
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    fireEvent.click(screen.getAllByRole('button', { name: 'delete' })[1]);
    fireEvent.click(screen.getAllByRole('button', { name: 'delete' })[1]);
    fireEvent.click(screen.getAllByRole('button', { name: 'delete' })[1]);
    fireEvent.click(screen.getAllByRole('button', { name: 'delete' })[0]);
  });

  it("not reset Controller's value during remove when Field Array name is already registered", async () => {
    function Component() {
      const { control, handleSubmit } = useForm({
        defaultValues: {
          test: [{ firstName: 'Bill', lastName: '' }],
        },
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form onSubmit={handleSubmit(noop)}>
          <ul>
            {fields.map((item, index) => {
              return (
                <li key={item.id}>
                  <Controller
                    name={`test.${index}.lastName` as const}
                    control={control}
                    render={({ field }) => <input {...field} />}
                  />
                  <button type="button" onClick={() => remove(index)}>
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => {
              append({ firstName: 'appendBill', lastName: 'appendLuo' });
            }}
          >
            append
          </button>
        </form>
      );
    }

    render(<Component />);

    fireEvent.input(screen.getAllByRole('textbox')[0], {
      target: { name: 'test[0].lastName', value: '111' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[1]);

    expect(
      (screen.getAllByRole('textbox')[0] as HTMLInputElement).value,
    ).toEqual('111');
  });

  it('drop dirty state for removed rows so a re-added row matching defaults is pristine', async () => {
    type FormValues = {
      items: { value: string }[];
    };

    const App = () => {
      const methods = useForm<FormValues>({
        defaultValues: { items: [{ value: 'x' }] },
      });
      const { fields, append, remove } = useFieldArray({
        control: methods.control,
        name: 'items',
      });
      // Track only the form-level flag (e.g. a Save button), the way most
      // apps do — per-field state below is read via getFieldState.
      const { isDirty } = useFormState({ control: methods.control });
      const fieldDirty = fields.length
        ? methods.getFieldState('items.0.value').isDirty
        : false;

      return (
        <form>
          {fields.map((field, index) => (
            <Controller
              key={field.id}
              control={methods.control}
              name={`items.${index}.value` as const}
              render={({ field: { ...rest } }) => <input {...rest} />}
            />
          ))}
          <p>{`form-dirty:${isDirty}`}</p>
          <p>{`field-dirty:${fieldDirty}`}</p>
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
          <button type="button" onClick={() => append({ value: 'x' })}>
            append
          </button>
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'changed' },
    });

    expect(screen.getByText('field-dirty:true')).toBeVisible();

    fireEvent.click(screen.getByText('remove'));
    fireEvent.click(screen.getByText('append'));

    expect(screen.getByText('form-dirty:false')).toBeVisible();
    expect(screen.getByText('field-dirty:false')).toBeVisible();
  });

  describe('with resolver', () => {
    it('invoke resolver when formState.isValid true', async () => {
      const resolver = jest.fn().mockReturnValue({});

      const { result } = renderHook(() => {
        const { formState, control } = useForm({
          mode: VALIDATION_MODE.onChange,
          resolver,
          defaultValues: {
            test: [{ value: 'test' }],
          },
        });
        const { remove } = useFieldArray({ control, name: 'test' });
        return { formState, remove };
      });

      result.current.formState.isValid;

      await act(async () => {
        result.current.remove(0);
      });

      expect(resolver).toHaveBeenCalledWith(
        {
          test: [],
        },
        undefined,
        { criteriaMode: undefined, fields: {}, names: [] },
      );
    });

    it('not invoke resolver when formState.isValid false', () => {
      const resolver = jest.fn().mockReturnValue({});

      const { result } = renderHook(() => {
        const { formState, control } = useForm({
          mode: VALIDATION_MODE.onChange,
          resolver,
          defaultValues: {
            test: [{ value: 'test' }],
          },
        });
        const { remove } = useFieldArray({ control, name: 'test' });
        return { formState, remove };
      });

      act(() => {
        result.current.remove(0);
      });

      expect(resolver).toHaveBeenCalled();
    });

    it('remove the first index correctly', async () => {
      let output: unknown;

      type FormValues = {
        test: {
          firstName: string;
          lastName: string;
        }[];
      };

      const Component = () => {
        const { control, handleSubmit, register } = useForm<FormValues>({
          defaultValues: {
            test: [
              {
                firstName: 'test',
                lastName: 'test',
              },
              {
                firstName: 'test1',
                lastName: 'test1',
              },
            ],
          },
        });
        const { fields, remove } = useFieldArray({
          control,
          name: 'test',
        });

        const onSubmit = (data: FormValues) => (output = data);

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            {fields.map((field, index) => {
              return (
                <div key={field.id}>
                  <input {...register(`test.${index}.firstName` as const)} />
                  <Controller
                    name={`test.${index}.lastName` as const}
                    control={control}
                    render={() => <div />}
                  />
                  <button
                    type={'button'}
                    onClick={() => {
                      remove(index);
                    }}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
            <button>Submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() =>
        expect(output).toEqual({
          test: [
            {
              firstName: 'test',
              lastName: 'test',
            },
            {
              firstName: 'test1',
              lastName: 'test1',
            },
          ],
        }),
      );

      fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() =>
        expect(output).toEqual({
          test: [
            {
              firstName: 'test1',
              lastName: 'test1',
            },
          ],
        }),
      );
    });

    it('always place array root validation error under root key after remove', async () => {
      const arrayRootError = {
        type: 'min',
        message: 'Need at least 1 item',
      };

      const resolver = jest.fn().mockImplementation((values) => {
        if (!values.test?.length) {
          return { values: {}, errors: { test: arrayRootError } };
        }
        return { values, errors: {} };
      });

      const { result } = renderHook(() => {
        const { control, formState } = useForm({
          mode: VALIDATION_MODE.onChange,
          resolver,
          defaultValues: { test: [{ value: 'a' }] },
        });
        const { remove } = useFieldArray({ control, name: 'test' });
        return { formState, remove };
      });

      result.current.formState.errors;

      await act(async () => {
        result.current.remove(0);
      });

      await waitFor(() => {
        const errors = result.current.formState.errors as Record<string, any>;
        expect(errors.test?.root).toEqual(
          expect.objectContaining({
            type: 'min',
            message: 'Need at least 1 item',
          }),
        );
        expect(errors.test?.type).toBeUndefined();
        expect(errors.test?.message).toBeUndefined();
      });
    });
  });

  it('remove correct value with async reset', async () => {
    let output = {};

    function App() {
      const { handleSubmit, control, reset } = useForm({
        defaultValues: {
          test: [
            {
              title: '',
              description: '',
            },
            {
              title: '',
              description: '',
            },
          ],
        },
      });
      const { fields, remove } = useFieldArray({
        name: 'test',
        control,
      });

      React.useEffect(() => {
        setTimeout(() => {
          reset({
            test: [
              {
                title: 'title1',
                description: 'description1',
              },
              {
                title: 'title2',
                description: 'description2',
              },
            ],
          });
        }, 2000);
      }, [reset]);

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          {fields.map((field, index) => (
            <div
              key={field.id}
              style={{ display: 'flex', alignItems: 'center' }}
            >
              <Controller
                name={`test.${index}.title`}
                control={control}
                render={({ field }) => <input {...field} />}
              />
              <button type="button" onClick={() => remove(index)}>
                remove
              </button>
            </div>
          ))}
          <button type="submit">submit</button>
        </form>
      );
    }

    render(<App />);

    act(() => {
      jest.advanceTimersByTime(2000);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[1]);

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(output).toEqual({
        test: [{ title: 'title1', description: 'description1' }],
      }),
    );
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
          test: [
            { id: '1234', test: 'data' },
            { id: '4567', test: 'data1' },
          ],
        },
      });

      const { fields, remove } = useFieldArray({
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
              remove(0);
            }}
          >
            remove
          </button>
          <button>submit</button>
          <p>{JSON.stringify(data)}</p>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(
      await screen.findByText('{"test":[{"id":"4567","test":"data1"}]}'),
    ).toBeVisible();
  });

  it('not omit keyName when provided and defaultValue is empty', async () => {
    type FormValues = {
      test: {
        test: string;
        id: string;
      }[];
    };
    let k = 0;

    const App = () => {
      const [data, setData] = React.useState<FormValues>();
      const { control, register, handleSubmit } = useForm<FormValues>();

      const { fields, append, remove } = useFieldArray({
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
              remove(0);
            }}
          >
            remove
          </button>

          <button
            type={'button'}
            onClick={() => {
              append({
                id: 'whatever' + k,
                test: '1234' + k,
              });
              k = 1;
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

    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(
      await screen.findByText('{"test":[{"id":"whatever1","test":"12341"}]}'),
    ).toBeVisible();
  });

  it('not leave empty objects in watched values when removing from field array with values prop', async () => {
    type FormValues = {
      items: { name: string; text: string }[];
    };

    const onUpdate = jest.fn();

    function App() {
      const [model, setModel] = React.useState<FormValues>({ items: [] });

      const {
        formState: { isValid, isDirty },
        control,
        watch,
      } = useForm<FormValues>({
        mode: 'onChange',
        defaultValues: { items: [] },
        values: model,
      });

      const { fields, append, remove } = useFieldArray({
        control,
        name: 'items',
      });

      const watchedValues = watch();

      React.useEffect(() => {
        if (isValid && isDirty) {
          onUpdate(watchedValues);
          setModel(watchedValues);
        }
      }, [watchedValues, isValid, isDirty]);

      return (
        <form>
          {fields.map((item, index) => (
            <div key={item.id}>
              <Controller
                control={control}
                name={`items.${index}.name`}
                rules={{ required: true }}
                render={({ field }) => (
                  <input data-testid={`name-${index}`} {...field} />
                )}
              />
              <Controller
                control={control}
                name={`items.${index}.text`}
                rules={{ required: true }}
                render={({ field }) => (
                  <input data-testid={`text-${index}`} {...field} />
                )}
              />
              <button type="button" onClick={() => remove(index)}>
                remove {index}
              </button>
            </div>
          ))}
          <button type="button" onClick={() => append({ name: '', text: '' })}>
            add
          </button>
          <p data-testid="fields-count">{fields.length}</p>
        </form>
      );
    }

    render(<App />);

    // Add first item
    fireEvent.click(screen.getByRole('button', { name: 'add' }));
    expect(screen.getByTestId('fields-count')).toHaveTextContent('1');

    // Fill first item
    fireEvent.change(screen.getByTestId('name-0'), {
      target: { value: 'foo' },
    });
    fireEvent.change(screen.getByTestId('text-0'), {
      target: { value: 'bar' },
    });

    // Add second item
    fireEvent.click(screen.getByRole('button', { name: 'add' }));
    expect(screen.getByTestId('fields-count')).toHaveTextContent('2');

    // Fill second item
    fireEvent.change(screen.getByTestId('name-1'), {
      target: { value: 'baz' },
    });
    fireEvent.change(screen.getByTestId('text-1'), {
      target: { value: 'qux' },
    });

    // Clear the mock so we can check post-remove calls
    onUpdate.mockClear();

    // Remove first item
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'remove 0' }));
    });

    expect(screen.getByTestId('fields-count')).toHaveTextContent('1');

    // Every call to onUpdate should have exactly 1 item
    for (const call of onUpdate.mock.calls) {
      const watchedVal = call[0] as FormValues;
      expect(watchedVal.items).toHaveLength(1);
      expect(watchedVal.items[0].name).toBeDefined();
      expect(watchedVal.items[0].text).toBeDefined();
    }
  });

  it('not re-insert removed items when using values prop with keepDirtyValues', async () => {
    type FormValues = {
      test: { value?: string }[];
    };

    function App() {
      const [record, setRecord] = React.useState<FormValues>({
        test: [{ value: 'foo' }],
      });
      const { register, handleSubmit, control } = useForm<FormValues>({
        values: record,
        resetOptions: { keepDirtyValues: true },
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form onSubmit={handleSubmit((data) => setRecord(data))}>
          {fields.map((field, index) => (
            <div key={field.id}>
              <input {...register(`test.${index}.value`)} />
              <button type="button" onClick={() => remove(index)}>
                remove
              </button>
            </div>
          ))}
          <button type="button" onClick={() => append({})}>
            append
          </button>
          <button type="submit">submit</button>
          <p data-testid="fields-count">{fields.length}</p>
        </form>
      );
    }

    render(<App />);

    // Initial state: 1 field
    expect(screen.getByTestId('fields-count')).toHaveTextContent('1');

    // Step 1: Append and fill
    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    expect(screen.getByTestId('fields-count')).toHaveTextContent('2');

    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[1], { target: { value: 'bar' } });

    // Step 2: Submit
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    });
    expect(screen.getByTestId('fields-count')).toHaveTextContent('2');

    // Step 3: Delete the appended element
    fireEvent.click(screen.getAllByRole('button', { name: 'remove' })[1]);
    expect(screen.getByTestId('fields-count')).toHaveTextContent('1');

    // Step 4: Submit
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    });
    expect(screen.getByTestId('fields-count')).toHaveTextContent('1');

    // Step 5: Delete the only element left
    fireEvent.click(screen.getByRole('button', { name: 'remove' }));
    expect(screen.getByTestId('fields-count')).toHaveTextContent('0');

    // Step 6: Submit
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));
    });
    expect(screen.getByTestId('fields-count')).toHaveTextContent('0');

    // Step 7: Append - should add exactly ONE element
    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    expect(screen.getByTestId('fields-count')).toHaveTextContent('1');
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
  });

  it('not resize nested arrays when index-keyed children render the pre-remove arrangement', async () => {
    type NestedFormValues = {
      steps: { approvers: { value: string }[] }[];
    };

    let getValues: () => NestedFormValues = () => ({ steps: [] });

    const Step = ({
      index,
      control,
    }: {
      index: number;
      control: Control<NestedFormValues>;
    }) => {
      const step = useWatch({ control, name: `steps.${index}` as const });

      return (
        <div>
          {(step?.approvers ?? []).map((_: unknown, j: number) => (
            <Controller
              key={j}
              control={control}
              name={`steps.${index}.approvers.${j}.value` as const}
              render={({ field }) => <input {...field} />}
            />
          ))}
        </div>
      );
    };

    const App = () => {
      const methods = useForm<NestedFormValues>({
        defaultValues: {
          steps: [
            { approvers: [{ value: 'a1' }] },
            { approvers: [{ value: 'b1' }, { value: 'b2' }] },
            { approvers: [{ value: 'c1' }] },
          ],
        },
      });
      getValues = methods.getValues;
      const { fields, remove } = useFieldArray({
        control: methods.control,
        name: 'steps',
      });

      return (
        <div>
          {fields.map((_, i) => (
            <Step key={i} index={i} control={methods.control} />
          ))}
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));
    await act(async () => {});

    expect(
      getValues().steps.map((step) => (step.approvers ?? []).length),
    ).toEqual([2, 1]);
  });

  it('not resurrect removed items when the list itself renders from useWatch', async () => {
    type NestedFormValues = {
      steps: { approvers: { value: string }[] }[];
    };

    let getValues: () => NestedFormValues = () => ({ steps: [] });

    const Step = ({
      index,
      control,
    }: {
      index: number;
      control: Control<NestedFormValues>;
    }) => {
      const step = useWatch({ control, name: `steps.${index}` as const });

      return (
        <div>
          {(step?.approvers ?? []).map((_: unknown, j: number) => (
            <Controller
              key={j}
              control={control}
              name={`steps.${index}.approvers.${j}.value` as const}
              render={({ field }) => <input {...field} />}
            />
          ))}
        </div>
      );
    };

    const App = () => {
      const methods = useForm<NestedFormValues>({
        defaultValues: {
          steps: [
            { approvers: [{ value: 'a1' }] },
            { approvers: [{ value: 'b1' }, { value: 'b2' }] },
            { approvers: [{ value: 'c1' }] },
          ],
        },
      });
      getValues = methods.getValues;
      const { remove } = useFieldArray({
        control: methods.control,
        name: 'steps',
      });
      const steps = useWatch({ control: methods.control, name: 'steps' }) || [];

      return (
        <div>
          {steps.map((_, i) => (
            <Step key={i} index={i} control={methods.control} />
          ))}
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));
    await act(async () => {});

    expect(
      getValues().steps.map((step) => (step.approvers ?? []).length),
    ).toEqual([2, 1]);
  });

  it('treat a controlled field staged at a vacated index as the stale arrangement', async () => {
    type FormValues = { test: { value: string }[] };

    let getValues: () => unknown = () => ({});

    const StagedInput = ({ control }: { control: Control<FormValues> }) => {
      const { field } = useController({
        control,
        name: 'test.2.value',
        defaultValue: 'replacement',
      });
      return <input {...field} />;
    };

    const App = () => {
      const methods = useForm<FormValues>({
        defaultValues: {
          test: [{ value: 't0' }, { value: 't1' }, { value: 't2' }],
        },
      });
      getValues = methods.getValues;
      const { fields, remove } = useFieldArray({
        control: methods.control,
        name: 'test',
      });
      const [staged, setStaged] = React.useState(false);

      return (
        <div>
          {fields.map((field, i) => (
            <Controller
              key={field.id}
              control={methods.control}
              name={`test.${i}.value` as const}
              render={({ field }) => <input {...field} />}
            />
          ))}
          {staged && <StagedInput control={methods.control} />}
          <button
            type="button"
            onClick={() => {
              remove(2);
              setStaged(true);
            }}
          >
            remove
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'remove' }));
    await act(async () => {});

    expect(getValues()).toEqual({
      test: [{ value: 't0' }, { value: 't1' }],
    });
  });

  // `errors` and `dirtyFields` are re-indexed by _setFieldArray whether or not
  // anything is subscribed to them, but `touchedFields` was gated behind
  // _isTracked('touchedFields'). Touched flags are recorded on blur regardless
  // of subscription, and getFieldState() reads them, so an unsubscribed form
  // ended up reporting the touched flag against the wrong row after remove().
  describe('touched fields re-indexing', () => {
    const Component = ({ subscribe }: { subscribe: boolean }) => {
      const { register, control, getFieldState, formState } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
      });
      const { fields, remove } = useFieldArray({ control, name: 'test' });

      if (subscribe) {
        void formState.touchedFields;
      }

      return (
        <div>
          {fields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.${i}.value` as const)}
              placeholder={`test-${i}`}
            />
          ))}
          <button type="button" onClick={() => remove(0)}>
            remove
          </button>
          <p>{`touched0:${
            getFieldState('test.0.value').isTouched ? 'yes' : 'no'
          }`}</p>
        </div>
      );
    };

    const touchSecondRowThenRemoveFirst = async () => {
      await act(async () => {
        fireEvent.blur(screen.getByPlaceholderText('test-1'), {
          target: { value: 'b' },
        });
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'remove' }));
      });
    };

    it('move the touched flag onto the remaining row when subscribed', async () => {
      render(<Component subscribe={true} />);

      await touchSecondRowThenRemoveFirst();

      expect(screen.getByText(/^touched0:/).textContent).toEqual(
        'touched0:yes',
      );
    });

    it('move the touched flag onto the remaining row when not subscribed', async () => {
      render(<Component subscribe={false} />);

      await touchSecondRowThenRemoveFirst();

      expect(screen.getByText(/^touched0:/).textContent).toEqual(
        'touched0:yes',
      );
    });
  });

  it.each([{ indexes: [0, -1] }, { indexes: [-1, 2, 0] }])(
    'resolve $indexes against the original rows before removing them',
    ({ indexes }) => {
      const { result } = renderHook(() => {
        const form = useForm({
          defaultValues: {
            test: [{ value: 'a' }, { value: 'b' }, { value: 'c' }],
          },
        });
        return useFieldArray({ control: form.control, name: 'test' });
      });
      const middle = result.current.fields[1];
      const original = [...indexes];

      act(() => result.current.remove(indexes));

      expect(result.current.fields).toEqual([middle]);
      expect(indexes).toEqual(original);
    },
  );

  it('moves resolver row errors alongside an array root error', async () => {
    const { result } = renderHook(() => {
      const form = useForm({
        defaultValues: {
          test: [{ value: 'a' }, { value: '' }, { value: 'c' }],
        },
        resolver: () => ({
          values: {},
          errors: {
            test: {
              1: { value: { type: 'required' } },
              root: { type: 'minLength' },
            },
          },
        }),
      });
      const array = useFieldArray({ control: form.control, name: 'test' });

      return { form, array };
    });
    const { form, array } = result.current;
    await act(async () => {
      await form.trigger();
    });

    act(() => array.swap(1, 2));
    expect(form.getFieldState('test.1.value').error).toBeUndefined();
    expect(form.getFieldState('test.2.value').error?.type).toBe('required');

    act(() => array.remove(0));
    expect(form.getFieldState('test.1.value').error?.type).toBe('required');
    expect(form.getFieldState('test.2.value').error).toBeUndefined();
    expect(form.getFieldState('test').error?.root?.type).toBe('minLength');
  });

  it.each(['root only', 'root with row'])(
    'keeps the remaining row error when revalidation returns %s',
    async (shape) => {
      const root = { type: 'minLength', message: 'At least four items' };
      const row = { value: { type: 'required' } };
      const { result } = renderHook(() => {
        const form = useForm({
          defaultValues: {
            test: [{ value: 'a' }, { value: '' }, { value: 'c' }],
          },
          mode: 'onChange',
          resolver: (data) => ({
            values: {},
            errors: {
              test:
                data.test.length === 3
                  ? { 1: row, root }
                  : shape === 'root only'
                    ? root
                    : { 0: row, ...root },
            },
          }),
        });
        const { remove } = useFieldArray({
          control: form.control,
          name: 'test',
        });

        return { form, remove };
      });
      const { form, remove } = result.current;
      await act(async () => {
        await form.trigger();
      });

      await act(async () => remove(0));

      expect(form.getFieldState('test.0.value').error).toEqual(row.value);
      expect(form.getFieldState('test.1.value').error).toBeUndefined();
      expect(form.getFieldState('test').error).toEqual({ 0: row, root });
    },
  );

  it('keep errors and touched state on earlier rows when removing the last row', () => {
    const { result } = renderHook(() => {
      const form = useForm({
        defaultValues: { test: [{ value: 'a' }, { value: 'b' }] },
      });
      const { remove } = useFieldArray({ control: form.control, name: 'test' });
      return { form, remove };
    });
    const { form, remove } = result.current;
    act(() => {
      form.setValue('test.0.value', 'a', { shouldTouch: true });
      form.setError('test.0.value', { type: 'required' });
    });
    act(() => remove(-1));

    expect(form.getFieldState('test.0.value')).toMatchObject({
      error: { type: 'required' },
      isTouched: true,
    });
    expect(form.getValues('test')).toEqual([{ value: 'a' }]);
  });

  it('ignore duplicated indexes and keep the passed indexes unchanged', () => {
    const { result } = renderHook(() => {
      const form = useForm<{ test: { value: string }[] }>({
        defaultValues: {
          test: [
            { value: 'a' },
            { value: 'b' },
            { value: 'c' },
            { value: 'd' },
          ],
        },
      });
      const fieldArray = useFieldArray({ control: form.control, name: 'test' });

      return { form, fieldArray };
    });
    const indexes = [3, 1, 1];

    act(() => result.current.fieldArray.remove(indexes));

    expect(indexes).toEqual([3, 1, 1]);
    expect(result.current.form.getValues()).toEqual({
      test: [{ value: 'a' }, { value: 'c' }],
    });
  });

  describe('with rules on the field array', () => {
    type FormValues = { items: { value: string }[] };

    const Row = React.memo(function Row({
      index,
      register,
    }: {
      index: number;
      register: UseFormRegister<FormValues>;
    }) {
      return (
        <input {...register(`items.${index}.value`, { required: true })} />
      );
    });

    it('keep validating the remaining rows when they do not re-render', async () => {
      const onSubmit = jest.fn();

      const App = () => {
        const { register, control, handleSubmit } = useForm<FormValues>({
          defaultValues: { items: [{ value: '' }, { value: 'b' }] },
        });
        const { fields, remove } = useFieldArray({
          control,
          name: 'items',
          rules: { minLength: 1 },
        });

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            {fields.map((field, index) => (
              <Row key={field.id} index={index} register={register} />
            ))}
            <button type="button" onClick={() => remove(1)}>
              remove
            </button>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'remove' }));

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it.each([
      { label: 'without rules', outerRules: undefined },
      { label: 'with rules', outerRules: { minLength: 1 } },
    ])(
      'not validate the nested field arrays of a removed row when the outer array is $label',
      async ({ outerRules }) => {
        type CartValues = {
          cart: { name: string; variants: { size: string }[] }[];
        };

        const Variants = ({
          control,
          index,
        }: {
          control: Control<CartValues>;
          index: number;
        }) => {
          useFieldArray({
            control,
            name: `cart.${index}.variants`,
            rules: {
              validate: (variants) => !!variants?.length || 'add a variant',
            },
          });

          return null;
        };

        const onSubmit = jest.fn();
        let isValid = false;

        const App = () => {
          const { control, handleSubmit, formState } = useForm<CartValues>({
            mode: 'onChange',
            defaultValues: {
              cart: [
                { name: 'a', variants: [{ size: 's' }] },
                { name: 'b', variants: [{ size: 'm' }] },
                { name: 'c', variants: [{ size: 'l' }] },
              ],
            },
          });
          const { fields, remove } = useFieldArray({
            control,
            name: 'cart',
            rules: outerRules,
          });
          isValid = formState.isValid;

          return (
            <form onSubmit={handleSubmit(onSubmit)}>
              {fields.map((field, index) => (
                <Variants key={field.id} control={control} index={index} />
              ))}
              <button type="button" onClick={() => remove(2)}>
                remove
              </button>
              <button>submit</button>
            </form>
          );
        };

        render(<App />);

        fireEvent.click(screen.getByRole('button', { name: 'remove' }));

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        expect(onSubmit).toHaveBeenCalledTimes(1);
        expect(isValid).toBe(true);
      },
    );
  });
});
