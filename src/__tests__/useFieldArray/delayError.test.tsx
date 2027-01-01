import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { Controller } from '../../controller';
import type { UseFieldArrayReturn } from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';

type FormValues = { rows: { value: string }[] };

describe('useFieldArray with delayError', () => {
  let methods: UseFieldArrayReturn<FormValues, 'rows'>;

  const App = ({ useControllers }: { useControllers: boolean }) => {
    const {
      register,
      control,
      formState: { errors },
    } = useForm<FormValues>({
      mode: 'onChange',
      delayError: 500,
      defaultValues: {
        rows: [{ value: 'first' }, { value: 'second' }, { value: 'third' }],
      },
    });
    methods = useFieldArray({ control, name: 'rows' });

    return (
      <>
        {methods.fields.map((field, index) => (
          <div key={field.id}>
            {useControllers ? (
              <Controller
                control={control}
                name={`rows.${index}.value`}
                rules={{ required: true }}
                render={({ field }) => <input {...field} />}
              />
            ) : (
              <input {...register(`rows.${index}.value`, { required: true })} />
            )}
            {errors.rows?.[index]?.value && <p>row {index} is required</p>}
          </div>
        ))}
      </>
    );
  };

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const showErrorInSecondRow = async () => {
    await act(async () => {
      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: { value: '' },
      });
    });
    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    expect(screen.getByText('row 1 is required')).toBeVisible();
  };

  const blurSecondRow = async () => {
    const input = screen.getAllByRole('textbox')[1];
    expect(input).toHaveValue('third');

    await act(async () => {
      fireEvent.blur(input);
      jest.advanceTimersByTime(500);
    });
  };

  it.each([
    ['register', false],
    ['Controller', true],
  ])(
    'should not show the error of a removed row on the next row with %s',
    async (_, useControllers) => {
      render(<App useControllers={useControllers} />);

      await showErrorInSecondRow();
      act(() => methods.remove(1));
      await blurSecondRow();

      expect(screen.queryByText(/is required/)).not.toBeInTheDocument();
    },
  );

  it('should only show the error on the row it moved to', async () => {
    render(<App useControllers={false} />);

    await showErrorInSecondRow();
    act(() => methods.remove(0));
    await blurSecondRow();

    expect(screen.getByText('row 0 is required')).toBeVisible();
    expect(screen.getAllByText(/is required/)).toHaveLength(1);
  });
});
