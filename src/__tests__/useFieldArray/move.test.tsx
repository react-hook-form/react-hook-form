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
import type { Control, UseFormGetValues } from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { useWatch } from '../../useWatch';
import noop from '../../utils/noop';

let mockId = 0;

jest.mock('../../logic/generateId', () => () => String(mockId++));

describe('move', () => {
  beforeEach(() => {
    mockId = 0;
  });

  it.each(['isDirty', 'dirtyFields'])(
    'should move dirtyFields into pointed position when formState.%s is defined',
    () => {
      const { result } = renderHook(() => {
        const { formState, control } = useForm({
          defaultValues: { test: [{ value: '1' }] },
        });
        const methods = useFieldArray({
          control,
          name: 'test',
        });
        return {
          formState,
          ...methods,
        };
      });

      result.current.formState.isDirty;
      result.current.formState.dirtyFields;

      act(() => {
        result.current.append({ value: '2' });
      });

      act(() => {
        result.current.append({ value: '3' });
      });

      act(() => {
        result.current.move(0, 1);
      });

      expect(result.current.formState.isDirty).toBeTruthy();
      expect(result.current.formState.dirtyFields).toEqual({
        test: [{ value: true }, { value: true }, { value: true }],
      });
    },
  );

  it.each([
    { from: -1, to: 0, order: ['c', 'a', 'b'] },
    { from: 0, to: -1, order: ['b', 'a', 'c'] },
  ])(
    'keep sparse row state aligned after move($from, $to)',
    ({ from, to, order }) => {
      const { result } = renderHook(() => {
        const form = useForm({
          defaultValues: {
            test: [{ value: 'a' }, { value: 'b' }, { value: 'c' }],
          },
        });
        const { move } = useFieldArray({ control: form.control, name: 'test' });
        return { form, move };
      });
      const { form, move } = result.current;

      act(() => {
        form.setValue('test.0.value', 'a', { shouldTouch: true });
        form.setError('test.0.value', { type: 'server' });
      });
      act(() => move(from, to));

      expect(form.getValues('test').map((row) => row.value)).toEqual(order);
      expect(form.getFieldState('test.1.value')).toMatchObject({
        error: { type: 'server' },
        isTouched: true,
      });
      expect(form.getFieldState('test.0.value')).toMatchObject({
        invalid: false,
        isTouched: false,
      });
    },
  );

  it('move errors', async () => {
    let errors: any;
    const Component = () => {
      const { register, handleSubmit, control, ...rest } = useForm({
        defaultValues: { test: [{ value: 'test' }] },
      });
      const { fields, append, move } = useFieldArray({
        control,
        name: 'test',
      });
      errors = rest.formState.errors;

      return (
        <form onSubmit={handleSubmit(noop)}>
          {fields.map((field, i) => (
            <input
              key={field.key}
              {...register(`test.${i}.value` as const, { required: true })}
            />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button type="button" onClick={() => move(0, 1)}>
            move
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.click(screen.getByRole('button', { name: /submit/i }));

    await waitFor(() => expect(errors.test[0]).toBeUndefined());
    expect(errors.test[1]).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /move/i }));

    expect(errors.test[0]).toBeDefined();
    expect(errors.test[1]).toBeUndefined();
  });

  it('move touched fields', async () => {
    let touched: any;
    const Component = () => {
      const { register, formState, control } = useForm({
        defaultValues: { test: [{ value: 'test' }] },
      });
      const { fields, append, move } = useFieldArray({
        control,
        name: 'test',
      });

      touched = formState.touchedFields;

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.key} {...register(`test.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button type="button" onClick={() => move(0, 1)}>
            move
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.blur(screen.getAllByRole('textbox')[0]);

    fireEvent.click(screen.getByRole('button', { name: /move/i }));

    expect(touched).toEqual({
      test: [undefined, { value: true }],
    });
  });

  it('trigger reRender when user is watching the all field array', () => {
    const watched: any[] = [];
    const Component = () => {
      const { register, watch, control } = useForm({
        defaultValues: {
          test: [{ value: '1' }, { value: '2' }],
        },
      });
      const { fields, move } = useFieldArray({
        control,
        name: 'test',
      });
      watched.push(watch());

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.key} {...register(`test.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => move(0, 1)}>
            move
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'move' }));

    expect(watched).toEqual([
      { test: [{ value: '1' }, { value: '2' }] }, // first render
      { test: [{ value: '1' }, { value: '2' }] }, // render inside useEffect in useFieldArray
      { test: [{ value: '2' }, { value: '1' }] }, // render inside move method
      { test: [{ value: '2' }, { value: '1' }] }, // render inside useEffect in useFieldArray
    ]);
  });

  it('populate all fields with default values', () => {
    let getValues: any;
    const Component = () => {
      const {
        register,
        control,
        getValues: tempGetValues,
      } = useForm({
        defaultValues: {
          test: [{ value: '1' }, { value: '2' }],
        },
      });
      const { fields } = useFieldArray({
        control,
        name: 'test',
      });
      getValues = tempGetValues;

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.key} {...register(`test.${i}.value` as const)} />
          ))}
        </form>
      );
    };

    render(<Component />);

    expect(getValues()).toEqual({ test: [{ value: '1' }, { value: '2' }] });
  });

  it('return watched value with watch API', async () => {
    const renderedItems: any = [];
    const Component = () => {
      const { watch, register, control } = useForm<{
        test: {
          value: string;
        }[];
      }>();
      const { fields, append, move } = useFieldArray({
        name: 'test',
        control,
      });
      const watched = watch('test');
      const isMoved = React.useRef(false);
      if (isMoved.current) {
        renderedItems.push(watched);
      }

      return (
        <div>
          {fields.map((field, i) => (
            <div key={field.key}>
              <input {...register(`test.${i}.value` as const)} />
            </div>
          ))}
          <button onClick={() => append({ value: '' })}>append</button>
          <button
            onClick={() => {
              move(0, 1);
              isMoved.current = true;
            }}
          >
            move
          </button>
        </div>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));
    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    const inputs = screen.getAllByRole('textbox');

    fireEvent.change(inputs[0], {
      target: { name: 'test[0].value', value: '111' },
    });
    fireEvent.change(inputs[1], {
      target: { name: 'test[1].value', value: '222' },
    });

    fireEvent.click(screen.getByRole('button', { name: /move/i }));

    await waitFor(() =>
      expect(renderedItems).toEqual([
        [{ value: '222' }, { value: '111' }],
        [{ value: '222' }, { value: '111' }],
      ]),
    );
  });

  describe('with resolver', () => {
    it('invoke resolver when formState.isValid true', async () => {
      const resolver = jest.fn().mockReturnValue({});

      const { result } = renderHook(() => {
        const { formState, control } = useForm({
          mode: VALIDATION_MODE.onChange,
          resolver,
          defaultValues: {
            test: [{ value: '1' }, { value: '2' }],
          },
        });
        const { move } = useFieldArray({ control, name: 'test' });
        return { formState, move };
      });

      result.current.formState.isValid;

      await act(async () => {
        result.current.move(0, 1);
      });

      expect(resolver).toHaveBeenCalledWith(
        {
          test: [{ value: '2' }, { value: '1' }],
        },
        undefined,
        {
          criteriaMode: undefined,
          signal: expect.any(AbortSignal),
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
          defaultValues: {
            test: [{ value: '1' }, { value: '2' }],
          },
        });
        const { move } = useFieldArray({ control, name: 'test' });
        return { formState, move };
      });

      act(() => {
        result.current.move(0, 1);
      });

      expect(resolver).toHaveBeenCalled();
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
          test: [
            { id: '1234', test: 'data' },
            { id: '4567', test: 'data1' },
          ],
        },
      });

      const { fields, move } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form onSubmit={handleSubmit(setData)}>
          {fields.map((field, index) => {
            return (
              <input key={field.key} {...register(`test.${index}.test`)} />
            );
          })}
          <button
            type={'button'}
            onClick={() => {
              move(0, 1);
            }}
          >
            move
          </button>
          <button>submit</button>
          <p>{JSON.stringify(data)}</p>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'move' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(
      await screen.findByText(
        '{"test":[{"id":"4567","test":"data1"},{"id":"1234","test":"data"}]}',
      ),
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

      const { fields, append, move } = useFieldArray({
        control,
        name: 'test',
      });

      return (
        <form onSubmit={handleSubmit(setData)}>
          {fields.map((field, index) => {
            return (
              <input key={field.key} {...register(`test.${index}.test`)} />
            );
          })}
          <button
            type={'button'}
            onClick={() => {
              move(0, 1);
            }}
          >
            move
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

    fireEvent.click(screen.getByRole('button', { name: 'move' }));

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(
      await screen.findByText(
        '{"test":[{"id":"whatever1","test":"12341"},{"id":"whatever0","test":"12340"}]}',
      ),
    ).toBeVisible();
  });

  describe('when a render still holds the pre-move arrangement', () => {
    type NestedFormValues = {
      steps: { approvers: { value: string }[] }[];
    };

    const nestedDefaultValues: NestedFormValues = {
      steps: [
        { approvers: [{ value: 'a1' }] },
        { approvers: [{ value: 'b1' }, { value: 'b2' }] },
        { approvers: [{ value: 'c1' }] },
      ],
    };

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
              render={({ field, fieldState }) => (
                <span>
                  <input {...field} />
                  {fieldState.error ? 'err' : ''}
                </span>
              )}
            />
          ))}
        </div>
      );
    };

    it('not materialize a vacated path when a leaf re-renders before the move commits', async () => {
      let getValues: UseFormGetValues<NestedFormValues> = () => ({}) as never;

      const App = () => {
        const methods = useForm<NestedFormValues>({
          defaultValues: nestedDefaultValues,
        });
        getValues = methods.getValues;
        const { fields, move } = useFieldArray({
          control: methods.control,
          name: 'steps',
        });

        return (
          <div>
            {fields.map((field, i) => (
              <Step key={field.key} index={i} control={methods.control} />
            ))}
            <button
              type="button"
              onClick={() => {
                React.startTransition(() => move(1, 2));
                methods.setError('steps', { type: 'server', message: 'x' });
              }}
            >
              move
            </button>
          </div>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));
      await act(async () => {});

      expect(
        getValues().steps.map((step) => (step.approvers ?? []).length),
      ).toEqual([1, 1, 2]);
    });

    it('keep guarding the moved array when another array acts in the same handler', async () => {
      type TwoArrayValues = NestedFormValues & { others: { value: string }[] };

      let getValues: UseFormGetValues<TwoArrayValues> = () => ({}) as never;

      const App = () => {
        const methods = useForm<TwoArrayValues>({
          defaultValues: { ...nestedDefaultValues, others: [{ value: 'o1' }] },
        });
        getValues = methods.getValues;
        const { fields, move } = useFieldArray({
          control: methods.control,
          name: 'steps',
        });
        const { append } = useFieldArray({
          control: methods.control,
          name: 'others',
        });

        return (
          <div>
            {fields.map((_, i) => (
              <Step
                key={i}
                index={i}
                control={
                  methods.control as unknown as Control<NestedFormValues>
                }
              />
            ))}
            <button
              type="button"
              onClick={() => {
                move(1, 2);
                append({ value: 'o2' });
              }}
            >
              move
            </button>
          </div>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));
      await act(async () => {});

      expect(
        getValues().steps.map((step) => (step.approvers ?? []).length),
      ).toEqual([1, 1, 2]);
      expect(getValues().others).toEqual([{ value: 'o1' }, { value: 'o2' }]);
    });

    it('not resize nested arrays when index-keyed children render the pre-move arrangement', async () => {
      let getValues: UseFormGetValues<NestedFormValues> = () => ({}) as never;

      const App = () => {
        const methods = useForm<NestedFormValues>({
          defaultValues: nestedDefaultValues,
        });
        getValues = methods.getValues;
        const { fields, move } = useFieldArray({
          control: methods.control,
          name: 'steps',
        });

        return (
          <div>
            {fields.map((_, i) => (
              <Step key={i} index={i} control={methods.control} />
            ))}
            <button type="button" onClick={() => move(1, 2)}>
              move
            </button>
          </div>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));
      await act(async () => {});

      expect(
        getValues().steps.map((step) => (step.approvers ?? []).length),
      ).toEqual([1, 1, 2]);
    });
  });
});
