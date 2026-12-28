import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import type { RegisterOptions, UseFormReturn } from '../../types';
import { useForm } from '../../useForm';

type FormValues = { field: unknown; other: string };

describe('blur without editing', () => {
  let methods: UseFormReturn<FormValues>;

  const App = ({
    defaultValue,
    type,
    options,
    onSubmit = () => {},
  }: {
    defaultValue: unknown;
    type: string;
    options?: RegisterOptions<FormValues, 'field'>;
    onSubmit?: (data: FormValues) => void;
  }) => {
    methods = useForm<FormValues>({
      defaultValues: { field: defaultValue, other: '' },
    });
    const { register, handleSubmit, formState } = methods;

    return (
      <form onSubmit={handleSubmit((data) => onSubmit(data))}>
        {type === 'select' ? (
          <select aria-label="field" {...register('field', options)}>
            <option value="1">One</option>
            <option value="2">Two</option>
          </select>
        ) : (
          <input
            type={type}
            aria-label="field"
            {...register('field', options)}
          />
        )}
        <input aria-label="other" {...register('other')} />
        <p>{formState.isDirty ? 'dirty' : 'pristine'}</p>
        <button>submit</button>
      </form>
    );
  };

  const focusAndBlur = () => {
    fireEvent.focus(screen.getByLabelText('field'));
    fireEvent.blur(screen.getByLabelText('field'));
  };

  it.each([
    ['null in a text input', null, 'text', undefined],
    ['null in a number input', null, 'number', { valueAsNumber: true }],
    ['null in a date input', null, 'date', { valueAsDate: true }],
    ['null in a select', null, 'select', undefined],
    ['a number in a number input', 30, 'number', undefined],
    ['a number in a select', 2, 'select', undefined],
  ] as const)(
    'should submit the same value for %s',
    async (_, defaultValue, type, options) => {
      const onSubmit = jest.fn();
      render(
        <App
          defaultValue={defaultValue}
          type={type}
          options={options as RegisterOptions<FormValues, 'field'>}
          onSubmit={onSubmit}
        />,
      );

      focusAndBlur();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });

      expect(onSubmit).toHaveBeenCalledWith({ field: defaultValue, other: '' });
    },
  );

  it('should not make the form dirty', () => {
    render(<App defaultValue={null} type="text" />);

    focusAndBlur();
    fireEvent.change(screen.getByLabelText('other'), {
      target: { value: 'a' },
    });
    expect(screen.getByText('dirty')).toBeVisible();
    fireEvent.change(screen.getByLabelText('other'), { target: { value: '' } });

    expect(screen.getByText('pristine')).toBeVisible();
  });

  describe('textarea holding Windows line breaks', () => {
    const TextArea = ({
      onSubmit = () => {},
    }: {
      onSubmit?: (data: FormValues) => void;
    }) => {
      methods = useForm<FormValues>({
        defaultValues: { field: 'one\r\ntwo', other: '' },
      });
      const { register, handleSubmit, formState } = methods;

      return (
        <form onSubmit={handleSubmit((data) => onSubmit(data))}>
          <textarea aria-label="field" {...register('field')} />
          <input aria-label="other" {...register('other')} />
          <p>{formState.isDirty ? 'dirty' : 'pristine'}</p>
          <button>submit</button>
        </form>
      );
    };

    it('should submit the same value and stay pristine', async () => {
      const onSubmit = jest.fn();
      render(<TextArea onSubmit={onSubmit} />);

      focusAndBlur();
      fireEvent.change(screen.getByLabelText('other'), {
        target: { value: 'a' },
      });
      fireEvent.change(screen.getByLabelText('other'), {
        target: { value: '' },
      });
      expect(screen.getByText('pristine')).toBeVisible();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'submit' }));
      });
      expect(onSubmit).toHaveBeenCalledWith({
        field: 'one\r\ntwo',
        other: '',
      });
    });

    it('should still read text that changed without a change event', () => {
      render(<TextArea />);

      screen.getByLabelText<HTMLTextAreaElement>('field').value = 'one\nthree';
      focusAndBlur();

      expect(methods.getValues('field')).toBe('one\nthree');
    });
  });

  it('should still touch the field', () => {
    render(<App defaultValue={null} type="text" />);

    focusAndBlur();

    expect(methods.getFieldState('field').isTouched).toBe(true);
  });

  it('should keep the empty string of an input the user cleared', () => {
    render(<App defaultValue={null} type="text" />);

    fireEvent.change(screen.getByLabelText('field'), {
      target: { value: 'a' },
    });
    fireEvent.change(screen.getByLabelText('field'), { target: { value: '' } });
    focusAndBlur();

    expect(methods.getValues('field')).toBe('');
  });

  it('should read every selected option of a multiple select', () => {
    const MultipleSelect = () => {
      methods = useForm<FormValues>({
        defaultValues: { field: '1', other: '' },
      });

      return (
        <select multiple aria-label="field" {...methods.register('field')}>
          <option value="1">One</option>
          <option value="2">Two</option>
        </select>
      );
    };
    render(<MultipleSelect />);

    screen.getByRole<HTMLOptionElement>('option', { name: 'Two' }).selected =
      true;
    focusAndBlur();

    expect(methods.getValues('field')).toEqual(['1', '2']);
  });

  it('should still read text that changed without a change event', () => {
    render(<App defaultValue={30} type="number" />);

    screen.getByLabelText<HTMLInputElement>('field').value = '31';
    focusAndBlur();

    expect(methods.getValues('field')).toBe('31');
  });

  it('should run setValueAs on text that matches the stored value', () => {
    render(
      <App
        defaultValue={null}
        type="text"
        options={{ setValueAs: (value) => Number(value) * 100 }}
      />,
    );

    fireEvent.change(screen.getByLabelText('field'), {
      target: { value: '1' },
    });
    expect(methods.getValues('field')).toBe(100);

    screen.getByLabelText<HTMLInputElement>('field').value = '100';
    focusAndBlur();

    expect(methods.getValues('field')).toBe(10000);
  });

  it.each([
    ['30', 'number', { valueAsNumber: true }, 30],
    ['2020-01-01', 'date', { valueAsDate: true }, new Date('2020-01-01')],
  ] as const)(
    'should still convert the string %s from the values prop',
    (value, type, options, expected) => {
      const ValuesApp = ({ values }: { values?: FormValues }) => {
        methods = useForm<FormValues>({ values });

        return (
          <input
            type={type}
            aria-label="field"
            {...methods.register(
              'field',
              options as RegisterOptions<FormValues, 'field'>,
            )}
          />
        );
      };
      const { rerender } = render(<ValuesApp />);
      rerender(<ValuesApp values={{ field: value, other: '' }} />);

      focusAndBlur();

      expect(methods.getValues('field')).toEqual(expected);
    },
  );
});
