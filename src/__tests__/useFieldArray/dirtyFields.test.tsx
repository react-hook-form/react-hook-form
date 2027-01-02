import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';

let i = 0;

jest.mock('../../logic/generateId', () => () => String(i++));

describe('useFieldArray dirtyFields isolation', () => {
  beforeEach(() => {
    i = 0;
  });

  it('only mark items dirty when only items field array is appended', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        items: { value: string }[];
      }>({
        defaultValues: {
          name: 'John',
          age: 30,
          items: [],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'items',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} />
          <input {...register('age')} />
          {fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => append({ value: 'new' })}>
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/ }));

    await waitFor(() => {
      expect(dirtyResult).toEqual({
        items: [{ value: true }],
      });
      expect(dirtyResult).not.toHaveProperty('name');
      expect(dirtyResult).not.toHaveProperty('age');
    });
  });

  it('keep dirtyFields per row when the field array has rules', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        items: { value: string }[];
      }>({
        defaultValues: {
          items: [{ value: 'a' }],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'items',
        rules: { required: true },
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          {fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => append({ value: 'new' })}>
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/ }));

    await waitFor(() => {
      expect(dirtyResult).toEqual({
        items: [undefined, { value: true }],
      });
    });
  });

  it('mark both name and items dirty when both are modified', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        items: { value: string }[];
      }>({
        defaultValues: {
          name: 'John',
          age: 30,
          items: [],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'items',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} />
          <input {...register('age')} />
          {fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => append({ value: 'new' })}>
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.input(screen.getAllByRole('textbox')[0], {
      target: { value: 'Bob' },
    });

    fireEvent.click(screen.getByRole('button', { name: /append/ }));

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('name', true);
      expect(dirtyResult).toHaveProperty('items');
      expect(dirtyResult).not.toHaveProperty('age');
    });
  });

  it('only mark items_copy dirty when only items_copy is appended (multiple field arrays)', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        items: { value: string }[];
        items_copy: { value: string; value2: string }[];
      }>({
        defaultValues: {
          name: 'John',
          age: 30,
          items: [],
          items_copy: [],
        },
      });
      const itemsArray = useFieldArray({ control, name: 'items' });
      const itemsCopyArray = useFieldArray({ control, name: 'items_copy' });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} />
          <input {...register('age')} />
          {itemsArray.fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          {itemsCopyArray.fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`items_copy.${i}.value` as const)} />
              <input {...register(`items_copy.${i}.value2` as const)} />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              itemsCopyArray.append({ value: 'new', value2: 'new2' })
            }
          >
            appendCopy
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /appendCopy/ }));

    await waitFor(() => {
      expect(dirtyResult).toEqual({
        items_copy: [{ value: true, value2: true }],
      });
      expect(dirtyResult).not.toHaveProperty('name');
      expect(dirtyResult).not.toHaveProperty('age');
      expect(dirtyResult).not.toHaveProperty('items');
    });
  });

  it('mark both field arrays dirty when both are appended', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        items: { value: string }[];
        items_copy: { value: string; value2: string }[];
      }>({
        defaultValues: {
          name: 'John',
          age: 30,
          items: [],
          items_copy: [],
        },
      });
      const itemsArray = useFieldArray({ control, name: 'items' });
      const itemsCopyArray = useFieldArray({ control, name: 'items_copy' });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} />
          <input {...register('age')} />
          {itemsArray.fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          {itemsCopyArray.fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`items_copy.${i}.value` as const)} />
              <input {...register(`items_copy.${i}.value2` as const)} />
            </div>
          ))}
          <button
            type="button"
            onClick={() => itemsArray.append({ value: 'item1' })}
          >
            appendItems
          </button>
          <button
            type="button"
            onClick={() =>
              itemsCopyArray.append({ value: 'copy1', value2: 'copy2' })
            }
          >
            appendCopy
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /appendItems/ }));
    fireEvent.click(screen.getByRole('button', { name: /appendCopy/ }));

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('items');
      expect(dirtyResult).toHaveProperty('items_copy');
      expect(dirtyResult).not.toHaveProperty('name');
      expect(dirtyResult).not.toHaveProperty('age');
    });
  });

  it('mark name and items_copy dirty when both are modified, leaving age and items clean', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        items: { value: string }[];
        items_copy: { value: string; value2: string }[];
      }>({
        defaultValues: {
          name: 'John',
          age: 30,
          items: [],
          items_copy: [],
        },
      });
      const itemsArray = useFieldArray({ control, name: 'items' });
      const itemsCopyArray = useFieldArray({ control, name: 'items_copy' });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} data-testid="name" />
          <input {...register('age')} />
          {itemsArray.fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          {itemsCopyArray.fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`items_copy.${i}.value` as const)} />
              <input {...register(`items_copy.${i}.value2` as const)} />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              itemsCopyArray.append({ value: 'copy1', value2: 'copy2' })
            }
          >
            appendCopy
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.input(screen.getByTestId('name'), {
      target: { value: 'Alice' },
    });

    fireEvent.click(screen.getByRole('button', { name: /appendCopy/ }));

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('name', true);
      expect(dirtyResult).toHaveProperty('items_copy');
      expect(dirtyResult).not.toHaveProperty('age');
      expect(dirtyResult).not.toHaveProperty('items');
    });
  });

  it('not mark unrelated fields dirty with nested field array path', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        nonusservices: {
          VATFiling_list: { id: string; value: string }[];
        };
      }>({
        defaultValues: {
          name: 'John Doe',
          age: 30,
          nonusservices: {
            VATFiling_list: [{ id: '1', value: 'Item 1' }],
          },
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'nonusservices.VATFiling_list',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} />
          <input {...register('age')} />
          {fields.map((field, i) => (
            <div key={field.id}>
              <input
                {...register(`nonusservices.VATFiling_list.${i}.id` as const)}
              />
              <input
                {...register(
                  `nonusservices.VATFiling_list.${i}.value` as const,
                )}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => append({ id: '2', value: 'Item 2' })}
          >
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /append/ }));

    await waitFor(() => {
      expect(dirtyResult).not.toHaveProperty('name');
      expect(dirtyResult).not.toHaveProperty('age');
      expect(dirtyResult).toHaveProperty('nonusservices');
    });
  });

  it('not mark unrelated fields dirty after remove operation', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        title: string;
        description: string;
        tags: { label: string }[];
      }>({
        defaultValues: {
          title: 'My Post',
          description: 'Some description',
          tags: [{ label: 'react' }, { label: 'typescript' }],
        },
      });
      const { fields, remove } = useFieldArray({
        control,
        name: 'tags',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('title')} />
          <input {...register('description')} />
          {fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`tags.${i}.label` as const)} />
              <button type="button" onClick={() => remove(i)}>
                remove{i}
              </button>
            </div>
          ))}
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /remove0/ }));

    await waitFor(() => {
      expect(dirtyResult).not.toHaveProperty('title');
      expect(dirtyResult).not.toHaveProperty('description');
      expect(dirtyResult).toHaveProperty('tags');
    });
  });

  it('preserve name dirty state after append then remove reverts array', async () => {
    let dirtyResult = {};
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
          items: [{ value: 'original' }],
        },
      });
      const { fields, append, remove } = useFieldArray({
        control,
        name: 'items',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} data-testid="name" />
          {fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          <button type="button" onClick={() => append({ value: 'new' })}>
            append
          </button>
          <button type="button" onClick={() => remove(fields.length - 1)}>
            removeLast
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.input(screen.getByTestId('name'), {
      target: { value: 'Changed' },
    });

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('name', true);
    });

    fireEvent.click(screen.getByRole('button', { name: /append/ }));

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('name', true);
      expect(dirtyResult).toHaveProperty('items');
    });

    fireEvent.click(screen.getByRole('button', { name: /removeLast/ }));

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('name', true);
    });
  });

  it('not pollute unrelated fields after multiple appends', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        email: string;
        phone: string;
        addresses: { street: string; city: string }[];
      }>({
        defaultValues: {
          email: 'john@example.com',
          phone: '123-456',
          addresses: [],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'addresses',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('email')} />
          <input {...register('phone')} />
          {fields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`addresses.${i}.street` as const)} />
              <input {...register(`addresses.${i}.city` as const)} />
            </div>
          ))}
          <button
            type="button"
            onClick={() => append({ street: '', city: '' })}
          >
            addAddress
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /addAddress/ }));
    fireEvent.click(screen.getByRole('button', { name: /addAddress/ }));
    fireEvent.click(screen.getByRole('button', { name: /addAddress/ }));

    await waitFor(() => {
      expect(dirtyResult).not.toHaveProperty('email');
      expect(dirtyResult).not.toHaveProperty('phone');
      expect(dirtyResult).toHaveProperty('addresses');
      expect((dirtyResult as any).addresses).toHaveLength(3);
    });
  });

  it('isolate dirty state in large forms with many fields', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        firstName: string;
        lastName: string;
        email: string;
        phone: string;
        company: string;
        todos: { task: string }[];
      }>({
        defaultValues: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@test.com',
          phone: '555-1234',
          company: 'Acme',
          todos: [],
        },
      });
      const { fields, append } = useFieldArray({
        control,
        name: 'todos',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('firstName')} />
          <input {...register('lastName')} />
          <input {...register('email')} />
          <input {...register('phone')} />
          <input {...register('company')} />
          {fields.map((field, i) => (
            <input key={field.id} {...register(`todos.${i}.task` as const)} />
          ))}
          <button type="button" onClick={() => append({ task: 'New todo' })}>
            addTodo
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /addTodo/ }));

    await waitFor(() => {
      expect(dirtyResult).not.toHaveProperty('firstName');
      expect(dirtyResult).not.toHaveProperty('lastName');
      expect(dirtyResult).not.toHaveProperty('email');
      expect(dirtyResult).not.toHaveProperty('phone');
      expect(dirtyResult).not.toHaveProperty('company');
      expect(dirtyResult).toHaveProperty('todos');
    });
  });

  it('only update root branch when nested useFieldArray with indexed name is appended', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{
        title: string;
        test: {
          firstName: string;
          lastName: string;
          keyValue: { name: string }[];
        }[];
      }>({
        defaultValues: {
          title: 'My Form',
          test: [
            {
              firstName: 'Bill',
              lastName: 'Luo',
              keyValue: [{ name: '1a' }],
            },
          ],
        },
      });
      const { fields: testFields } = useFieldArray({
        control,
        name: 'test',
      });
      const {
        fields: keyValueFields,
        append,
        remove,
      } = useFieldArray({
        control,
        name: 'test.0.keyValue',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('title')} />
          {testFields.map((field, i) => (
            <div key={field.id}>
              <input {...register(`test.${i}.firstName` as const)} />
              <input {...register(`test.${i}.lastName` as const)} />
            </div>
          ))}
          {keyValueFields.map((field, i) => (
            <input
              key={field.id}
              {...register(`test.0.keyValue.${i}.name` as const)}
            />
          ))}
          <button type="button" onClick={() => append({ name: 'new' })}>
            nestAppend
          </button>
          <button
            type="button"
            onClick={() => remove(keyValueFields.length - 1)}
          >
            nestRemove
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /nestAppend/ }));

    await waitFor(() => {
      expect(dirtyResult).not.toHaveProperty('title');
      expect(dirtyResult).toHaveProperty('test');
      const testArray = (dirtyResult as any).test;
      expect(testArray[0]).toHaveProperty('keyValue');
      expect(testArray[0].keyValue).toEqual([undefined, { name: true }]);
    });

    fireEvent.click(screen.getByRole('button', { name: /nestRemove/ }));

    await waitFor(() => {
      expect(dirtyResult).not.toHaveProperty('title');
    });
  });

  it('not mark unrelated fields dirty when using setValue with shouldDirty on a field array', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        setValue,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        items: { value: string }[];
      }>({
        defaultValues: {
          name: 'John',
          age: 30,
          items: [],
        },
      });
      const { fields } = useFieldArray({
        control,
        name: 'items',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} />
          <input {...register('age')} />
          {fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          <button
            type="button"
            onClick={() =>
              setValue('items', [{ value: 'new' }], { shouldDirty: true })
            }
          >
            setItems
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /setItems/ }));

    await waitFor(() => {
      expect(dirtyResult).toEqual({
        items: [{ value: true }],
      });
      expect(dirtyResult).not.toHaveProperty('name');
      expect(dirtyResult).not.toHaveProperty('age');
    });
  });

  it('preserve other dirty fields when using setValue with shouldDirty on a field array', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        setValue,
        formState: { dirtyFields },
      } = useForm<{
        name: string;
        age: number;
        items: { value: string }[];
      }>({
        defaultValues: {
          name: 'John',
          age: 30,
          items: [],
        },
      });
      const { fields } = useFieldArray({
        control,
        name: 'items',
      });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input {...register('name')} data-testid="name" />
          <input {...register('age')} />
          {fields.map((field, i) => (
            <input key={field.id} {...register(`items.${i}.value` as const)} />
          ))}
          <button
            type="button"
            onClick={() =>
              setValue('items', [{ value: 'new' }], { shouldDirty: true })
            }
          >
            setItems
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.input(screen.getByTestId('name'), {
      target: { value: 'Changed' },
    });

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('name', true);
    });

    fireEvent.click(screen.getByRole('button', { name: /setItems/ }));

    await waitFor(() => {
      expect(dirtyResult).toHaveProperty('name', true);
      expect(dirtyResult).toHaveProperty('items');
      expect(dirtyResult).not.toHaveProperty('age');
    });
  });

  it('revalidate dirty fields when dirty flag is not match field level dirty', async () => {
    function App() {
      const { register, handleSubmit, formState, setValue } = useForm({
        defaultValues: {
          firstName: '',
          lastName: '',
        },
      });

      return (
        <div>
          <form onSubmit={handleSubmit(() => {})}>
            <div>Dirty Fields:</div>
            {Object.keys(formState.dirtyFields ?? {}).map((field) => (
              <div key={field}>{field}</div>
            ))}
            <div>isDirty: {String(formState.isDirty)}</div>

            <button
              type="button"
              onClick={() =>
                setValue('firstName', 'temp', { shouldDirty: false })
              }
            >
              Set First Name
            </button>

            <input {...register('firstName')} placeholder="First Name" />
            <input {...register('lastName')} placeholder="Last Name" />

            <input type="submit" />
          </form>
        </div>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /set first name/i }));

    const lastNameInput = screen.getByPlaceholderText(/last name/i);
    fireEvent.change(lastNameInput, { target: { value: 'Doe' } });

    await waitFor(() => {
      expect(screen.getByText('lastName')).toBeInTheDocument();
    });

    fireEvent.change(lastNameInput, { target: { value: '' } });

    await waitFor(() => {
      expect(screen.queryByText('lastName')).not.toBeInTheDocument();
    });

    expect(screen.getByText(/isDirty:/i)).toHaveTextContent('true');

    await waitFor(() => {
      expect(screen.queryByText('firstName')).toBeInTheDocument();
    });
  });

  it('fill an untouched field without a default value after a row is appended', () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        reset,
        formState: { dirtyFields },
      } = useForm<{ name?: string; items: { value: string }[] }>({
        defaultValues: { items: [] },
      });
      const { fields, append } = useFieldArray({ control, name: 'items' });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input aria-label="name" {...register('name')} />
          {fields.map((field, index) => (
            <input key={field.id} {...register(`items.${index}.value`)} />
          ))}
          <button type="button" onClick={() => append({ value: 'a' })}>
            append
          </button>
          <button
            type="button"
            onClick={() =>
              reset({ name: 'server', items: [] }, { keepDirtyValues: true })
            }
          >
            reset
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    expect(dirtyResult).toEqual({ items: [{ value: true }] });

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    expect(screen.getByLabelText('name')).toHaveValue('server');
  });

  it('keep a field array with rules and no default value dirty after a row is appended', () => {
    const { result } = renderHook(() => {
      const { control, formState } = useForm<{ items: { value: string }[] }>();
      const { append } = useFieldArray({
        control,
        name: 'items',
        rules: { minLength: 1 },
      });

      return { append, dirtyFields: formState.dirtyFields };
    });

    act(() => result.current.append({ value: 'a' }));

    expect(result.current.dirtyFields).toEqual({ items: [{ value: true }] });
  });

  it.each(['validate', 'resolver'] as const)(
    'keep an appended row dirty when the async %s of another field ends',
    async (type) => {
      const { result } = renderHook(() => {
        const { register, control, formState } = useForm<{
          name: string;
          items: { value: string }[];
        }>({
          mode: 'onChange',
          defaultValues: { name: 'John', items: [] },
          ...(type === 'resolver' && {
            resolver: async (values) => ({ values, errors: {} }),
          }),
        });
        const { append } = useFieldArray({ control, name: 'items' });
        const { onChange } = register('name', {
          ...(type === 'validate' && { validate: async () => true }),
        });

        return { onChange, append, dirtyFields: formState.dirtyFields };
      });

      await act(async () => {
        const pending = result.current.onChange({
          target: { name: 'name', value: 'Jane' },
        });
        result.current.append({ value: 'new' });
        await pending;
      });

      expect(result.current.dirtyFields).toEqual({
        name: true,
        items: [{ value: true }],
      });
    },
  );

  it('mark a row appended without values dirty after the next change', async () => {
    let dirtyResult = {};
    const Component = () => {
      const {
        register,
        control,
        formState: { dirtyFields },
      } = useForm<{ name: string; items: { value?: string }[] }>({
        defaultValues: { name: 'John', items: [] },
      });
      const { fields, append } = useFieldArray({ control, name: 'items' });

      dirtyResult = dirtyFields;

      return (
        <form>
          <input aria-label="name" {...register('name')} />
          {fields.map((field, index) => (
            <input key={field.id} {...register(`items.${index}.value`)} />
          ))}
          <button type="button" onClick={() => append({})}>
            append
          </button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    fireEvent.change(screen.getByLabelText('name'), {
      target: { value: 'Jane' },
    });

    await waitFor(() =>
      expect(dirtyResult).toEqual({ name: true, items: [{ value: true }] }),
    );
  });

  describe('when values are set from above a field array that has rules', () => {
    it('keep dirtyFields per row after setValues with shouldDirty', () => {
      const { result } = renderHook(() => {
        const form = useForm<{ items: { value: string }[] }>({
          defaultValues: { items: [{ value: 'a' }, { value: 'b' }] },
        });
        form.formState.dirtyFields;
        useFieldArray({
          control: form.control,
          name: 'items',
          rules: { minLength: 1 },
        });
        return form;
      });

      act(() => {
        result.current.setValues(
          { items: [{ value: 'a' }, { value: 'changed' }] },
          { shouldDirty: true },
        );
      });

      expect(result.current.formState.dirtyFields).toEqual({
        items: [undefined, { value: true }],
      });
      expect(result.current.getFieldState('items.1.value').isDirty).toBe(true);
    });

    it('keep dirtyFields per row after setValue on the parent with shouldDirty', () => {
      const { result } = renderHook(() => {
        const form = useForm<{ group: { items: { value: string }[] } }>({
          defaultValues: { group: { items: [{ value: 'a' }, { value: 'b' }] } },
        });
        form.formState.dirtyFields;
        useFieldArray({
          control: form.control,
          name: 'group.items',
          rules: { minLength: 1 },
        });
        return form;
      });

      act(() => {
        result.current.setValue(
          'group',
          { items: [{ value: 'a' }, { value: 'changed' }] },
          { shouldDirty: true },
        );
      });

      expect(result.current.formState.dirtyFields).toEqual({
        group: { items: [undefined, { value: true }] },
      });
      expect(result.current.getFieldState('group.items.1.value').isDirty).toBe(
        true,
      );
    });
  });

  describe('when setValue targets a row that has no default value', () => {
    type FormValues = {
      items: { name: string; tags: { label: string }[] }[];
    };

    const setup = () => {
      const hook = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues: { items: [] } });
        form.formState.dirtyFields;
        const items = useFieldArray({ control: form.control, name: 'items' });
        return { ...form, items };
      });

      act(() => {
        hook.result.current.items.append({ name: 'a', tags: [] });
      });
      act(() => {
        hook.result.current.register('items.0.name');
      });

      return hook;
    };

    it.each([
      ['items.0', { name: 'b', tags: [{ label: 'new' }] }],
      ['items.0.tags.0', { label: 'new' }],
    ] as const)('mark each field dirty after setValue on %s', (name, value) => {
      const { result } = setup();

      act(() => {
        result.current.setValue(name, value as never, { shouldDirty: true });
      });

      expect(result.current.formState.dirtyFields).toEqual({
        items: [{ name: true, tags: [{ label: true }] }],
      });
      expect(result.current.getFieldState('items.0.tags.0.label').isDirty).toBe(
        true,
      );
    });

    it('keep the nested rows when reset is called with keepDirtyValues', () => {
      const { result } = setup();

      act(() => {
        result.current.setValue(
          'items.0',
          { name: 'b', tags: [{ label: 'new' }] },
          { shouldDirty: true },
        );
      });
      act(() => {
        result.current.register('items.0.tags.0.label');
      });
      act(() => {
        result.current.reset(
          { items: [{ name: 'server', tags: [{ label: 'server' }] }] },
          { keepDirtyValues: true },
        );
      });

      expect(result.current.getValues()).toEqual({
        items: [{ name: 'b', tags: [{ label: 'new' }] }],
      });
    });

    it('keep an emptied nested list when reset is called with keepDirtyValues', () => {
      const { result } = setup();

      act(() => {
        result.current.setValue('items.0.tags', [{ label: 'new' }], {
          shouldDirty: true,
        });
      });
      act(() => {
        result.current.setValue('items.0.tags', [], { shouldDirty: true });
      });

      expect(result.current.formState.dirtyFields).toEqual({
        items: [{ name: true, tags: true }],
      });

      act(() => {
        result.current.reset(
          { items: [{ name: 'server', tags: [{ label: 'server' }] }] },
          { keepDirtyValues: true },
        );
      });

      expect(result.current.getValues('items.0.tags')).toEqual([]);
    });
  });
});
