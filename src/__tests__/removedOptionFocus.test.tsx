import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import type { UseFormReturn } from '../types';
import { useForm } from '../useForm';

type FormValues = { choice: string };

describe.each(['radio', 'checkbox'] as const)(
  'focus when the first %s option was removed',
  (type) => {
    let methods: UseFormReturn<FormValues>;

    const App = ({ native }: { native?: boolean }) => {
      const [options, setOptions] = React.useState(['first', 'second']);
      methods = useForm<FormValues>({ shouldUseNativeValidation: native });

      return (
        <form onSubmit={methods.handleSubmit(() => {})}>
          {options.map((option) => (
            <input
              key={option}
              aria-label={option}
              type={type}
              value={option}
              {...methods.register('choice', { required: 'Required' })}
            />
          ))}
          <button type="button" onClick={() => setOptions(['second'])}>
            remove
          </button>
          <button>submit</button>
        </form>
      );
    };

    const setup = (native?: boolean) => {
      render(<App native={native} />);
      fireEvent.click(screen.getByRole('button', { name: 'remove' }));
      expect(screen.queryByLabelText('first')).not.toBeInTheDocument();
      return screen.getByLabelText<HTMLInputElement>('second');
    };

    it('should focus the remaining option on submit', async () => {
      const second = setup();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      expect(second).toHaveFocus();
    });

    it('should focus the remaining option with setError', () => {
      const second = setup();

      act(() =>
        methods.setError('choice', { type: 'manual' }, { shouldFocus: true }),
      );

      expect(second).toHaveFocus();
    });

    it('should focus the remaining option with setFocus', () => {
      jest.useFakeTimers();
      const second = setup();

      methods.setFocus('choice');
      jest.runAllTimers();
      jest.useRealTimers();

      expect(second).toHaveFocus();
    });

    it('should report native validation on the remaining option', async () => {
      const second = setup(true);
      const reportValidity = jest.spyOn(second, 'reportValidity');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      expect(reportValidity).toHaveBeenCalled();
    });
  },
);
