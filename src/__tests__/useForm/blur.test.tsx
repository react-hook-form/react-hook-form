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

  describe('with checkbox and radio options', () => {
    const OptionsApp = ({
      defaultValue,
      type,
      values,
      onSubmit = () => {},
    }: {
      defaultValue: unknown;
      type: 'checkbox' | 'radio';
      values: (string | undefined)[];
      onSubmit?: (data: FormValues) => void;
    }) => {
      methods = useForm<FormValues>({
        defaultValues: { field: defaultValue, other: '' },
      });
      const { register, handleSubmit, formState } = methods;

      return (
        <form onSubmit={handleSubmit((data) => onSubmit(data))}>
          {values.map((value, index) => (
            <input
              key={index}
              type={type}
              value={value}
              aria-label={`option ${index}`}
              {...register('field')}
            />
          ))}
          <input aria-label="other" {...register('other')} />
          <p>{formState.isDirty ? 'dirty' : 'pristine'}</p>
          <button>submit</button>
        </form>
      );
    };

    const focusAndBlurOption = (index = 0) => {
      fireEvent.focus(screen.getByLabelText(`option ${index}`));
      fireEvent.blur(screen.getByLabelText(`option ${index}`));
    };

    it.each([
      ['null in a checkbox', null, 'checkbox', [undefined]],
      ['true in a checkbox with a value', true, 'checkbox', ['yes']],
      [
        'a checkbox group in another order',
        ['sms', 'email'],
        'checkbox',
        ['email', 'sms'],
      ],
      [
        'a checkbox group with an option that is not shown',
        ['email', 'fax'],
        'checkbox',
        ['email', 'sms'],
      ],
      [
        'a radio group with an option that is not shown',
        'fax',
        'radio',
        ['email', 'sms'],
      ],
    ] as const)(
      'should submit the same value for %s',
      async (_, defaultValue, type, values) => {
        const onSubmit = jest.fn();
        render(
          <OptionsApp
            defaultValue={defaultValue}
            type={type}
            values={[...values]}
            onSubmit={onSubmit}
          />,
        );

        focusAndBlurOption();
        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'submit' }));
        });

        expect(onSubmit).toHaveBeenCalledWith({
          field: defaultValue,
          other: '',
        });
      },
    );

    it('should not make the form dirty', () => {
      render(
        <OptionsApp
          defaultValue={['sms', 'email']}
          type="checkbox"
          values={['email', 'sms']}
        />,
      );

      focusAndBlurOption();
      fireEvent.change(screen.getByLabelText('other'), {
        target: { value: 'a' },
      });
      expect(screen.getByText('dirty')).toBeVisible();
      fireEvent.change(screen.getByLabelText('other'), {
        target: { value: '' },
      });

      expect(screen.getByText('pristine')).toBeVisible();
    });

    it('should keep a checked option that is disabled', () => {
      render(
        <OptionsApp
          defaultValue={['email', 'sms']}
          type="checkbox"
          values={['email', 'sms']}
        />,
      );

      screen.getByLabelText<HTMLInputElement>('option 1').disabled = true;
      focusAndBlurOption();

      expect(methods.getValues('field')).toEqual(['email', 'sms']);
    });

    it('should keep false for a checkbox the user unchecked', () => {
      render(
        <OptionsApp defaultValue={null} type="checkbox" values={[undefined]} />,
      );

      fireEvent.click(screen.getByLabelText('option 0'));
      fireEvent.click(screen.getByLabelText('option 0'));
      focusAndBlurOption();

      expect(methods.getValues('field')).toBe(false);
    });

    it.each([
      ['checkbox', ['email'], ['email', 'sms']],
      ['radio', 'email', 'sms'],
    ] as const)(
      'should still read a %s checked without a change event',
      (type, defaultValue, expected) => {
        render(
          <OptionsApp
            defaultValue={defaultValue}
            type={type}
            values={['email', 'sms']}
          />,
        );

        screen.getByLabelText<HTMLInputElement>('option 1').checked = true;
        focusAndBlurOption(1);

        expect(methods.getValues('field')).toEqual(expected);
      },
    );
  });
});
