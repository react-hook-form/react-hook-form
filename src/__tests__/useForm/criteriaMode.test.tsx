import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useForm } from '../../useForm';

describe('criteriaMode', () => {
  it('update the message of a rule named ref when the first error stays the same', async () => {
    const App = () => {
      const { register, formState } = useForm<{ test: string }>({
        criteriaMode: 'all',
        mode: 'onChange',
      });

      return (
        <>
          <input
            {...register('test', {
              validate: {
                type: () => 'invalid',
                ref: (value) => `Invalid ${value}`,
              },
            })}
          />
          <span>{formState.errors.test?.types?.ref}</span>
        </>
      );
    };

    render(<App />);
    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: 'a' } });
    expect(await screen.findByText('Invalid a')).toBeVisible();
    fireEvent.change(input, { target: { value: 'b' } });
    expect(await screen.findByText('Invalid b')).toBeVisible();
  });

  it('update validate message arrays on change when collecting all criteria', async () => {
    const validate = (value: string) =>
      [
        value.length < 3 && 'too short',
        !/\d/.test(value) && 'needs a digit',
      ].filter((message): message is string => !!message);

    const App = () => {
      const { register, formState } = useForm<{ test: string }>({
        criteriaMode: 'all',
        mode: 'onChange',
      });
      const error = formState.errors.test;
      const messages = error?.types?.validate;

      return (
        <>
          <input {...register('test', { validate })} />
          {error && (
            <span role="alert">
              {Array.isArray(messages) && messages.join(', ')}
            </span>
          )}
        </>
      );
    };

    render(<App />);
    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: 'a' } });
    expect(await screen.findByText('too short, needs a digit')).toBeVisible();

    fireEvent.change(input, { target: { value: 'a1' } });
    expect(await screen.findByText('too short')).toBeVisible();

    fireEvent.change(input, { target: { value: 'ab1' } });
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it.each(['function', 'object'])(
    'updates displayed messages when the validate %s reuses an array',
    async (kind) => {
      const messages: string[] = [];
      const rule = (value: string) => {
        messages.length = 0;
        messages.push(`${value} is invalid`);
        return messages;
      };
      const validate = kind === 'function' ? rule : { custom: rule };

      const App = () => {
        const { register, formState } = useForm<{ test: string }>({
          criteriaMode: 'all',
          mode: 'onChange',
        });
        const error = formState.errors.test;
        const displayed = error?.types?.[error.type];

        return (
          <>
            <input {...register('test', { validate })} />
            {Array.isArray(displayed) && (
              <span role="alert">{displayed.join(', ')}</span>
            )}
          </>
        );
      };

      render(<App />);
      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: 'a' } });
      expect(await screen.findByText('a is invalid')).toBeVisible();

      fireEvent.change(input, { target: { value: 'b' } });
      expect(await screen.findByText('b is invalid')).toBeVisible();
    },
  );

  it('report every error after switching criteriaMode to all at runtime', async () => {
    let types: string[] = [];
    let message: unknown = undefined;

    const App = ({ criteriaMode }: { criteriaMode: 'firstError' | 'all' }) => {
      const { register, formState, trigger } = useForm<{ test: string }>({
        mode: 'onSubmit',
        criteriaMode,
      });
      const error = formState.errors.test as unknown as
        | { types?: Record<string, unknown>; message?: unknown }
        | undefined;
      types = error && error.types ? Object.keys(error.types) : [];
      message = error?.message;

      return (
        <form>
          <input
            {...register('test', {
              minLength: { value: 5, message: 'short' },
              pattern: { value: /^[0-9]+$/, message: 'num' },
            })}
          />
          <button type="button" onClick={() => trigger('test')}>
            validate
          </button>
        </form>
      );
    };

    const { rerender } = render(<App criteriaMode="firstError" />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ab' } });
    fireEvent.click(screen.getByText('validate'));

    await waitFor(() => {
      expect(message).toBe('short');
    });
    // firstError mode collects no `types` map
    expect(types).toEqual([]);

    rerender(<App criteriaMode="all" />);
    fireEvent.click(screen.getByText('validate'));

    await waitFor(() => {
      expect(types).toEqual(expect.arrayContaining(['minLength', 'pattern']));
    });
  });

  it('narrow back to the first error after switching criteriaMode to firstError at runtime', async () => {
    let types: string[] = [];
    let message: unknown = undefined;

    const App = ({ criteriaMode }: { criteriaMode: 'firstError' | 'all' }) => {
      const { register, formState, trigger } = useForm<{ test: string }>({
        mode: 'onSubmit',
        criteriaMode,
      });
      const error = formState.errors.test as unknown as
        | { types?: Record<string, unknown>; message?: unknown }
        | undefined;
      types = error && error.types ? Object.keys(error.types) : [];
      message = error?.message;

      return (
        <form>
          <input
            {...register('test', {
              minLength: { value: 5, message: 'short' },
              pattern: { value: /^[0-9]+$/, message: 'num' },
            })}
          />
          <button type="button" onClick={() => trigger('test')}>
            validate
          </button>
        </form>
      );
    };

    const { rerender } = render(<App criteriaMode="all" />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ab' } });
    fireEvent.click(screen.getByText('validate'));

    await waitFor(() => {
      expect(types).toEqual(expect.arrayContaining(['minLength', 'pattern']));
    });

    rerender(<App criteriaMode="firstError" />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByText('validate'));

    await waitFor(() => {
      expect(types).toEqual([]);
      expect(message).toBe('short');
    });
  });
});
