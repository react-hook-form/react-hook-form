import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { DevTool } from '../devtools';
import { useFieldArray } from '../useFieldArray';
import { useForm } from '../useForm';
import { FormProvider } from '../useFormContext';

const App = ({ withProvider }: { withProvider?: boolean }) => {
  const methods = useForm({
    defaultValues: { firstName: 'bill', lastName: '' },
  });

  return withProvider ? (
    <FormProvider {...methods}>
      <input {...methods.register('firstName')} />
      <DevTool />
    </FormProvider>
  ) : (
    <form>
      <input {...methods.register('firstName')} />
      <input {...methods.register('lastName', { required: 'Required' })} />
      <button onClick={methods.handleSubmit(() => {})}>submit</button>
      <DevTool control={methods.control} />
    </form>
  );
};

const open = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Show dev panel' }));

describe('DevTool', () => {
  beforeEach(() => localStorage.clear());

  it('should move focus between the toggle buttons', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Show dev panel' }));

    const closeButton = screen.getByRole('button', { name: 'Close dev panel' });
    await waitFor(() => expect(document.activeElement).toBe(closeButton));

    fireEvent.click(closeButton);

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Show dev panel' }),
      ),
    );
  });

  it('should render registered fields with values and errors', async () => {
    render(<App />);
    open();

    expect(await screen.findByText('firstName')).toBeVisible();
    expect(screen.getByText('"bill"')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    expect(await screen.findByText('Required')).toBeVisible();
    expect(screen.getByText('required')).toBeVisible();
  });

  it('should keep the filter out of the surrounding form', () => {
    render(<App />);
    open();

    expect(
      screen.getByRole('searchbox', { name: 'Filter fields' }),
    ).toHaveProperty('form', null);
  });

  it('should filter fields by name', async () => {
    render(<App />);
    open();

    await screen.findByText('lastName');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter fields' }), {
      target: { value: 'first' },
    });

    expect(screen.getByText('firstName')).toBeVisible();
    expect(screen.queryByText('lastName')).not.toBeInTheDocument();
  });

  it('should read control from form context', async () => {
    render(<App withProvider />);
    open();

    expect(await screen.findByText('firstName')).toBeVisible();
  });

  it('should persist the open state', () => {
    const { unmount } = render(<App />);

    open();
    unmount();
    render(<App />);

    expect(
      screen.getByRole('button', { name: 'Close dev panel' }),
    ).toBeVisible();
  });

  it('should list fields registered and unregistered after mount', async () => {
    const Conditional = ({ control, register }: any) => {
      const [show, setShow] = React.useState(false);

      return (
        <>
          <button type="button" onClick={() => setShow(!show)}>
            toggle
          </button>
          {show && <input {...register('conditional')} />}
          <DevTool control={control} />
        </>
      );
    };

    const Form = () => {
      const { control, register } = useForm({ shouldUnregister: true });

      return (
        <>
          <DevTool control={control} placement="top-left" />
          <Conditional control={control} register={register} />
        </>
      );
    };

    render(<Form />);

    screen
      .getAllByRole('button', { name: 'Show dev panel' })
      .forEach((button) => fireEvent.click(button));
    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    await waitFor(() =>
      expect(screen.getAllByText('conditional')).toHaveLength(2),
    );

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

    await waitFor(() =>
      expect(screen.queryByText('conditional')).not.toBeInTheDocument(),
    );
  });

  it('should show the names of selected files', async () => {
    const Component = () => {
      const { register, control } = useForm();

      return (
        <form>
          <input type="file" data-testid="file" {...register('file')} />
          <DevTool control={control} />
        </form>
      );
    };

    render(<Component />);
    open();

    const files = Object.assign(Object.create(FileList.prototype), {
      0: new File(['a'], 'a.png'),
      1: new File(['b'], 'b.png'),
    });
    Object.defineProperty(files, 'length', { value: 2 });

    fireEvent.change(screen.getByTestId('file'), { target: { files } });

    expect(await screen.findByText(/"a\.png",\s+"b\.png"/)).toBeVisible();
  });

  it.each(['radio', 'checkbox'])(
    'should scroll a %s group into view',
    async (type) => {
      const scrollIntoView = jest.fn();

      const Component = () => {
        const { register, control } = useForm();

        return (
          <form>
            <input type={type} value="a" {...register('choice')} />
            <input type={type} value="b" {...register('choice')} />
            <DevTool control={control} />
          </form>
        );
      };

      render(<Component />);
      const [first] = screen.getAllByRole(type);
      first.scrollIntoView = scrollIntoView;
      open();

      fireEvent.click(
        await screen.findByRole('button', { name: 'Scroll into view' }),
      );

      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'center',
      });
    },
  );

  it('should scroll to a mounted option when the first one is unmounted', async () => {
    const scrollIntoView = jest.fn();

    const Component = () => {
      const { register, control } = useForm();
      const [showFirst, setShowFirst] = React.useState(true);

      return (
        <form>
          {showFirst && (
            <input type="radio" value="a" {...register('choice')} />
          )}
          <input type="radio" value="b" {...register('choice')} />
          <button type="button" onClick={() => setShowFirst(false)}>
            hide
          </button>
          <DevTool control={control} />
        </form>
      );
    };

    render(<Component />);
    screen.getAllByRole('radio')[1].scrollIntoView = scrollIntoView;
    open();
    fireEvent.click(screen.getByRole('button', { name: 'hide' }));

    fireEvent.click(
      await screen.findByRole('button', { name: 'Scroll into view' }),
    );

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('should throw a helpful error without control or provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<DevTool />)).toThrow(
      'DevTool requires a `control` prop or to be rendered inside <FormProvider>.',
    );
  });

  it('should not move focus when restoring an open panel', () => {
    localStorage.setItem(
      '__REACT_HOOK_FORM_DEVTOOLS__',
      JSON.stringify({ open: true }),
    );

    const onBlur = jest.fn();

    const Form = () => {
      const { control } = useForm();

      return (
        <>
          <input aria-label="name" autoFocus onBlur={onBlur} />
          <DevTool control={control} />
        </>
      );
    };

    render(<Form />);

    expect(
      screen.getByRole('button', { name: 'Close dev panel' }),
    ).toBeVisible();
    expect(document.activeElement).toBe(screen.getByLabelText('name'));
    expect(onBlur).not.toHaveBeenCalled();
  });

  it('should scope persisted settings by id', () => {
    const Form = ({ id }: { id: string }) => {
      const { control } = useForm();
      return <DevTool id={id} control={control} />;
    };

    const { rerender } = render(<Form id="a" />);
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));

    rerender(<Form id="b" />);

    expect(
      screen.getByRole('button', { name: 'Show dev panel' }),
    ).toBeVisible();
    open();
    expect(screen.getByRole('button', { name: 'Collapse all' })).toBeVisible();

    rerender(<Form id="a" />);
    expect(screen.getByRole('button', { name: 'Expand all' })).toBeVisible();
  });

  it('should reset drag state on pointer cancel', () => {
    render(<App />);

    const toggle = screen.getByRole('button', { name: 'Show dev panel' });

    fireEvent.pointerDown(toggle, { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(toggle, { clientX: 60, clientY: 60 });
    fireEvent.pointerCancel(toggle);
    fireEvent.click(toggle);

    expect(
      screen.getByRole('button', { name: 'Close dev panel' }),
    ).toBeVisible();
  });

  it('should show values changed while the panel was closed', async () => {
    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'updated' },
    });
    open();

    expect(await screen.findByText('"updated"')).toBeVisible();
  });

  describe('field array errors', () => {
    const FieldArrayApp = () => {
      const { control, handleSubmit, register, setError } = useForm<{
        items: { value: string }[];
      }>({ defaultValues: { items: [] } });
      const { append, fields } = useFieldArray({
        control,
        name: 'items',
        rules: { required: 'Add at least one item' },
      });

      return (
        <form onSubmit={handleSubmit(() => {})}>
          {fields.map((field, index) => (
            <input
              key={field.key}
              {...register(`items.${index}.value`, {
                required: 'Value is required',
              })}
            />
          ))}
          <button type="button" onClick={() => append({ value: '' })}>
            append
          </button>
          <button
            type="button"
            onClick={() => setError('items', { message: 'Set on the array' })}
          >
            setError
          </button>
          <button
            type="button"
            onClick={() =>
              setError('items', { types: { server: 'Invalid items' } })
            }
          >
            setError types
          </button>
          <button>submit</button>
          <DevTool control={control} />
        </form>
      );
    };

    it('should show the root error of a field array', async () => {
      render(<FieldArrayApp />);
      open();
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(await screen.findByText('Add at least one item')).toBeVisible();
      expect(screen.getByText('required')).toBeVisible();
    });

    it('should show the error set on the field array name', async () => {
      render(<FieldArrayApp />);
      open();
      fireEvent.click(screen.getByRole('button', { name: 'setError' }));

      expect(await screen.findByText('Set on the array')).toBeVisible();
    });

    it('should mark a field array as invalid when its error only has types', async () => {
      render(<FieldArrayApp />);
      open();
      fireEvent.click(screen.getByRole('button', { name: 'setError types' }));

      await waitFor(() =>
        expect(screen.getByText('items').closest('details')).toHaveAttribute(
          'data-error',
        ),
      );
    });

    it('should not mark a field array as invalid when only a row has an error', async () => {
      render(<FieldArrayApp />);
      open();
      fireEvent.click(screen.getByRole('button', { name: 'append' }));
      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(await screen.findByText('Value is required')).toBeVisible();
      expect(
        screen.getByText('items.0.value').closest('details'),
      ).toHaveAttribute('data-error');
      expect(screen.getByText('items').closest('details')).not.toHaveAttribute(
        'data-error',
      );
    });
  });
});
