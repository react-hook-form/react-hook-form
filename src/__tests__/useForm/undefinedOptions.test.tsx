import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { createFormControl } from '../../logic/createFormControl';
import type { UseFormProps } from '../../types';
import { useForm } from '../../useForm';

type FormValues = { test: string };

describe('useForm options passed as undefined', () => {
  const App = (props: UseFormProps<FormValues>) => {
    const {
      register,
      handleSubmit,
      formState: { errors },
    } = useForm<FormValues>(props);

    return (
      <form onSubmit={handleSubmit(() => {})}>
        <input {...register('test', { required: 'required' })} />
        {errors.test && <p role="alert">{errors.test.message}</p>}
        <button>submit</button>
      </form>
    );
  };

  it('should revalidate on change when reValidateMode is undefined', async () => {
    render(<App reValidateMode={undefined} />);

    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByRole('alert')).toHaveTextContent('required');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } });

    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
  });

  it('should focus the first error when shouldFocusError is undefined', async () => {
    render(<App shouldFocusError={undefined} />);

    fireEvent.click(screen.getByRole('button'));
    await screen.findByRole('alert');

    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('should go back to the default when an option changes to undefined', async () => {
    const { rerender } = render(<App reValidateMode="onSubmit" />);

    rerender(<App reValidateMode={undefined} />);

    fireEvent.click(screen.getByRole('button'));
    await screen.findByRole('alert');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } });

    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
  });

  it('should use the defaults for createFormControl', () => {
    const { control } = createFormControl<FormValues>({
      mode: undefined,
      reValidateMode: undefined,
      shouldFocusError: undefined,
    });

    expect(control._options).toMatchObject({
      mode: 'onSubmit',
      reValidateMode: 'onChange',
      shouldFocusError: true,
    });
  });

  it('should keep shouldFocusError false', async () => {
    render(<App shouldFocusError={false} />);

    fireEvent.click(screen.getByRole('button'));
    await screen.findByRole('alert');

    expect(screen.getByRole('textbox')).not.toHaveFocus();
  });
});
