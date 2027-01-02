import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';

import { useForm } from '../../useForm';

describe('setFocus', () => {
  it('focuses and selects the current input after a field remounts', async () => {
    const App = () => {
      const [expanded, setExpanded] = React.useState(false);
      const { register, setFocus } = useForm({
        defaultValues: { title: 'Draft' },
      });

      return (
        <>
          {expanded ? (
            <textarea {...register('title')} />
          ) : (
            <input {...register('title')} />
          )}
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setFocus('title', { shouldSelect: true });
            }}
          >
            Expand
          </button>
        </>
      );
    };

    render(<App />);
    act(() => {
      screen.getByRole('button').click();
    });

    const editor = screen.getByRole('textbox') as HTMLTextAreaElement;
    await waitFor(() => expect(editor).toHaveFocus());
    expect(editor.selectionStart).toBe(0);
    expect(editor.selectionEnd).toBe(5);
  });

  it('focus input when called after setError', async () => {
    const App = () => {
      const { register, setError, setFocus } = useForm({
        mode: 'onChange',
      });

      return (
        <div>
          <input {...register('email')} placeholder="email" />
          <button
            type="button"
            onClick={() => {
              setError('email', {
                type: 'custom',
                message: 'An account with this email already exists.',
              });
              setFocus('email');
            }}
          >
            Trigger Error and Focus
          </button>
        </div>
      );
    };

    render(<App />);

    const button = screen.getByRole('button');
    const emailInput = screen.getByPlaceholderText('email');

    await act(async () => {
      button.click();
    });

    // Wait for the focus to be set after the microtask
    await waitFor(
      () => {
        expect(document.activeElement).toBe(emailInput);
      },
      { timeout: 100 },
    );
  });

  it('focus the correct field', async () => {
    const Component = () => {
      const { register, setFocus } = useForm();

      return (
        <form>
          <input {...register('test')} placeholder="test" />
          <input {...register('test1')} placeholder="test1" />
          <button
            type="button"
            onClick={() => {
              setFocus('test1');
            }}
          >
            setFocus
          </button>
        </form>
      );
    };

    render(<Component />);

    screen.getByRole('button').click();

    await waitFor(
      () => {
        expect(document.activeElement).toBe(
          screen.getByPlaceholderText('test1'),
        );
      },
      { timeout: 100 },
    );
  });

  it('select the field value when shouldSelect is true', async () => {
    const Component = () => {
      const { register, setFocus } = useForm();

      return (
        <form>
          <input {...register('test')} defaultValue="test" placeholder="test" />
          <button
            type="button"
            onClick={() => {
              setFocus('test', { shouldSelect: true });
            }}
          >
            setFocus
          </button>
        </form>
      );
    };

    render(<Component />);

    const input = screen.getByPlaceholderText('test') as HTMLInputElement;

    screen.getByRole('button').click();

    await waitFor(
      () => {
        expect(document.activeElement).toBe(input);
        // In jsdom, selectionStart and selectionEnd will be set when select() is called
        expect(input.selectionStart).toBe(0);
        expect(input.selectionEnd).toBe(input.value.length);
      },
      { timeout: 100 },
    );
  });

  it.each(['radio', 'checkbox'])(
    'focus the first enabled option when the first %s option is disabled',
    async (type) => {
      const Component = () => {
        const { register, setFocus } = useForm<{ choice: string }>();

        return (
          <form>
            <input
              aria-label="Unavailable"
              type={type}
              value="a"
              disabled
              {...register('choice')}
            />
            <input
              aria-label="Available"
              type={type}
              value="b"
              {...register('choice')}
            />
            <button
              type="button"
              onClick={() => {
                setFocus('choice');
              }}
            >
              setFocus
            </button>
          </form>
        );
      };

      render(<Component />);

      screen.getByRole('button').click();

      await waitFor(
        () => {
          expect(document.activeElement).toBe(
            screen.getByLabelText('Available'),
          );
        },
        { timeout: 100 },
      );
    },
  );

  it('focus the first option of a radio group when it is enabled', async () => {
    const Component = () => {
      const { register, setFocus } = useForm<{ choice: string }>();

      return (
        <form>
          <input
            aria-label="First"
            type="radio"
            value="a"
            {...register('choice')}
          />
          <input
            aria-label="Second"
            type="radio"
            value="b"
            {...register('choice')}
          />
          <button
            type="button"
            onClick={() => {
              setFocus('choice');
            }}
          >
            setFocus
          </button>
        </form>
      );
    };

    render(<Component />);

    screen.getByRole('button').click();

    await waitFor(
      () => {
        expect(document.activeElement).toBe(screen.getByLabelText('First'));
      },
      { timeout: 100 },
    );
  });

  it('work with field arrays', async () => {
    const Component = () => {
      const { register, setFocus } = useForm();

      return (
        <form>
          <input {...register('items.0.name')} placeholder="item-0" />
          <input {...register('items.1.name')} placeholder="item-1" />
          <button
            type="button"
            onClick={() => {
              setFocus('items.1.name');
            }}
          >
            Focus Item 1
          </button>
        </form>
      );
    };

    render(<Component />);

    screen.getByRole('button').click();

    await waitFor(
      () => {
        expect(document.activeElement).toBe(
          screen.getByPlaceholderText('item-1'),
        );
      },
      { timeout: 100 },
    );
  });

  it.each(['radio', 'checkbox'])(
    'focus the remaining mounted %s option after the first option is unmounted',
    async (type) => {
      const Component = () => {
        const { register, setFocus } = useForm<{ choice: string }>();
        const [showFirst, setShowFirst] = React.useState(true);

        return (
          <form>
            {showFirst && (
              <input
                aria-label="First"
                type={type}
                value="a"
                {...register('choice')}
              />
            )}
            <input
              aria-label="Second"
              type={type}
              value="b"
              {...register('choice')}
            />
            <button type="button" onClick={() => setShowFirst(false)}>
              Hide First
            </button>
            <button type="button" onClick={() => setFocus('choice')}>
              Focus
            </button>
          </form>
        );
      };

      render(<Component />);

      await act(async () => {
        screen.getByRole('button', { name: 'Hide First' }).click();
      });

      await act(async () => {
        screen.getByRole('button', { name: 'Focus' }).click();
      });

      await waitFor(
        () => {
          expect(document.activeElement).toBe(screen.getByLabelText('Second'));
        },
        { timeout: 100 },
      );
    },
  );

  it.each(['radio', 'checkbox'])(
    'focus the remaining mounted %s option on setError with shouldFocus after the first option is unmounted',
    async (type) => {
      const Component = () => {
        const { register, setError } = useForm<{ choice: string }>();
        const [showFirst, setShowFirst] = React.useState(true);

        return (
          <form>
            {showFirst && (
              <input
                aria-label="First"
                type={type}
                value="a"
                {...register('choice')}
              />
            )}
            <input
              aria-label="Second"
              type={type}
              value="b"
              {...register('choice')}
            />
            <button type="button" onClick={() => setShowFirst(false)}>
              Hide First
            </button>
            <button
              type="button"
              onClick={() =>
                setError(
                  'choice',
                  { type: 'manual', message: 'Required' },
                  { shouldFocus: true },
                )
              }
            >
              Set Error
            </button>
          </form>
        );
      };

      render(<Component />);

      await act(async () => {
        screen.getByRole('button', { name: 'Hide First' }).click();
      });

      await act(async () => {
        screen.getByRole('button', { name: 'Set Error' }).click();
      });

      expect(document.activeElement).toBe(screen.getByLabelText('Second'));
    },
  );

  it.each(['radio', 'checkbox'])(
    'focus the remaining mounted %s option on submit validation error after the first option is unmounted',
    async (type) => {
      const Component = () => {
        const { register, handleSubmit } = useForm<{ choice: string }>();
        const [showFirst, setShowFirst] = React.useState(true);

        return (
          <form onSubmit={handleSubmit(() => {})}>
            {showFirst && (
              <input
                aria-label="First"
                type={type}
                value="a"
                {...register('choice', { required: true })}
              />
            )}
            <input
              aria-label="Second"
              type={type}
              value="b"
              {...register('choice', { required: true })}
            />
            <button type="button" onClick={() => setShowFirst(false)}>
              Hide First
            </button>
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<Component />);

      await act(async () => {
        screen.getByRole('button', { name: 'Hide First' }).click();
      });

      await act(async () => {
        screen.getByRole('button', { name: 'Submit' }).click();
      });

      expect(document.activeElement).toBe(screen.getByLabelText('Second'));
    },
  );

  it('skip detached error field and focus the next mounted invalid field on submit', async () => {
    const Component = () => {
      const { register, handleSubmit } = useForm<{
        choice: string;
        email: string;
      }>({
        resolver: async () => ({
          values: {},
          errors: {
            choice: { type: 'required', message: 'Choice required' },
            email: { type: 'required', message: 'Email required' },
          },
        }),
      });
      const [showChoice, setShowChoice] = React.useState(true);

      return (
        <form onSubmit={handleSubmit(() => {})} noValidate>
          {showChoice && (
            <>
              <input
                aria-label="First"
                type="radio"
                value="a"
                {...register('choice')}
              />
              <input
                aria-label="Second"
                type="radio"
                value="b"
                {...register('choice')}
              />
            </>
          )}
          <input aria-label="Email" {...register('email')} />
          <button type="button" onClick={() => setShowChoice(false)}>
            Hide Choice
          </button>
          <button type="submit">Submit</button>
        </form>
      );
    };

    render(<Component />);

    await act(async () => {
      screen.getByRole('button', { name: 'Hide Choice' }).click();
    });

    await act(async () => {
      screen.getByRole('button', { name: 'Submit' }).click();
    });

    expect(document.activeElement).toBe(screen.getByLabelText('Email'));
  });

  it('not call focus on a detached option when all radio options are unmounted', async () => {
    const Component = () => {
      const { register, setFocus, setError } = useForm<{ choice: string }>();
      const [showChoice, setShowChoice] = React.useState(true);

      return (
        <form>
          {showChoice && (
            <>
              <input
                aria-label="First"
                type="radio"
                value="a"
                {...register('choice')}
              />
              <input
                aria-label="Second"
                type="radio"
                value="b"
                {...register('choice')}
              />
            </>
          )}
          <button type="button" onClick={() => setShowChoice(false)}>
            Hide All
          </button>
          <button type="button" onClick={() => setFocus('choice')}>
            Focus
          </button>
          <button
            type="button"
            onClick={() =>
              setError(
                'choice',
                { type: 'manual', message: 'Required' },
                { shouldFocus: true },
              )
            }
          >
            Set Error
          </button>
        </form>
      );
    };

    render(<Component />);

    const firstFocusSpy = jest.spyOn(screen.getByLabelText('First'), 'focus');
    const secondFocusSpy = jest.spyOn(screen.getByLabelText('Second'), 'focus');

    await act(async () => {
      screen.getByRole('button', { name: 'Hide All' }).click();
    });

    await act(async () => {
      screen.getByRole('button', { name: 'Set Error' }).click();
      screen.getByRole('button', { name: 'Focus' }).click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(firstFocusSpy).not.toHaveBeenCalled();
    expect(secondFocusSpy).not.toHaveBeenCalled();
  });
});
