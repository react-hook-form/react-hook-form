import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { Controller } from '../../controller';
import type { Control } from '../../types';
import { useController } from '../../useController';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import noop from '../../utils/noop';

describe('useFieldArray focus', () => {
  it.each(['append', 'prepend', 'insert'] as const)(
    'keeps focus on the current input when %s receives no rows',
    (method) => {
      const App = () => {
        const { register, control } = useForm({
          defaultValues: { test: [{ value: '1' }] },
        });
        const { append, prepend, insert } = useFieldArray({
          name: 'test',
          control,
        });
        const add = {
          append: () => append([]),
          prepend: () => prepend([]),
          insert: () => insert(0, []),
        };

        return (
          <>
            <input aria-label="search" onChange={add[method]} />
            <input {...register('test.0.value')} />
          </>
        );
      };

      render(<App />);
      const search = screen.getByLabelText('search');
      search.focus();
      fireEvent.change(search, { target: { value: 'a' } });

      expect(search).toHaveFocus();
    },
  );

  it('not focus any element when shouldFocus is set to false', () => {
    const Component = () => {
      const { register, control } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: {
          test: [{ value: '1' }, { value: '2' }],
        },
      });
      const { fields, prepend, append, insert } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`test.${i}.value` as const)} />
          ))}
          <button
            type="button"
            onClick={() => prepend({ value: '' }, { shouldFocus: false })}
          >
            prepend
          </button>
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
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    fireEvent.click(screen.getByRole('button', { name: /prepend/i }));

    fireEvent.click(screen.getByRole('button', { name: /insert/i }));

    expect(document.activeElement).toEqual(document.body);
  });

  it('focus on the precise input index', () => {
    function App() {
      const { register, handleSubmit, control } = useForm({
        defaultValues: {
          test: [
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
            { value: '0' },
          ],
        },
      });
      const { fields, insert } = useFieldArray({ control, name: 'test' });

      return (
        <form onSubmit={handleSubmit(noop)}>
          {fields.map((field, index) => (
            <div key={field.id}>
              <input
                {...register(`test.${index}.value`)}
                defaultValue={field.value}
              />
              <button onClick={() => insert(1, { value: '' })}>insert</button>
            </div>
          ))}
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getAllByRole('button', { name: /insert/i })[0]);

    expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[1]);
  });

  it('focus correct field array by focus index', () => {
    const Component = () => {
      const { register, control } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: {
          test: [{ value: '1' }, { value: '2' }],
        },
      });
      const { fields, prepend, append, insert } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`test.${i}.value` as const)} />
          ))}
          <button
            type="button"
            onClick={() => prepend({ value: '' }, { focusIndex: 1 })}
          >
            prepend
          </button>
          <button
            type="button"
            onClick={() => append({ value: '' }, { focusIndex: 0 })}
          >
            append
          </button>
          <button
            type="button"
            onClick={() => insert(1, { value: '' }, { focusIndex: 0 })}
          >
            insert
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[0]);

    fireEvent.click(screen.getByRole('button', { name: /prepend/i }));

    expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[1]);

    fireEvent.click(screen.getByRole('button', { name: /insert/i }));

    expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[0]);
  });

  it('focus correct field array by focus name', () => {
    const Component = () => {
      const { register, control } = useForm<{
        test: { value: string }[];
      }>({
        defaultValues: {
          test: [{ value: '1' }, { value: '2' }],
        },
      });
      const { fields, prepend, append, insert } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`test.${i}.value` as const)} />
          ))}
          <button
            type="button"
            onClick={() =>
              prepend({ value: '' }, { focusName: 'test.1.value' })
            }
          >
            prepend
          </button>
          <button
            type="button"
            onClick={() => append({ value: '' }, { focusName: 'test.0.value' })}
          >
            append
          </button>
          <button
            type="button"
            onClick={() =>
              insert(1, { value: '' }, { focusName: 'test.0.value' })
            }
          >
            insert
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[0]);

    fireEvent.click(screen.getByRole('button', { name: /prepend/i }));

    expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[1]);

    fireEvent.click(screen.getByRole('button', { name: /insert/i }));

    expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[0]);
  });

  it('should not focus a field that only shares a name prefix with focusName', () => {
    const Component = () => {
      const { register, control } = useForm<{
        test: { emailLabel: string; email: string }[];
      }>();
      const { fields, append } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <form>
          {fields.map((field, i) => (
            <div key={field.id}>
              <input
                {...register(`test.${i}.emailLabel`)}
                aria-label={`label ${i}`}
              />
              <input
                {...register(`test.${i}.email`)}
                aria-label={`email ${i}`}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              append(
                { emailLabel: '', email: '' },
                { focusName: `test.${fields.length}.email` },
              )
            }
          >
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    expect(screen.getByLabelText('email 0')).toHaveFocus();
  });

  it('skips a disabled Controller when focusing an appended row', () => {
    const Component = () => {
      const { control } = useForm<{
        items: { sku: string; description: string }[];
      }>();
      const { fields, append } = useFieldArray({ control, name: 'items' });

      return (
        <>
          {fields.map((item, index) => (
            <div key={item.id}>
              <Controller
                control={control}
                name={`items.${index}.sku`}
                disabled
                render={({ field }) => <input {...field} />}
              />
              <Controller
                control={control}
                name={`items.${index}.description`}
                render={({ field }) => <input {...field} />}
              />
            </div>
          ))}
          <button onClick={() => append({ sku: 'A1', description: '' })}>
            append
          </button>
        </>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    expect(screen.getAllByRole('textbox')[1]).toHaveFocus();
  });

  it('focus on a checkbox input of the appended field', () => {
    const Component = () => {
      const { register, control } = useForm<{
        test: { checked: boolean }[];
      }>({
        defaultValues: {
          test: [{ checked: false }],
        },
      });
      const { fields, append } = useFieldArray({
        name: 'test',
        control,
      });

      return (
        <form>
          {fields.map((field, i) => (
            <input
              key={field.id}
              type="checkbox"
              {...register(`test.${i}.checked` as const)}
            />
          ))}
          <button type="button" onClick={() => append({ checked: false })}>
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/i }));

    expect(document.activeElement).toEqual(screen.getAllByRole('checkbox')[1]);
  });

  it('should not focus the stale ref of an unmounted field after values shrink and append', async () => {
    type FormValues = { items: { value: string }[] };

    const staleFocus = jest.fn();

    const Handle = React.forwardRef<{ focus: () => void }, { name: string }>(
      ({ name }, ref) => {
        const inputRef = React.useRef<HTMLInputElement | null>(null);

        React.useImperativeHandle(ref, () => ({
          focus: () => {
            if (!inputRef.current) {
              // an imperative handle such as MUI Select's would throw here
              staleFocus(name);
              return;
            }
            inputRef.current.focus();
          },
        }));

        return <input ref={inputRef} name={name} />;
      },
    );
    Handle.displayName = 'Handle';

    const Item = ({
      control,
      index,
    }: {
      control: Control<FormValues>;
      index: number;
    }) => {
      const { field } = useController({
        control,
        name: `items.${index}.value`,
      });
      const [ready, setReady] = React.useState(false);

      // the input is only rendered after a first effect,
      // like a select that loads its options before rendering
      React.useEffect(() => {
        setReady(true);
      }, []);

      return ready ? <Handle ref={field.ref} name={field.name} /> : null;
    };

    const Form = ({ values }: { values: FormValues }) => {
      const { control, setFocus } = useForm<FormValues>({ values });
      const { fields, append } = useFieldArray({ control, name: 'items' });

      return (
        <form>
          {fields.map((field, index) => (
            <Item key={field.id} control={control} index={index} />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button type="button" onClick={() => setFocus('items.1.value')}>
            focus
          </button>
        </form>
      );
    };

    const App = () => {
      const [values, setValues] = React.useState<FormValues>({
        items: [{ value: 'a' }, { value: 'b' }],
      });

      return (
        <>
          <Form values={values} />
          <button
            type="button"
            onClick={() => setValues({ items: [{ value: 'a' }] })}
          >
            shrink
          </button>
        </>
      );
    };

    render(<App />);

    expect(await screen.findAllByRole('textbox')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'shrink' }));

    await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'append' }));

    await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(2));

    expect(staleFocus).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'focus' }));

    await waitFor(() =>
      expect(document.activeElement).toEqual(screen.getAllByRole('textbox')[1]),
    );
    expect(staleFocus).not.toHaveBeenCalled();
  });
});
