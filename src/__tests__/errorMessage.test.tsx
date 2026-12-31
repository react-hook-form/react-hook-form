import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { ErrorMessage } from '../errorMessage';
import { useFieldArray } from '../useFieldArray';
import { useForm } from '../useForm';
import { FormProvider } from '../useFormContext';

type SimpleForm = { name: string; nested: { field: string } };

type AnyProps = Record<string, unknown>;

function renderMessage(
  name: string,
  err: { type: string; message?: string; types?: Record<string, string> },
  props: AnyProps = {},
) {
  let setErr!: ReturnType<typeof useForm>['setError'];

  const Fixture = () => {
    const { control, setError } = useForm();
    setErr = setError;
    return (
      <ErrorMessage control={control} name={name as any} {...(props as any)} />
    );
  };

  const utils = render(<Fixture />);
  act(() => setErr(name as any, err));
  return utils;
}

describe('ErrorMessage', () => {
  describe('with control prop', () => {
    it('renders nothing when field has no error', () => {
      const App = () => {
        const { register, control } = useForm<SimpleForm>();
        return (
          <form>
            <input {...register('name')} />
            <ErrorMessage control={control} name="name" data-testid="msg" />
          </form>
        );
      };

      render(<App />);
      expect(screen.queryByTestId('msg')).not.toBeInTheDocument();
    });

    it('renders error message after submit with required rule', async () => {
      const App = () => {
        const { register, control, handleSubmit } = useForm<SimpleForm>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('name', { required: 'Name is required' })} />
            <ErrorMessage control={control} name="name" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(await screen.findByText('Name is required')).toBeInTheDocument();
    });

    it('clears error message when field becomes valid', async () => {
      const App = () => {
        const { register, control, handleSubmit } = useForm<SimpleForm>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input
              {...register('name', { required: 'Name is required' })}
              placeholder="name"
            />
            <ErrorMessage control={control} name="name" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));
      expect(await screen.findByText('Name is required')).toBeInTheDocument();

      fireEvent.change(screen.getByPlaceholderText('name'), {
        target: { value: 'Alice' },
      });
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(screen.queryByText('Name is required')).not.toBeInTheDocument(),
      );
    });

    it('renders with `as` string element', async () => {
      const App = () => {
        const { register, control, handleSubmit } = useForm<SimpleForm>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('name', { required: 'Required' })} />
            <ErrorMessage control={control} name="name" as="p" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      const el = await screen.findByText('Required');
      expect(el.tagName).toBe('P');
    });

    it('renders via render prop', async () => {
      const App = () => {
        const { register, control, handleSubmit } = useForm<SimpleForm>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('name', { required: 'Required' })} />
            <ErrorMessage
              control={control}
              name="name"
              render={({ message }) => (
                <span data-testid="custom">{message}</span>
              )}
            />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      const el = await screen.findByTestId('custom');
      expect(el).toHaveTextContent('Required');
    });

    it('handles nested field names', async () => {
      const App = () => {
        const { register, control, handleSubmit } = useForm<SimpleForm>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input
              {...register('nested.field', { required: 'Nested required' })}
            />
            <ErrorMessage control={control} name="nested.field" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(await screen.findByText('Nested required')).toBeInTheDocument();
    });

    it('does not re-render parent when only errors change', async () => {
      let parentRenders = 0;

      const ErrorDisplay = ({
        control,
      }: {
        control: ReturnType<typeof useForm<SimpleForm>>['control'];
      }) => <ErrorMessage control={control} name="name" />;

      const App = () => {
        const { register, control, handleSubmit } = useForm<SimpleForm>();
        parentRenders++;
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('name', { required: 'Required' })} />
            <ErrorDisplay control={control} />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      const rendersBefore = parentRenders;
      fireEvent.click(screen.getByRole('button'));
      await screen.findByText('Required');
      expect(parentRenders).toBe(rendersBefore);
    });
  });

  describe('with FormProvider context', () => {
    it('reads errors from context without control prop', async () => {
      const Child = () => <ErrorMessage name="name" />;

      const App = () => {
        const methods = useForm<SimpleForm>();
        return (
          <FormProvider {...methods}>
            <form onSubmit={methods.handleSubmit(() => {})}>
              <input
                {...methods.register('name', { required: 'Context error' })}
              />
              <Child />
              <button type="submit">Submit</button>
            </form>
          </FormProvider>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(await screen.findByText('Context error')).toBeInTheDocument();
    });
  });

  describe('root errors', () => {
    it('renders root-level errors set via setError', async () => {
      const App = () => {
        const { control, setError } = useForm<SimpleForm>();
        return (
          <form>
            <ErrorMessage control={control} name="root" />
            <button
              type="button"
              onClick={() =>
                setError('root', { message: 'Something went wrong' })
              }
            >
              Trigger
            </button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Something went wrong'),
      ).toBeInTheDocument();
    });
  });

  describe('form-level validation errors', () => {
    it.each(['form', 'form.name'] as const)(
      'renders the error at %s',
      async (name) => {
        const App = () => {
          const { control, register, handleSubmit } = useForm<SimpleForm>({
            validate: () =>
              name === 'form'
                ? 'Invalid form'
                : { name: { message: 'Invalid form' } },
          });
          return (
            <form onSubmit={handleSubmit(() => {})}>
              <input {...register('name')} />
              <ErrorMessage control={control} name={name} />
              <button type="submit">Submit</button>
            </form>
          );
        };

        render(<App />);
        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

        expect(await screen.findByText('Invalid form')).toBeInTheDocument();
      },
    );
  });

  describe('field array errors', () => {
    type ArrayForm = { items: { value: string }[] };

    it('renders the `useFieldArray` rules error for the array name', async () => {
      const App = () => {
        const { control, handleSubmit } = useForm<ArrayForm>({
          defaultValues: { items: [] },
        });
        useFieldArray({
          control,
          name: 'items',
          rules: { required: 'Add at least one item' },
        });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage control={control} name="items" as="p" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Add at least one item'),
      ).toBeInTheDocument();
    });

    it('renders the field array rules error at its explicit root path', async () => {
      const App = () => {
        const { control, handleSubmit } = useForm<ArrayForm>({
          defaultValues: { items: [] },
        });
        useFieldArray({
          control,
          name: 'items',
          rules: { required: 'Add at least one item' },
        });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage control={control} name="items.root" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Add at least one item'),
      ).toBeInTheDocument();
    });

    it('renders a resolver error for the array name', async () => {
      const App = () => {
        const { control, handleSubmit } = useForm<ArrayForm>({
          defaultValues: { items: [] },
          resolver: async () => ({
            values: {},
            errors: {
              items: {
                root: { type: 'min', message: 'Add at least one item' },
              },
            },
          }),
        });
        useFieldArray({ control, name: 'items' });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage control={control} name="items" as="p" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Add at least one item'),
      ).toBeInTheDocument();
    });

    it('prefers a message set on the array name over the root error', async () => {
      const App = () => {
        const { control, handleSubmit, setError } = useForm<ArrayForm>({
          defaultValues: { items: [] },
        });
        useFieldArray({
          control,
          name: 'items',
          rules: { required: 'Add at least one item' },
        });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage control={control} name="items" as="p" />
            <button type="submit">Submit</button>
            <button
              type="button"
              onClick={() => setError('items', { message: 'Server rejected' })}
            >
              Reject
            </button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      await screen.findByText('Add at least one item');
      fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
      expect(await screen.findByText('Server rejected')).toBeInTheDocument();
      expect(
        screen.queryByText('Add at least one item'),
      ).not.toBeInTheDocument();
    });

    it('prefers `types` set on the array name over the root error', async () => {
      const App = () => {
        const { control, handleSubmit, setError } = useForm<ArrayForm>({
          defaultValues: { items: [] },
        });
        useFieldArray({
          control,
          name: 'items',
          rules: { required: 'Add at least one item' },
        });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage
              control={control}
              name="items"
              render={({ message, messages }) => (
                <p>{messages ? messages.server : message}</p>
              )}
            />
            <button type="submit">Submit</button>
            <button
              type="button"
              onClick={() =>
                setError('items', { types: { server: 'Server rejected' } })
              }
            >
              Reject
            </button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      await screen.findByText('Add at least one item');
      fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
      expect(await screen.findByText('Server rejected')).toBeInTheDocument();
    });

    it('renders the array error from context without control prop', async () => {
      const Items = () => {
        useFieldArray<ArrayForm>({
          name: 'items',
          rules: { required: 'Add at least one item' },
        });
        return <ErrorMessage<ArrayForm> name="items" as="p" />;
      };

      const App = () => {
        const methods = useForm<ArrayForm>({ defaultValues: { items: [] } });
        return (
          <FormProvider {...methods}>
            <form onSubmit={methods.handleSubmit(() => {})}>
              <Items />
              <button type="submit">Submit</button>
            </form>
          </FormProvider>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Add at least one item'),
      ).toBeInTheDocument();
    });

    it('renders a resolver error from context without control prop', async () => {
      const Items = () => {
        useFieldArray<ArrayForm>({ name: 'items' });
        return <ErrorMessage<ArrayForm> name="items" as="p" />;
      };

      const App = () => {
        const methods = useForm<ArrayForm>({
          defaultValues: { items: [] },
          resolver: async () => ({
            values: {},
            errors: {
              items: {
                root: { type: 'min', message: 'Add at least one item' },
              },
            },
          }),
        });
        return (
          <FormProvider {...methods}>
            <form onSubmit={methods.handleSubmit(() => {})}>
              <Items />
              <button type="submit">Submit</button>
            </form>
          </FormProvider>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Add at least one item'),
      ).toBeInTheDocument();
    });

    it('renders the error of a nested field array', async () => {
      type NestedForm = { groups: { items: { value: string }[] }[] };

      const App = () => {
        const { control, handleSubmit } = useForm<NestedForm>({
          defaultValues: { groups: [{ items: [] }] },
        });
        useFieldArray({ control, name: 'groups' });
        useFieldArray({
          control,
          name: 'groups.0.items',
          rules: { required: 'Add at least one item' },
        });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage control={control} name="groups.0.items" as="p" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Add at least one item'),
      ).toBeInTheDocument();
    });

    it('renders the array error with a selected control', async () => {
      type OrderForm = { order: ArrayForm };

      const App = () => {
        const { handleSubmit, select } = useForm<OrderForm>({
          defaultValues: { order: { items: [] } },
        });
        const { control } = select('order');
        useFieldArray({
          control,
          name: 'items',
          rules: { required: 'Add at least one item' },
        });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage control={control} name="items" as="p" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(
        await screen.findByText('Add at least one item'),
      ).toBeInTheDocument();
    });

    it('keeps the array error after reset with `keepErrors`', async () => {
      const App = () => {
        const { control, handleSubmit, reset } = useForm<ArrayForm>({
          defaultValues: { items: [] },
        });
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <ErrorMessage control={control} name="items" as="p" />
            <Items control={control} />
            <button type="submit">Submit</button>
            <button
              type="button"
              onClick={() => reset(undefined, { keepErrors: true })}
            >
              Reset
            </button>
          </form>
        );
      };

      const Items = ({
        control,
      }: {
        control: ReturnType<typeof useForm<ArrayForm>>['control'];
      }) => {
        useFieldArray({
          control,
          name: 'items',
          rules: { required: 'Add at least one item' },
        });
        return null;
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      await screen.findByText('Add at least one item');
      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
      expect(screen.getByText('Add at least one item')).toBeInTheDocument();
    });

    it('does not throw when the root message is not a string', () => {
      const App = () => {
        const { control, setError } = useForm<ArrayForm>({
          defaultValues: { items: [] },
        });
        useFieldArray({ control, name: 'items' });
        return (
          <form>
            <div data-testid="message">
              <ErrorMessage control={control} name="items" />
            </div>
            <button
              type="button"
              onClick={() =>
                setError('items.root.message' as 'items', {
                  type: 'custom',
                  message: 'Child error',
                })
              }
            >
              Reject
            </button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(screen.getByTestId('message')).toBeEmptyDOMElement();
    });
  });

  describe('nested object with a `root` field', () => {
    it('does not render the error of a registered `root` field', async () => {
      const App = () => {
        const {
          register,
          control,
          handleSubmit,
          formState: { errors },
        } = useForm<{ profile: { root: string } }>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('profile.root', { required: 'Required' })} />
            <div data-testid="message">
              <ErrorMessage control={control} name="profile" />
            </div>
            <p>{errors.profile && 'Invalid'}</p>
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      await screen.findByText('Invalid');
      expect(screen.getByTestId('message')).toBeEmptyDOMElement();
    });

    it('does not throw for the error of a registered `root.message` field', async () => {
      const App = () => {
        const {
          register,
          control,
          handleSubmit,
          formState: { errors },
        } = useForm<{ profile: { root: { message: string } } }>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input
              {...register('profile.root.message', { required: 'Required' })}
            />
            <div data-testid="message">
              <ErrorMessage control={control} name="profile" />
            </div>
            <p>{errors.profile && 'Invalid'}</p>
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      await screen.findByText('Invalid');
      expect(screen.getByTestId('message')).toBeEmptyDOMElement();
    });
  });

  describe('names with only child errors', () => {
    it('does not call render for a parent object', async () => {
      const renderMessage = jest.fn(() => <p>message</p>);
      const App = () => {
        const {
          register,
          control,
          handleSubmit,
          formState: { errors },
        } = useForm<{ user: { firstName: string } }>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('user.firstName', { required: 'Required' })} />
            <ErrorMessage
              control={control}
              name="user"
              render={renderMessage}
            />
            <span>{errors.user && 'Invalid'}</span>
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      await screen.findByText('Invalid');
      expect(renderMessage).not.toHaveBeenCalled();
    });

    it.each(['firstName', 'type', 'message', 'types'] as const)(
      'does not render an empty `as` element for a parent object whose child field is named `%s`',
      async (child) => {
        const App = () => {
          const {
            register,
            control,
            handleSubmit,
            formState: { errors },
          } = useForm<{ user: Record<typeof child, string> }>();
          return (
            <form onSubmit={handleSubmit(() => {})}>
              <input {...register(`user.${child}`, { required: 'Required' })} />
              <ErrorMessage control={control} name="user" as="p" />
              <span>{errors.user && 'Invalid'}</span>
              <button type="submit">Submit</button>
            </form>
          );
        };

        const { container } = render(<App />);
        fireEvent.click(screen.getByRole('button'));
        await screen.findByText('Invalid');
        expect(container.querySelector('p')).toBeNull();
      },
    );

    it('renders the error of a child field named `type`', async () => {
      const App = () => {
        const { register, control, handleSubmit } = useForm<{
          user: { type: string };
        }>();
        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input {...register('user.type', { required: 'Required' })} />
            <ErrorMessage control={control} name="user.type" as="p" />
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect((await screen.findByText('Required')).tagName).toBe('P');
    });

    it('does not render an empty `as` element for `root` when only `root.server` is set', () => {
      const App = () => {
        const { control, setError } = useForm<SimpleForm>();
        return (
          <form>
            <ErrorMessage control={control} name="root" as="p" />
            <ErrorMessage control={control} name="root.server" as="span" />
            <button
              type="button"
              onClick={() =>
                setError('root.server', { message: 'Server error' })
              }
            >
              Trigger
            </button>
          </form>
        );
      };

      const { container } = render(<App />);
      fireEvent.click(screen.getByRole('button'));
      expect(screen.getByText('Server error').tagName).toBe('SPAN');
      expect(container.querySelector('p')).toBeNull();
    });
  });

  describe('message values', () => {
    it('passes a non-string message to render', () => {
      const onRender = jest.fn(() => <span />);
      const App = () => {
        const { control, setError } = useForm<SimpleForm>();

        React.useEffect(() => {
          setError('name', {
            type: 'custom',
            message: { key: 'required' } as unknown as string,
          });
        }, [setError]);

        return <ErrorMessage control={control} name="name" render={onRender} />;
      };

      render(<App />);

      expect(onRender).toHaveBeenLastCalledWith({
        message: { key: 'required' },
        messages: undefined,
      });
    });

    it('calls render for an error with a numeric type and no message', () => {
      const App = () => {
        const { control, setError } = useForm<SimpleForm>();

        React.useEffect(() => {
          setError('root.server', { type: 500 as unknown as string });
        }, [setError]);

        return (
          <ErrorMessage
            control={control}
            name="root.server"
            render={() => <p>Server error</p>}
          />
        );
      };

      render(<App />);

      expect(screen.getByText('Server error')).toBeVisible();
    });

    it('renders nothing for an empty name when the errors object is not an error', () => {
      const App = () => {
        const { control, setError } = useForm<SimpleForm>();

        React.useEffect(() => {
          setError('name', { type: 'custom', message: 'error' });
        }, [setError]);

        return (
          <div data-testid="message">
            <ErrorMessage control={control} name="" as="p" />
          </div>
        );
      };

      render(<App />);

      expect(screen.getByTestId('message')).toBeEmptyDOMElement();
    });

    it('renders nothing for an empty name on an object selection', () => {
      const App = () => {
        const form = useForm<SimpleForm>();

        React.useEffect(() => {
          form.setError('nested.field', { type: 'custom', message: 'error' });
        }, [form]);

        return (
          <div data-testid="message">
            <ErrorMessage
              control={form.select('nested').control}
              name=""
              as="p"
            />
          </div>
        );
      };

      render(<App />);

      expect(screen.getByTestId('message')).toBeEmptyDOMElement();
    });
  });

  describe('snapshot: prop matrix', () => {
    it('render correctly with no errors', () => {
      const Fixture = () => {
        const { control } = useForm();
        return <ErrorMessage control={control} name={'test' as any} />;
      };
      const { asFragment } = render(<Fixture />);
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with flat errors', () => {
      const { asFragment } = renderMessage('flat', {
        type: 'flat',
        message: 'flat',
      });
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with flat errors and as with string', () => {
      const { asFragment } = renderMessage(
        'flat',
        { type: 'flat', message: 'flat' },
        { as: 'span' },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with flat errors and as with element and render', () => {
      const { asFragment } = renderMessage(
        'flat',
        { type: 'flat', message: 'flat' },
        { render: ({ message }: { message: string }) => message },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with flat errors and as with component', () => {
      function CustErrComp({ children }: { children: React.ReactNode }) {
        return <div>{children}</div>;
      }
      const { asFragment } = renderMessage(
        'flat',
        { type: 'flat', message: 'flat' },
        { as: CustErrComp },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with flat errors and as with component and render', () => {
      function CustErrComp({ children }: { children: React.ReactNode }) {
        return <div>{children}</div>;
      }
      const { asFragment } = renderMessage(
        'flat',
        { type: 'flat', message: 'flat' },
        {
          as: CustErrComp,
          render: ({ message }: { message: string }) => message,
        },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with flat multiple errors and render', () => {
      const { asFragment } = renderMessage(
        'flat',
        {
          type: 'flat',
          message: 'flat',
          types: { flat1: 'flat1', flat2: 'flat2', flat3: 'flat3' },
        },
        {
          render: ({
            messages,
          }: {
            messages?: Record<string, string | boolean>;
          }) =>
            messages &&
            Object.entries(messages).map(([type, message]) => (
              <span key={type}>{message}</span>
            )),
        },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with flat multiple errors and as with element and render', () => {
      const { asFragment } = renderMessage(
        'flat',
        {
          type: 'flat',
          message: 'flat',
          types: { flat1: 'flat1', flat2: 'flat2', flat3: 'flat3' },
        },
        {
          render: ({
            messages,
          }: {
            messages?: Record<string, string | boolean>;
          }) =>
            messages &&
            Object.entries(messages).map(([type, message]) => (
              <span key={type}>{message}</span>
            )),
        },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested errors object', () => {
      const { asFragment } = renderMessage('nested.object', {
        type: 'object',
        message: 'object',
      });
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested errors object and as with string', () => {
      const { asFragment } = renderMessage(
        'nested.object',
        { type: 'object', message: 'object' },
        { as: 'span' },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested errors and as with element and render', () => {
      const { asFragment } = renderMessage(
        'nested.object',
        { type: 'object', message: 'object' },
        { render: ({ message }: { message: string }) => message },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested multiple errors and render', () => {
      const { asFragment } = renderMessage(
        'nested.object',
        {
          type: 'object',
          message: 'object',
          types: { object1: 'object1', object2: 'object2', object3: 'object3' },
        },
        {
          render: ({
            messages,
          }: {
            messages?: Record<string, string | boolean>;
          }) =>
            messages &&
            Object.entries(messages).map(([type, message]) => (
              <span key={type}>{message}</span>
            )),
        },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested multiple errors and as with element and render', () => {
      const { asFragment } = renderMessage(
        'nested.object',
        {
          type: 'object',
          message: 'object',
          types: { object1: 'object1', object2: 'object2', object3: 'object3' },
        },
        {
          render: ({
            messages,
          }: {
            messages?: Record<string, string | boolean>;
          }) =>
            messages &&
            Object.entries(messages).map(([type, message]) => (
              <span key={type}>{message}</span>
            )),
        },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested errors array', () => {
      const { asFragment } = renderMessage('nested.0.array', {
        type: 'array',
        message: 'array',
      });
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested errors array and as with string', () => {
      const { asFragment } = renderMessage(
        'nested.0.array',
        { type: 'array', message: 'array' },
        { as: 'span' },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested errors array and as with element and render', () => {
      const { asFragment } = renderMessage(
        'nested.0.array',
        { type: 'array', message: 'array' },
        { render: ({ message }: { message: string }) => message },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested multiple errors array and render', () => {
      const { asFragment } = renderMessage(
        'nested.0.array',
        {
          type: 'array',
          message: 'array',
          types: { array1: 'array1', array2: 'array2', array3: 'array3' },
        },
        {
          render: ({
            messages,
          }: {
            messages?: Record<string, string | boolean>;
          }) =>
            messages &&
            Object.entries(messages).map(([type, message]) => (
              <span key={type}>{message}</span>
            )),
        },
      );
      expect(asFragment()).toMatchSnapshot();
    });

    it('render correctly with nested multiple errors array and as with element and render', () => {
      const { asFragment } = renderMessage(
        'nested.0.array',
        {
          type: 'array',
          message: 'array',
          types: { array1: 'array1', array2: 'array2', array3: 'array3' },
        },
        {
          render: ({
            messages,
          }: {
            messages?: Record<string, string | boolean>;
          }) =>
            messages &&
            Object.entries(messages).map(([type, message]) => (
              <span key={type}>{message}</span>
            )),
        },
      );
      expect(asFragment()).toMatchSnapshot();
    });
  });
});
