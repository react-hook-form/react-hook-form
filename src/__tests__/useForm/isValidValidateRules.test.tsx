import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import validateField from '../../logic/validateField';
import { useForm } from '../../useForm';

jest.mock('../../logic/validateField', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const validateFieldMock = jest.mocked(validateField);
const { default: actualValidateField } = jest.requireActual(
  '../../logic/validateField',
);

const validatedNames = () =>
  validateFieldMock.mock.calls.map(([field]) => field._f.name);

describe('isValid with validate rules', () => {
  it('should only run validate rules when a field without rules changes a valid form', async () => {
    validateFieldMock.mockImplementation(actualValidateField);

    const Component = () => {
      const [showEnd, setShowEnd] = React.useState(true);
      const {
        register,
        unregister,
        formState: { isValid },
      } = useForm<{ start: number; end?: number; a: string; b: string }>({
        defaultValues: { start: 1, end: 5, a: 'a', b: 'b' },
      });

      return (
        <>
          <input {...register('start')} />
          {showEnd && (
            <input
              {...register('end', {
                validate: (value, formValues) =>
                  Number(value) >= Number(formValues.start),
              })}
            />
          )}
          <input {...register('a', { required: true })} />
          <input {...register('b', { required: true })} />
          <button
            type="button"
            onClick={() => {
              setShowEnd(false);
              unregister('end');
            }}
          >
            unregister
          </button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
        </>
      );
    };

    render(<Component />);

    await waitFor(() => screen.getByText('valid'));

    validateFieldMock.mockClear();
    fireEvent.input(screen.getAllByRole('textbox')[0], {
      target: { value: '2' },
    });

    await waitFor(() => expect(validatedNames()).toEqual(['end']));

    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(3));

    validateFieldMock.mockClear();
    await act(async () => {
      fireEvent.input(screen.getAllByRole('textbox')[0], {
        target: { value: '3' },
      });
    });

    expect(validatedNames()).toEqual([]);
    screen.getByText('valid');
  });
});
