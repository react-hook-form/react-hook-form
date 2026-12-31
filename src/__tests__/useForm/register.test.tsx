import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  waitForElementToBeRemoved,
} from '@testing-library/react';

import { VALIDATION_MODE } from '../../constants';
import { Controller } from '../../controller';
import type {
  FieldErrors,
  Resolver,
  ResolverResult,
  UseFormRegister,
  UseFormReturn,
} from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';
import { FormProvider, useFormContext } from '../../useFormContext';
import isFunction from '../../utils/isFunction';
import isString from '../../utils/isString';
import noop from '../../utils/noop';

describe('register', () => {
  it('omit disabled multiple-select options on change and submit', async () => {
    let methods: UseFormReturn<{ choices: string[] }>;
    const onSubmit = jest.fn();
    const Component = () => {
      methods = useForm({ defaultValues: { choices: [] as string[] } });
      return (
        <select multiple {...methods.register('choices')}>
          <option value="enabled">Enabled</option>
          <option value="disabled" disabled>
            Disabled
          </option>
          <optgroup label="disabled group" disabled>
            <option value="group-disabled">Group disabled</option>
          </optgroup>
          <optgroup label="enabled group">
            <option value="group-enabled">Group enabled</option>
          </optgroup>
        </select>
      );
    };

    render(<Component />);
    const select = screen.getByRole('listbox') as HTMLSelectElement;
    for (const option of select.options) option.selected = true;
    fireEvent.change(select);

    expect(methods!.getValues('choices')).toEqual(['enabled', 'group-enabled']);
    await act(async () => {
      await methods.handleSubmit(onSubmit)();
    });
    expect(onSubmit).toHaveBeenCalledWith(
      { choices: ['enabled', 'group-enabled'] },
      undefined,
    );
  });

  it('preserve explicit disabled multiple-select default values and setValue assignments', async () => {
    let methods: UseFormReturn<{ choices: string[] }>;
    const onSubmit = jest.fn();
    const Component = () => {
      methods = useForm({
        defaultValues: { choices: ['disabled', 'group-disabled'] },
      });
      return (
        <select multiple {...methods.register('choices')}>
          <option value="enabled">Enabled</option>
          <option value="disabled" disabled>
            Disabled
          </option>
          <optgroup label="disabled group" disabled>
            <option value="group-disabled">Group disabled</option>
          </optgroup>
        </select>
      );
    };

    render(<Component />);
    expect(methods!.getValues('choices')).toEqual([
      'disabled',
      'group-disabled',
    ]);
    act(() =>
      methods.setValue('choices', ['enabled', 'disabled', 'group-disabled']),
    );
    expect(methods!.getValues('choices')).toEqual([
      'enabled',
      'disabled',
      'group-disabled',
    ]);
    await act(async () => {
      await methods.handleSubmit(onSubmit)();
    });
    expect(onSubmit).toHaveBeenCalledWith(
      { choices: ['enabled', 'disabled', 'group-disabled'] },
      undefined,
    );
  });

  it('accept a required multiple select when the first selected option has an empty value', async () => {
    let methods: UseFormReturn<{ choices: string[] }>;
    const Component = () => {
      methods = useForm({ defaultValues: { choices: [] as string[] } });
      return (
        <select multiple {...methods.register('choices', { required: true })}>
          <option value="">Unassigned</option>
          <option value="team">Team</option>
        </select>
      );
    };

    render(<Component />);
    const select = screen.getByRole('listbox') as HTMLSelectElement;
    for (const option of select.options) option.selected = true;
    fireEvent.change(select);

    expect(methods!.getValues('choices')).toEqual(['', 'team']);
    await act(async () => {
      expect(await methods.trigger('choices')).toBe(true);
    });
  });

  it('fail required validation when only disabled multiple-select options remain selected', async () => {
    let methods: UseFormReturn<{ choices: string[] }>;
    const Component = () => {
      methods = useForm({
        defaultValues: { choices: ['disabled', 'group-disabled'] },
      });
      return (
        <select multiple {...methods.register('choices', { required: true })}>
          <option value="enabled">Enabled</option>
          <option value="disabled" disabled>
            Disabled
          </option>
          <optgroup label="disabled group" disabled>
            <option value="group-disabled">Group disabled</option>
          </optgroup>
        </select>
      );
    };

    render(<Component />);
    fireEvent.change(screen.getByRole('listbox'));
    expect(methods!.getValues('choices')).toEqual([]);
    await act(async () => {
      expect(await methods.trigger('choices')).toBe(false);
    });
    expect(methods!.getFieldState('choices').error?.type).toBe('required');
  });
  it('support register passed to ref', async () => {
    const { result } = renderHook(() =>
      useForm<{ test: string }>({
        defaultValues: {
          test: 'testData',
        },
      }),
    );

    const { ref } = result.current.register('test');

    isFunction(ref) &&
      ref({
        target: {
          value: 'testData',
        },
      });

    await act(async () => {
      await result.current.handleSubmit((data) => {
        expect(data).toEqual({
          test: 'testData',
        });
      })({
        preventDefault: noop,
        persist: noop,
      } as React.SyntheticEvent);
    });
  });

  test.each([['text'], ['radio'], ['checkbox']])(
    'should register field for %s type and remain its value after unmount',
    async (type) => {
      const Component = () => {
        const {
          register,
          watch,
          formState: { isDirty },
        } = useForm<{
          test: string;
        }>({
          defaultValues: {
            test: 'test',
          },
        });

        const test = watch('test');

        return (
          <form>
            <input type={type} {...register('test')} />
            <span role="alert">{`${isDirty}`}</span>
            {test}
          </form>
        );
      };

      render(<Component />);

      const ref = screen.getByRole(type === 'text' ? 'textbox' : type);

      ref.remove();

      expect(screen.getByRole('alert').textContent).toBe('false');

      expect(screen.getByText('test')).toBeVisible();
    },
  );

  test.each([['text'], ['radio'], ['checkbox']])(
    'should not register the same %s input',
    async (type) => {
      const callback = jest.fn();
      const Component = () => {
        const { register, handleSubmit } = useForm<{
          test: string;
        }>();
        return (
          <div>
            <input type={type} {...register('test')} />

            <button onClick={handleSubmit(callback)}>submit</button>
          </div>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: /submit/ }));

      await waitFor(() =>
        expect(callback).toHaveBeenCalledWith(
          {
            test: type === 'checkbox' ? false : type === 'radio' ? null : '',
          },
          expect.any(Object),
        ),
      );
    },
  );

  it('determine checkbox group by type of reference value', async () => {
    const callback = jest.fn();
    const Component = () => {
      const { register, handleSubmit } = useForm<{
        test: string[];
      }>({
        defaultValues: {
          test: [],
        },
      });
      return (
        <div>
          <input type="checkbox" value="A" {...register('test')} />

          <button onClick={handleSubmit(callback)}>submit</button>
        </div>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: /submit/ }));

    await waitFor(() =>
      expect(callback).toHaveBeenCalledWith(
        {
          test: ['A'],
        },
        expect.any(Object),
      ),
    );
  });

  it('keep a checkbox group with one option as an array when values load later', async () => {
    const callback = jest.fn();
    const Component = () => {
      const [values, setValues] = React.useState<{ test: string[] }>();
      const { register, handleSubmit } = useForm<{ test: string[] }>({
        values,
      });

      return (
        <form onSubmit={handleSubmit((data) => callback(data))}>
          <input type="checkbox" value="A" {...register('test')} />
          <button type="button" onClick={() => setValues({ test: ['A'] })}>
            load
          </button>
          <button>submit</button>
        </form>
      );
    };

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'load' }));

    expect(screen.getByRole('checkbox')).toBeChecked();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
    expect(callback).toHaveBeenLastCalledWith({ test: [] });

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => expect(callback).toHaveBeenCalledTimes(2));
    expect(callback).toHaveBeenLastCalledWith({ test: ['A'] });
  });

  it('re-render if errors occurred with resolver when formState.isValid is defined', async () => {
    const Component = () => {
      const resolver: Resolver<{ test: string }> = async () => {
        return {
          values: {},
          errors: {
            test: {
              type: 'test',
              message: 'Error',
            },
          },
        };
      };

      const { register, formState } = useForm<{ test: string }>({
        resolver,
      });

      return (
        <div>
          <input {...register('test')} />
          <span role="alert">{`${formState.isValid}`}</span>
        </div>
      );
    };

    render(<Component />);

    expect(screen.getByRole('alert').textContent).toBe('false');
  });

  it('be set default value when item is remounted again', async () => {
    const { result, unmount } = renderHook(() => useForm<{ test: string }>());

    result.current.register('test');

    result.current.setValue('test', 'test');

    unmount();

    const ref = { type: 'text', name: 'test' };

    result.current.register('test');

    expect(ref).toEqual({ type: 'text', name: 'test' });

    expect(result.current.getValues()).toEqual({ test: 'test' });
  });

  // issue: https://github.com/react-hook-form/react-hook-form/issues/2298
  it('reset isValid formState after reset with valid value in initial render', async () => {
    const Component = () => {
      const { register, reset, formState } = useForm<{
        issue: string;
        test: string;
      }>({
        mode: VALIDATION_MODE.onChange,
      });

      React.useEffect(() => {
        setTimeout(() => {
          reset({ issue: 'test', test: 'test' });
        });
      }, [reset]);

      return (
        <div>
          <input {...register('test', { required: true })} />
          <input type="text" {...register('issue', { required: true })} />
          <button disabled={!formState.isValid}>submit</button>
        </div>
      );
    };

    render(<Component />);

    await waitFor(() => {
      expect(screen.getByRole('button')).not.toBeDisabled();
    });
  });

  it('update isValid correctly with custom registered input', async () => {
    function Component() {
      const {
        register,
        setValue,
        formState: { isValid },
      } = useForm({
        defaultValues: { a: 'default', b: '' },
        mode: 'onChange',
      });

      React.useEffect(() => {
        register('a', {
          required: 'required',
        });
        register('b', {
          required: 'required',
        });
      }, [register]);

      return (
        <form>
          <input
            placeholder={'inputA'}
            onChange={({ target: { value } }) =>
              setValue('a', value, { shouldDirty: true, shouldValidate: true })
            }
          />
          <input
            placeholder={'inputB'}
            onChange={({ target: { value } }) =>
              setValue('b', value, { shouldDirty: true, shouldValidate: true })
            }
          />
          <div>{String(isValid)}</div>
        </form>
      );
    }

    render(<Component />);

    expect(screen.getByText('false')).toBeVisible();

    fireEvent.input(screen.getByPlaceholderText('inputA'), {
      target: { value: 'test' },
    });

    expect(await screen.findByText('false')).toBeVisible();

    fireEvent.input(screen.getByPlaceholderText('inputB'), {
      target: { value: 'test' },
    });

    expect(await screen.findByText('true')).toBeVisible();
  });

  it('custom register with value and can be updated', async () => {
    const App = () => {
      const [inputValue, setInput] = React.useState(1);
      const [data, setData] = React.useState('');
      const { handleSubmit, register, setValue } = useForm<{ test: string }>();

      React.useEffect(() => {
        register('test', {
          value: 'bill',
        });
      }, [register]);

      return (
        <form>
          <button
            type={'button'}
            onClick={handleSubmit((data) => {
              setData(data.test);
            })}
          >
            handleSubmit
          </button>
          <button
            type={'button'}
            onClick={() => {
              setValue('test', '1234');
              setInput(inputValue + 1);
            }}
          >
            update
          </button>
          <p>{data}</p>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'handleSubmit' }));

    fireEvent.click(screen.getByRole('button', { name: 'update' }));

    expect(await screen.findByText('bill')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'handleSubmit' }));

    expect(await screen.findByText('1234')).toBeVisible();
  });

  it('not affect or check against defaultChecked inputs', async () => {
    type FormValues = Partial<{
      radio: string;
      checkbox: string[];
    }>;
    let output: FormValues;

    output = {};

    function Component() {
      const { register, handleSubmit } = useForm<FormValues>();

      return (
        <form
          onSubmit={handleSubmit((data) => {
            output = data;
          })}
        >
          <input {...register('radio')} type="radio" value="Yes" />
          <input
            {...register('radio')}
            type="radio"
            value="No"
            defaultChecked
          />
          <input {...register('checkbox')} type="checkbox" value="Yes" />
          <input
            {...register('checkbox')}
            type="checkbox"
            value="No"
            defaultChecked
          />
          <button />
        </form>
      );
    }

    render(<Component />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(output).toEqual({
        checkbox: ['No'],
        radio: 'No',
      }),
    );
  });

  it('should use the picked radio after the selected option is removed', async () => {
    let output: unknown;

    function Component() {
      const { register, handleSubmit } = useForm({
        defaultValues: { delivery: 'express' },
      });
      const [options, setOptions] = React.useState([
        'standard',
        'pickup',
        'express',
      ]);

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          {options.map((option) => (
            <input
              key={option}
              {...register('delivery')}
              type="radio"
              value={option}
              aria-label={option}
            />
          ))}
          <button type="button" onClick={() => setOptions(options.slice(0, 2))}>
            Remove express
          </button>
          <button>Submit</button>
        </form>
      );
    }

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: 'Remove express' }));
    await act(async () => {});
    fireEvent.click(screen.getByRole('radio', { name: 'standard' }));
    fireEvent.blur(screen.getByRole('radio', { name: 'standard' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(output).toEqual({ delivery: 'standard' }));

    fireEvent.click(screen.getByRole('radio', { name: 'pickup' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(output).toEqual({ delivery: 'pickup' }));
  });

  describe('when the selected radio option is removed without a new pick', () => {
    let output: unknown;
    let errorType: unknown;

    function Component({ required }: { required: boolean }) {
      const {
        register,
        handleSubmit,
        formState: { errors, isValid },
      } = useForm({
        defaultValues: { delivery: 'express' },
      });
      const [options, setOptions] = React.useState([
        'standard',
        'pickup',
        'express',
      ]);

      errorType = errors.delivery?.type;

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          {options.map((option) => (
            <input
              key={option}
              {...register('delivery', { required })}
              type="radio"
              value={option}
              aria-label={option}
            />
          ))}
          <button type="button" onClick={() => setOptions(options.slice(0, 2))}>
            Remove express
          </button>
          <button>Submit</button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
        </form>
      );
    }

    beforeEach(() => {
      output = undefined;
      errorType = undefined;
    });

    it('should submit the retained value', async () => {
      render(<Component required={false} />);

      fireEvent.click(screen.getByRole('button', { name: 'Remove express' }));
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(output).toEqual({ delivery: 'express' }));
    });

    it('should fail the required rule', async () => {
      render(<Component required />);

      expect(await screen.findByText('valid')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'Remove express' }));

      expect(await screen.findByText('invalid')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(errorType).toBe('required'));
      expect(output).toBeUndefined();
    });
  });

  describe('when the selected radio unmounts without its siblings rendering', () => {
    let output: unknown;
    let errorType: unknown;
    let renders: Record<string, number>;

    const Option = React.memo(function Option({
      register,
      required,
      validate,
      value,
    }: {
      register: UseFormRegister<{ delivery: string }>;
      required: boolean;
      validate?: () => boolean;
      value: string;
    }) {
      const [visible, setVisible] = React.useState(true);
      const [, setCount] = React.useState(0);
      renders[value] = (renders[value] || 0) + 1;

      return (
        <>
          {visible && (
            <input
              {...register('delivery', { required, validate })}
              type="radio"
              value={value}
              aria-label={value}
            />
          )}
          <button type="button" onClick={() => setVisible(false)}>
            Hide {value}
          </button>
          <button type="button" onClick={() => setCount((count) => count + 1)}>
            Render {value}
          </button>
        </>
      );
    });

    function Component({
      required = false,
      validate,
    }: {
      required?: boolean;
      validate?: () => boolean;
    }) {
      const {
        register,
        handleSubmit,
        formState: { errors, isValid },
      } = useForm({
        defaultValues: { delivery: 'express' },
      });

      errorType = errors.delivery?.type;

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          {['standard', 'pickup', 'express'].map((value) => (
            <Option
              key={value}
              register={register}
              required={required}
              validate={validate}
              value={value}
            />
          ))}
          <button>Submit</button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
        </form>
      );
    }

    const click = (name: string) =>
      fireEvent.click(screen.getByRole('button', { name }));
    const pick = (name: string) =>
      fireEvent.click(screen.getByRole('radio', { name }));
    const siblingRenders = () => [renders.standard, renders.pickup];

    beforeEach(() => {
      output = undefined;
      errorType = undefined;
      renders = {};
    });

    it('should use a pick made after the removal', async () => {
      render(<Component />);
      const before = siblingRenders();

      click('Hide express');
      await act(async () => {});
      pick('standard');
      click('Submit');

      await waitFor(() => expect(output).toEqual({ delivery: 'standard' }));

      pick('pickup');
      click('Submit');

      await waitFor(() => expect(output).toEqual({ delivery: 'pickup' }));
      expect(siblingRenders()).toEqual(before);
    });

    it('should submit the retained value', async () => {
      render(<Component />);
      const before = siblingRenders();

      click('Hide express');
      click('Submit');

      await waitFor(() => expect(output).toEqual({ delivery: 'express' }));
      expect(siblingRenders()).toEqual(before);
    });

    it('should fail the required rule on submit', async () => {
      render(<Component required />);
      const before = siblingRenders();

      click('Hide express');
      await act(async () => {});
      click('Submit');

      await waitFor(() => expect(errorType).toBe('required'));
      expect(output).toBeUndefined();
      expect(siblingRenders()).toEqual(before);
    });

    it('should update isValid without another event', async () => {
      render(<Component required />);

      expect(await screen.findByText('valid')).toBeVisible();
      const before = siblingRenders();

      click('Hide express');

      expect(await screen.findByText('invalid')).toBeVisible();
      expect(siblingRenders()).toEqual(before);
    });

    it('should keep the other options after one sibling renders alone', async () => {
      render(<Component />);
      const [standard, pickup] = siblingRenders();

      await act(async () => {
        click('Hide express');
      });
      click('Render standard');
      pick('pickup');
      click('Submit');

      await waitFor(() => expect(output).toEqual({ delivery: 'pickup' }));
      expect(siblingRenders()).toEqual([standard + 1, pickup]);
    });

    it('should validate once after the removal', async () => {
      const validate = jest.fn(() => true);
      render(<Component validate={validate} />);
      expect(await screen.findByText('valid')).toBeVisible();
      validate.mockClear();

      click('Hide express');
      await act(async () => {});

      expect(validate).toHaveBeenCalledTimes(1);
    });
  });

  it('should keep the radio ref when the form is not in the document', async () => {
    let output: unknown;

    function Component() {
      const { register, handleSubmit } = useForm({
        defaultValues: { delivery: 'express' },
      });

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          <input
            {...register('delivery', { required: true })}
            type="radio"
            value="express"
          />
        </form>
      );
    }

    const { container, rerender } = render(<Component />, {
      container: document.createElement('div'),
    });
    rerender(<Component />);
    await act(async () => {});

    fireEvent.submit(container.querySelector('form')!);

    await waitFor(() => expect(output).toEqual({ delivery: 'express' }));
  });

  describe('when a checked checkbox option is removed', () => {
    let output: unknown;
    let errorType: unknown;

    function Component({ required = false }: { required?: boolean }) {
      const {
        register,
        handleSubmit,
        formState: { errors, isValid },
      } = useForm({
        defaultValues: { toppings: ['cheese'] },
      });
      const [options, setOptions] = React.useState([
        'pepperoni',
        'mushrooms',
        'cheese',
      ]);

      errorType = errors.toppings?.type;

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          {options.map((option) => (
            <input
              key={option}
              {...register('toppings', { required })}
              type="checkbox"
              value={option}
              aria-label={option}
            />
          ))}
          <button type="button" onClick={() => setOptions(options.slice(0, 2))}>
            Remove cheese
          </button>
          <button>Submit</button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
        </form>
      );
    }

    beforeEach(() => {
      output = undefined;
      errorType = undefined;
    });

    it('should submit the retained value when optional', async () => {
      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'Remove cheese' }));
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(output).toEqual({ toppings: ['cheese'] }));
    });

    it('should drop the removed value when another option is checked', async () => {
      render(<Component />);

      fireEvent.click(screen.getByRole('button', { name: 'Remove cheese' }));
      await act(async () => {});
      fireEvent.click(screen.getByRole('checkbox', { name: 'pepperoni' }));
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(output).toEqual({ toppings: ['pepperoni'] }));
    });

    it('should update isValid and fail the required rule', async () => {
      render(<Component required />);

      expect(await screen.findByText('valid')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'Remove cheese' }));

      expect(await screen.findByText('invalid')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => expect(errorType).toBe('required'));
      expect(output).toBeUndefined();
    });
  });

  describe('when a checked checkbox unmounts without its siblings rendering', () => {
    let output: unknown;
    let errorType: unknown;
    let renders: Record<string, number>;

    const Option = React.memo(function Option({
      name,
      register,
      required,
      validate,
    }: {
      name: string;
      register: ReturnType<typeof useForm<{ toppings: string[] }>>['register'];
      required?: boolean;
      validate?: () => boolean;
    }) {
      renders[name] = (renders[name] || 0) + 1;

      return (
        <input
          {...register('toppings', { required, validate })}
          type="checkbox"
          value={name}
          aria-label={name}
        />
      );
    });

    function Component({
      initialOptions = ['pepperoni', 'mushrooms', 'cheese'],
      required = false,
      validate,
    }: {
      initialOptions?: string[];
      required?: boolean;
      validate?: () => boolean;
    }) {
      const {
        register,
        handleSubmit,
        formState: { errors, isValid },
      } = useForm({
        defaultValues: { toppings: ['cheese'] },
      });
      const [showCheese, setShowCheese] = React.useState(true);

      errorType = errors.toppings?.type;

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          {initialOptions
            .filter((option) => option !== 'cheese' || showCheese)
            .map((option) => (
              <Option
                key={option}
                name={option}
                register={register}
                required={required}
                validate={validate}
              />
            ))}
          <button type="button" onClick={() => setShowCheese(false)}>
            Hide cheese
          </button>
          <button>Submit</button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
        </form>
      );
    }

    const click = (name: string) =>
      fireEvent.click(screen.getByRole('button', { name }));
    const toggle = (name: string) =>
      fireEvent.click(screen.getByRole('checkbox', { name }));
    const siblingRenders = () => [renders.pepperoni, renders.mushrooms];

    beforeEach(() => {
      output = undefined;
      errorType = undefined;
      renders = {};
    });

    it('should drop the removed option when picking another', async () => {
      render(<Component />);
      const before = siblingRenders();

      click('Hide cheese');
      await act(async () => {});
      toggle('pepperoni');
      click('Submit');

      await waitFor(() => expect(output).toEqual({ toppings: ['pepperoni'] }));
      expect(siblingRenders()).toEqual(before);
    });

    it('should keep the remaining option as an array when reduced to one', async () => {
      render(<Component initialOptions={['pepperoni', 'cheese']} />);

      click('Hide cheese');
      await act(async () => {});
      toggle('pepperoni');
      toggle('pepperoni');
      click('Submit');

      await waitFor(() => expect(output).toEqual({ toppings: [] }));
    });

    it('should update isValid and fail required on submit', async () => {
      render(<Component required />);

      expect(await screen.findByText('valid')).toBeVisible();
      const before = siblingRenders();

      click('Hide cheese');

      expect(await screen.findByText('invalid')).toBeVisible();

      click('Submit');

      await waitFor(() => expect(errorType).toBe('required'));
      expect(output).toBeUndefined();
      expect(siblingRenders()).toEqual(before);
    });

    it('should validate once after removal', async () => {
      const validate = jest.fn(() => true);
      render(<Component validate={validate} />);
      expect(await screen.findByText('valid')).toBeVisible();
      validate.mockClear();

      click('Hide cheese');
      await act(async () => {});

      expect(validate).toHaveBeenCalledTimes(1);
    });
  });

  it('should keep a single checkbox with array defaults valid without extra checks on rerender', async () => {
    const validate = jest.fn(() => true);

    function Component() {
      const {
        register,
        formState: { isValid },
      } = useForm({
        defaultValues: { toppings: ['cheese'] },
      });
      const [, setCount] = React.useState(0);

      return (
        <form>
          <input
            {...register('toppings', { validate })}
            type="checkbox"
            value="cheese"
          />
          <button type="button" onClick={() => setCount((c) => c + 1)}>
            Rerender
          </button>
          <p>{isValid ? 'valid' : 'invalid'}</p>
        </form>
      );
    }

    render(<Component />);
    expect(await screen.findByText('valid')).toBeVisible();
    validate.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Rerender' }));
    await act(async () => {});

    expect(validate).not.toHaveBeenCalled();
  });

  it('should keep the checkbox ref when the form is not in the document', async () => {
    let output: unknown;

    function Component() {
      const { register, handleSubmit } = useForm({
        defaultValues: { toppings: ['cheese'] },
      });

      return (
        <form onSubmit={handleSubmit((data) => (output = data))}>
          <input
            {...register('toppings', { required: true })}
            type="checkbox"
            value="cheese"
          />
        </form>
      );
    }

    const { container, rerender } = render(<Component />, {
      container: document.createElement('div'),
    });
    rerender(<Component />);
    await act(async () => {});

    fireEvent.submit(container.querySelector('form')!);

    await waitFor(() => expect(output).toEqual({ toppings: ['cheese'] }));
  });

  describe('when defaultValue is provided', () => {
    it('check checkbox by default when value matches', async () => {
      type FormValues = Partial<{
        checkbox: string;
      }>;

      function Component() {
        const { register } = useForm<FormValues>({
          defaultValues: {
            checkbox: 'A',
          },
        });

        return (
          <form>
            <input {...register('checkbox')} type="checkbox" value="A" />
            <button />
          </form>
        );
      }

      render(<Component />);

      expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(
        true,
      );
    });

    it('not check checkboxes when defaultValue is empty array', async () => {
      type FormValues = Partial<{
        checkbox: string[];
      }>;

      function Component() {
        const { register } = useForm<FormValues>({
          defaultValues: {
            checkbox: [],
          },
        });

        return (
          <form>
            <input {...register('checkbox')} type="checkbox" value="A" />
            <button />
          </form>
        );
      }

      render(<Component />);

      expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(
        false,
      );
    });

    it('only check checkboxes when array defaultValue includes input value', async () => {
      type FormValues = Partial<{
        checkbox: string[];
      }>;

      function Component() {
        const { register } = useForm<FormValues>({
          defaultValues: {
            checkbox: ['B'],
          },
        });

        return (
          <form>
            <input
              {...register('checkbox')}
              type="checkbox"
              value="A"
              aria-label="checkbox-A"
            />
            <input {...register('checkbox')} type="checkbox" value="B" />
            <button />
          </form>
        );
      }

      render(<Component />);

      expect(
        (screen.getByLabelText('checkbox-A') as HTMLInputElement).checked,
      ).toBe(false);
    });
  });

  it('remove input value and reference with shouldUnregister: true', () => {
    type FormValue = {
      test: string;
    };
    const watchedValue: FormValue[] = [];
    const Component = () => {
      const { register, watch } = useForm<FormValue>({
        defaultValues: {
          test: 'bill',
        },
      });
      const [show, setShow] = React.useState(true);
      watchedValue.push(watch());

      return (
        <>
          {show && <input {...register('test', { shouldUnregister: true })} />}
          <button onClick={() => setShow(false)}>hide</button>
        </>
      );
    };

    render(<Component />);

    expect(watchedValue[watchedValue.length - 1]).toEqual({ test: 'bill' });

    fireEvent.click(screen.getByRole('button'));

    // Let's check all values of renders with implicitly the number of render (for each value)
    expect(watchedValue).toEqual([
      {
        test: 'bill',
      },
      {
        test: 'bill',
      },
      {
        test: 'bill',
      },
      {},
    ]);
  });

  it('keep defaultValue with shouldUnregister: true when input unmounts', () => {
    type FormValue = {
      test: string;
    };

    const Component = () => {
      const { register } = useForm<FormValue>({
        defaultValues: {
          test: 'bill',
        },
        shouldUnregister: true,
      });
      const [show, setShow] = React.useState(true);

      return (
        <>
          {show && <input {...register('test', { shouldUnregister: true })} />}
          <button onClick={() => setShow(!show)}>hide</button>
        </>
      );
    };

    render(<Component />);

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'bill',
    );

    fireEvent.click(screen.getByRole('button'));

    fireEvent.click(screen.getByRole('button'));

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
      'bill',
    );
  });

  it('skip register absent fields which are checkbox/radio inputs', async () => {
    let data: unknown;

    const App = () => {
      const { register, handleSubmit } = useForm({
        defaultValues: {
          test: ['1', '2', '3'],
          nested: {
            test: {},
            test1: [],
          },
        },
      });
      return (
        <form onSubmit={handleSubmit((d) => (data = d))}>
          <input type="checkbox" {...register('test')} value={'1'} />
          <input type="checkbox" {...register('test')} value={'2'} />
          <input type="checkbox" {...register('test')} value={'3'} />
          <button>Submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(data).toEqual({
        nested: {
          test: {},
          test1: [],
        },
        test: ['1', '2', '3'],
      }),
    );

    fireEvent.click(screen.getAllByRole('checkbox')[0]);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(data).toEqual({
        test: ['2', '3'],
        nested: {
          test: {},
          test1: [],
        },
      }),
    );
  });

  describe('register disabled', () => {
    it('return undefined for disabled inputs', async () => {
      let output = {};
      const defaultValues = {
        test: true,
      };

      function App() {
        const { register, handleSubmit } = useForm({
          defaultValues: defaultValues,
        });

        return (
          <form
            onSubmit={handleSubmit((values) => {
              output = values;
            })}
          >
            {[
              { value: 'test', label: 'test' },
              { value: 'test1', label: 'test1' },
            ].map((item) => (
              <input
                key={item.value}
                type="checkbox"
                {...register('test', {
                  disabled: true,
                })}
              />
            ))}
            <button type="submit">submit</button>
          </form>
        );
      }

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(output).toEqual({
        test: undefined,
      });
    });

    it('still show all inputs which has disabled set to true', async () => {
      let outputData: object = {};
      const watchedData: object[] = [];

      const Component = () => {
        const { register, handleSubmit, watch } = useForm<{
          test?: string;
          test1?: string;
          test2?: string;
          test3?: string;
          test4: string;
        }>();

        watchedData.push(watch());

        return (
          <form
            onSubmit={handleSubmit((data) => {
              outputData = data;
            })}
          >
            <input {...register('test')} disabled />
            <input
              disabled
              value={'test'}
              type={'checkbox'}
              {...register('test1')}
            />
            <input
              disabled
              value={'test'}
              type={'radio'}
              {...register('test2')}
            />
            <select {...register('test3')} disabled />
            <input {...register('test4')} data-testid={'input'} />
            <button>Submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.change(screen.getByTestId('input'), {
        target: { value: '1234' },
      });

      fireEvent.click(screen.getByRole('button'));

      expect(watchedData).toStrictEqual([
        {},
        {
          test: '',
          test1: false,
          test2: null,
          test3: '',
          test4: '',
        },
        {
          test: '',
          test1: false,
          test2: null,
          test3: '',
          test4: '1234',
        },
      ]);

      await waitFor(() =>
        expect(outputData).toStrictEqual({
          test: '',
          test1: false,
          test2: null,
          test3: '',
          test4: '1234',
        }),
      );
    });

    it('validate value after toggling enabled/disabled on input', async () => {
      const defaultValue = 'Test';
      const validate = jest.fn();
      const submit = jest.fn();
      const onSubmit = (values: unknown) => {
        submit(values);
      };

      const App = () => {
        const [editable, setEditable] = React.useState(false);
        const { register, handleSubmit } = useForm();

        return (
          <form onSubmit={handleSubmit(onSubmit)}>
            <input
              defaultValue={defaultValue}
              {...register('test', { validate, disabled: !editable })}
            />
            <button type="button" onClick={() => setEditable(!editable)}>
              Toggle Edit
            </button>
            <button type="submit">Submit</button>
          </form>
        );
      };

      render(<App />);

      expect(validate).toHaveBeenCalledTimes(0);

      fireEvent.click(screen.getByText('Toggle Edit'));
      fireEvent.click(screen.getByText('Submit'));

      expect(validate).toHaveBeenCalledWith(defaultValue, { test: 'Test' });
      await waitFor(() =>
        expect(submit).toHaveBeenCalledWith({ test: defaultValue }),
      );

      fireEvent.click(screen.getByText('Toggle Edit'));
      fireEvent.click(screen.getByText('Submit'));

      await waitFor(() =>
        expect(submit).toHaveBeenCalledWith({ test: undefined }),
      );
    });

    it('not throw errors with disabled input', async () => {
      const message = 'Must have at least one checked!';

      function Checkbox() {
        const { register } = useFormContext();

        return (
          <>
            <p>
              Must select:
              <input
                type="checkbox"
                value="test"
                {...register('test', {
                  disabled: false,
                  validate: (value) => {
                    return value && value.length > 0 ? true : message;
                  },
                })}
              />
              A
            </p>
          </>
        );
      }

      function App() {
        const formMethods = useForm({
          mode: 'onSubmit',
          defaultValues: { test: '' },
        });
        const { handleSubmit, formState } = formMethods;

        return (
          <>
            <FormProvider {...formMethods}>
              <form onSubmit={handleSubmit(noop)}>
                <Checkbox />
                <button>Submit</button>
                <p>{formState.errors.test?.message}</p>
              </form>
            </FormProvider>
          </>
        );
      }

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText(message)).toBeVisible();

      fireEvent.click(screen.getByRole('checkbox'));
      fireEvent.click(screen.getByRole('button'));
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(screen.queryByText(message)).not.toBeInTheDocument(),
      );
    });

    it('affect a group of checked attribute with disabled attribute', () => {
      const App = () => {
        const { register } = useForm();
        const options = [
          { checked: false, disabled: false, value: 'test' },
          { checked: true, disabled: true, value: 'test1' },
          { checked: false, disabled: false, value: 'test2' },
        ];

        return (
          <>
            {options.map((option, index) => {
              return (
                <div key={index}>
                  <input
                    {...register('test')}
                    type="checkbox"
                    disabled={option.disabled}
                    value={option.value}
                    defaultChecked={option.checked}
                    data-testid={'checkbox' + index}
                  />
                </div>
              );
            })}
          </>
        );
      };

      render(<App />);

      expect(
        (screen.getByTestId('checkbox0') as HTMLInputElement).checked,
      ).toBeFalsy();
      expect(
        (screen.getByTestId('checkbox1') as HTMLInputElement).checked,
      ).toBeTruthy();
      expect(
        (screen.getByTestId('checkbox2') as HTMLInputElement).checked,
      ).toBeFalsy();
    });

    it('affect a single checked attribute with disabled attribute', () => {
      const App = () => {
        const { register } = useForm<{
          test: boolean;
          test1: boolean;
          test2: boolean;
        }>({
          defaultValues: {
            test: true,
            test1: true,
          },
        });

        return (
          <div>
            <input
              {...register('test')}
              type="checkbox"
              disabled={true}
              data-testid="checkbox1"
            />
            <input
              {...register('test1')}
              type="checkbox"
              disabled={true}
              data-testid="checkbox2"
            />
            <input
              {...register('test2')}
              type="checkbox"
              disabled={true}
              defaultChecked={true}
              data-testid="checkbox3"
            />
          </div>
        );
      };

      render(<App />);

      expect(
        (screen.getByTestId('checkbox1') as HTMLInputElement).checked,
      ).toBeTruthy();
      expect(
        (screen.getByTestId('checkbox2') as HTMLInputElement).checked,
      ).toBeTruthy();
      expect(
        (screen.getByTestId('checkbox3') as HTMLInputElement).checked,
      ).toBeTruthy();
    });

    it('work correctly with toggle disabled attribute and validation', async () => {
      type FormValues = {
        test: string;
      };

      function Input({
        disabled,
        register,
      }: {
        disabled: boolean;
        register: UseFormRegister<FormValues>;
      }) {
        const options = {
          disabled,
          validate: (value: string) => {
            return value && value.length > 0
              ? true
              : 'Must have at least one checked!';
          },
        };

        return (
          <input type="checkbox" value="a" {...register('test', options)} />
        );
      }

      const App = () => {
        const [value, setValue] = React.useState({});
        const [disabled, setDisabled] = React.useState(false);
        const {
          register,
          handleSubmit,
          formState: { errors },
        } = useForm<FormValues>();

        return (
          <form onSubmit={handleSubmit(setValue)}>
            <Input register={register} disabled={disabled} />
            {errors.test && <p>error</p>}
            <button type={'button'} onClick={() => setDisabled(!disabled)}>
              setDisabled
            </button>
            <button>submit</button>
            <p>{JSON.stringify(value)}</p>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(await screen.findByText('{"test":"a"}')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'setDisabled' }));

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(await screen.findByText('{}')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'setDisabled' }));

      fireEvent.click(screen.getByRole('button', { name: 'submit' }));

      expect(await screen.findByText('{"test":"a"}')).toBeVisible();
    });

    it('update isValid when toggling disabled state with required field in onChange mode', async () => {
      let isValidValue = false;

      const App = () => {
        const [disableFirstName, setDisableFirstName] = React.useState(false);
        const {
          register,
          formState: { isValid },
          handleSubmit,
        } = useForm({
          mode: 'onChange',
          defaultValues: {
            firstName: '',
            lastName: '',
          },
        });

        // Track isValid changes
        React.useEffect(() => {
          isValidValue = isValid;
        }, [isValid]);

        const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
          setDisableFirstName(event.currentTarget.checked);
        };

        return (
          <form onSubmit={handleSubmit(() => {})}>
            <input
              {...register('firstName', {
                required: true,
                disabled: disableFirstName,
              })}
              placeholder="First Name"
              data-testid="firstName"
            />
            <input
              {...register('lastName')}
              placeholder="Last Name"
              data-testid="lastName"
            />
            <input
              id="disable"
              type="checkbox"
              onChange={handleChange}
              data-testid="toggle-disabled"
            />
            <p data-testid="isValid">{isValid ? 'valid' : 'invalid'}</p>
          </form>
        );
      };

      render(<App />);

      // Initially invalid - firstName is required and empty
      await waitFor(() => expect(isValidValue).toBe(false));

      // Toggle to disable firstName - should become valid (disabled fields skip validation)
      fireEvent.click(screen.getByTestId('toggle-disabled'));
      await waitFor(() => expect(isValidValue).toBe(true));

      // Toggle back to enable firstName - should become invalid again (field is still empty)
      fireEvent.click(screen.getByTestId('toggle-disabled'));
      await waitFor(() => expect(isValidValue).toBe(false));

      // Fill firstName - should become valid
      fireEvent.change(screen.getByTestId('firstName'), {
        target: { value: 'test' },
      });
      await waitFor(() => expect(isValidValue).toBe(true));

      // Disable again - should stay valid
      fireEvent.click(screen.getByTestId('toggle-disabled'));
      await waitFor(() => expect(isValidValue).toBe(true));
    });
  });

  describe('register valueAs', () => {
    it('return number value with valueAsNumber', async () => {
      let output = {};
      const Component = () => {
        const { register, handleSubmit } = useForm<{
          test: number;
          test1: boolean;
        }>();

        return (
          <form onSubmit={handleSubmit((data) => (output = data))}>
            <input {...register('test', { valueAsNumber: true })} />
            <input
              {...register('test1', {
                setValueAs: (value: string) => value === 'true',
              })}
            />
            <button>submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.input(screen.getAllByRole('textbox')[0], {
        target: {
          value: '12345',
        },
      });

      fireEvent.input(screen.getAllByRole('textbox')[1], {
        target: {
          value: 'true',
        },
      });

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(output).toEqual({ test: 12345, test1: true }));
    });

    it('return undefined value with setValueAs', async () => {
      let output = {};
      const Component = () => {
        const { register, handleSubmit } = useForm<{
          test: number;
        }>();

        return (
          <form onSubmit={handleSubmit((data) => (output = data))}>
            <input
              {...register('test', {
                setValueAs: (value: string) =>
                  value === '' ? undefined : +value,
              })}
              defaultValue={12345}
            />
            <button>submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: '',
        },
      });

      fireEvent.click(screen.getByRole('button'));

      expect(output).toEqual({ test: undefined });
    });

    it('return NaN when value is valid', async () => {
      let output = {};
      const Component = () => {
        const { register, handleSubmit } = useForm<{
          test: number;
        }>();

        return (
          <form onSubmit={handleSubmit((data) => (output = data))}>
            <input {...register('test', { valueAsNumber: true })} />
            <button>submit</button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.input(screen.getByRole('textbox'), {
        target: {
          value: '',
        },
      });

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(output).toEqual({ test: NaN }));
    });

    it('validate input before the valueAs', async () => {
      const Component = () => {
        const {
          register,
          formState: { errors },
        } = useForm<{
          test: number;
          test1: number;
        }>({
          mode: 'onChange',
        });

        return (
          <>
            <input
              {...register('test', {
                validate: (data) => {
                  return !isString(data);
                },
              })}
            />
            <span role="alert">{errors.test && 'Not number'}</span>

            <input
              {...register('test1', {
                valueAsNumber: true,
                min: 20,
              })}
            />
            <span role="alert">{errors.test1 && 'Number length'}</span>
          </>
        );
      };

      render(<Component />);

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: {
          value: '123',
        },
      });

      expect(await screen.findByText('Not number')).toBeVisible();

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: {
          value: '12',
        },
      });

      expect(await screen.findByText('Number length')).toBeVisible();
    });

    it('be able to validate against formValues', async () => {
      const App = () => {
        const {
          register,
          formState: { errors },
        } = useForm({
          mode: 'onChange',
          defaultValues: {
            test: '',
            test1: '',
          },
        });

        return (
          <>
            <input
              {...register('test', {
                validate: (data, formValues) => data === formValues.test1,
              })}
            />
            <span role="alert">{errors.test ? 'Not number' : 'No error'}</span>

            <input {...register('test1')} />
          </>
        );
      };

      render(<App />);

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: {
          value: '1',
        },
      });

      await waitFor(() => screen.findByText('Not number'));

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: {
          value: '11',
        },
      });

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: {
          value: '11',
        },
      });

      await waitFor(() => screen.findByText('No error'));
    });

    it('send valueAs fields to schema validation', () => {
      let output: any;

      const Component = () => {
        const { register, trigger } = useForm<{
          test: number;
          test1: any;
          test2: boolean;
        }>({
          resolver: (data) => {
            output = data;
            return {
              values: {
                test: 1,
                test1: 2,
                test2: true,
              },
              errors: {},
            };
          },
        });

        return (
          <form>
            <input {...register('test', { valueAsNumber: true })} />
            <input {...register('test1', { valueAsDate: true })} />
            <input
              {...register('test2', { setValueAs: (data) => data === 'test' })}
            />
            <button type="button" onClick={() => trigger()}>
              trigger
            </button>
          </form>
        );
      };

      render(<Component />);

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: { value: 1 },
      });
      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: { value: '1990' },
      });
      fireEvent.change(screen.getAllByRole('textbox')[2], {
        target: { value: 'test' },
      });

      fireEvent.click(screen.getByRole('button'));

      expect(output).toEqual({
        test: 1,

        test1: new Date('1990'),
        test2: true,
      });
    });

    it('send valueAs fields to in build validator', async () => {
      const Component = () => {
        const {
          register,
          trigger,
          formState: { errors },
        } = useForm({
          mode: 'onChange',
        });

        return (
          <>
            <input
              {...register('test', {
                validate: (value) => {
                  return value === 1;
                },
                valueAsNumber: true,
              })}
            />
            {errors.test && <p>test error</p>}
            <input
              {...register('test1', {
                validate: (value) => {
                  return value === 1;
                },
                setValueAs: (value) => parseInt(value),
              })}
            />
            {errors.test1 && <p>test1 error</p>}
            <button onClick={() => trigger()}>trigger</button>
          </>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('test error')).toBeVisible();
      expect(screen.getByText('test1 error')).toBeVisible();

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: {
          value: '1',
        },
      });

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: {
          value: '1',
        },
      });

      await waitForElementToBeRemoved(screen.queryByText('test error'));
      expect(screen.queryByText('test1 error')).not.toBeInTheDocument();
    });

    it('send valueAs fields to resolver', async () => {
      const Component = () => {
        const resolver: Resolver<{ test: number; test1: number }> = async (
          data,
        ): Promise<ResolverResult<{ test: number; test1: number }>> => {
          const valid = !(isNaN(data.test) && isNaN(data.test1));

          if (valid) {
            return {
              values: {
                test: 1,
                test1: 2,
              },
              errors: {},
            };
          }

          return {
            values: {},
            errors: {
              test: {
                type: 'error',
                message: 'issue',
              },
              test1: {
                type: 'error',
                message: 'issue',
              },
            },
          };
        };

        const {
          register,
          trigger,
          formState: { errors },
        } = useForm<{
          test: number;
          test1: number;
        }>({
          mode: 'onChange',
          resolver,
        });

        return (
          <>
            <input
              {...register('test', {
                validate: (value) => value === 1,
                valueAsNumber: true,
              })}
            />
            {errors.test && <p>test error</p>}
            <input
              {...register('test1', {
                validate: (value) => value === 1,
                setValueAs: (value) => parseInt(value),
              })}
            />
            {errors.test1 && <p>test1 error</p>} {/* also fixed bug here */}
            <button onClick={() => trigger()}>trigger</button>
          </>
        );
      };

      render(<Component />);

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('test error')).toBeVisible();
      expect(screen.getByText('test1 error')).toBeVisible();

      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: { value: '1' },
      });

      fireEvent.change(screen.getAllByRole('textbox')[1], {
        target: { value: '1' },
      });

      await waitForElementToBeRemoved(screen.queryByText('test error'));
      expect(screen.queryByText('test1 error')).not.toBeInTheDocument();
    });

    it('still validate with an error existed', async () => {
      function App() {
        const {
          register,
          handleSubmit,
          setError,
          formState: { errors },
        } = useForm<{ firstName: string }>();
        const { name, ref, onBlur, onChange } = register('firstName');

        return (
          <form
            onSubmit={handleSubmit(() => {
              setError('firstName', {
                type: 'manual',
                message: 'Empty',
              });
            })}
          >
            <input
              placeholder="First Name"
              name={name}
              ref={ref}
              onBlur={onBlur}
              onChange={onChange}
            />
            {errors.firstName && <div>{errors.firstName.message}</div>}
            <input type="submit" />
          </form>
        );
      }

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      expect(await screen.findByText('Empty')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: {
          value: 'test',
        },
      });

      await waitForElementToBeRemoved(screen.queryByText('Empty'));
    });
  });

  it('not register nested input', () => {
    const watchedValue: unknown[] = [];
    let inputs: unknown;

    const Checkboxes = ({
      value,
      onChange,
    }: {
      value: boolean[];
      onChange: (value: boolean[]) => void;
    }) => {
      const [checkboxValue, setCheckboxValue] = React.useState(value);

      return (
        <div>
          {value.map((_, index) => (
            <input
              key={index}
              onChange={(e) => {
                const updatedValue = checkboxValue.map((item, i) => {
                  if (index === i) {
                    return e.target.checked;
                  }
                  return item;
                });

                setCheckboxValue(updatedValue);
                onChange(updatedValue);
              }}
              type="checkbox"
              checked={checkboxValue[index]}
            />
          ))}
        </div>
      );
    };

    function App() {
      const { control, watch } = useForm({
        defaultValues: {
          test: [true, false, false],
        },
      });
      inputs = control._fields;
      watchedValue.push(watch());

      return (
        <form>
          <Controller
            name="test"
            control={control}
            render={({ field }) => (
              <Checkboxes onChange={field.onChange} value={field.value} />
            )}
          />
          <input type="submit" />
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getAllByRole('checkbox')[0]);

    expect(watchedValue).toEqual([
      { test: [true, false, false] },
      { test: [true, false, false] },
      { test: [false, false, false] },
    ]);

    expect(inputs).toEqual({
      test: {
        _f: {
          _c: true,
          mount: true,
          name: 'test',
          ref: {
            name: 'test',
          },
          value: [false, false, false],
        },
      },
    });
  });

  describe('when setValueAs is presented with inputs', () => {
    it('not update inputs correctly with useForm defaultValues', () => {
      const App = () => {
        const { register } = useForm({
          defaultValues: {
            test: '1234',
          },
        });
        return (
          <form>
            <input
              {...register('test', { setValueAs: (value) => value + '5' })}
            />
          </form>
        );
      };

      render(<App />);

      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        '1234',
      );
    });

    it('not update inputs correctly with reset', () => {
      const App = () => {
        const { register, reset } = useForm();

        React.useEffect(() => {
          reset({
            test: '1234',
          });
        }, [reset]);

        return (
          <form>
            <input
              {...register('test', { setValueAs: (value) => value + '5' })}
            />
          </form>
        );
      };

      render(<App />);

      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        '1234',
      );
    });

    it('populate input as string and submit as datetime object ', async () => {
      let submitData: unknown;

      const App = () => {
        const { register, handleSubmit } = useForm<{
          test: Date | string;
        }>({
          defaultValues: {
            test: '2020-10-10',
          },
        });

        return (
          <form
            onSubmit={handleSubmit((data) => {
              submitData = data;
            })}
          >
            <input {...register('test', { valueAsDate: true })} />
            <button>Submit</button>
          </form>
        );
      };

      render(<App />);

      expect((screen.getByRole('textbox') as HTMLInputElement).value).toEqual(
        '2020-10-10',
      );

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(submitData).toEqual({
          test: new Date('2020-10-10'),
        }),
      );
    });
  });

  it('not throw error when register with non input ref', () => {
    const App = () => {
      const { register } = useForm();

      return (
        <div {...register('test')}>
          <h1>test</h1>
        </div>
      );
    };

    render(<App />);
  });

  it('be able to register input/textarea/select when embedded deeply', async () => {
    let submitData: unknown;

    const Select = React.forwardRef<HTMLDivElement>((_, ref) => {
      return (
        <div ref={ref}>
          <select data-testid="select">
            <option value={''}></option>
            <option value={'select'}>select</option>
          </select>
        </div>
      );
    });

    Select.displayName = 'Select';

    const Input = React.forwardRef<HTMLDivElement>((_, ref) => {
      return (
        <div ref={ref}>
          <input data-testid="input" />
        </div>
      );
    });

    Input.displayName = 'Input';

    const Textarea = React.forwardRef<HTMLDivElement>((_, ref) => {
      return (
        <div ref={ref}>
          <textarea data-testid="textarea" />
        </div>
      );
    });

    Textarea.displayName = 'Textarea';

    const App = () => {
      const { register, handleSubmit } = useForm({
        defaultValues: {
          input: 'input',
          select: 'select',
          textarea: 'textarea',
        },
      });

      return (
        <form
          onSubmit={handleSubmit((data) => {
            submitData = data;
          })}
        >
          <Input {...register('input')} />
          <Select {...register('select')} />
          <Textarea {...register('textarea')} />
          <button>submit</button>
        </form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(submitData).toEqual({
        input: 'input',
        select: 'select',
        textarea: 'textarea',
      }),
    );

    expect((screen.getByTestId('input') as HTMLInputElement).value).toEqual(
      'input',
    );
    expect((screen.getByTestId('select') as HTMLSelectElement).value).toEqual(
      'select',
    );
    expect(
      (screen.getByTestId('textarea') as HTMLTextAreaElement).value,
    ).toEqual('textarea');
  });

  it('trigger deps validation', async () => {
    const App = () => {
      const { register, getValues, formState } = useForm<{
        firstName: string;
        lastName: string;
      }>({
        mode: 'onChange',
      });

      return (
        <div>
          <input
            {...register('firstName', {
              validate: (value) => {
                return getValues('lastName') === value;
              },
            })}
          />
          {formState.errors.firstName && <p>error</p>}
          <input {...register('lastName', { deps: ['firstName'] })} />
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: {
        value: 'test',
      },
    });

    expect(await screen.findByText('error')).toBeVisible();

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: {
        value: 'test',
      },
    });

    await waitForElementToBeRemoved(screen.queryByText('error'));
  });

  it('trigger deps validation with schema validation', async () => {
    const App = () => {
      type Form = {
        firstName: string;
        lastName: string;
      };

      const resolver: Resolver<Form> = async (
        values,
      ): Promise<ResolverResult<Form>> => {
        const isValid = values.firstName === values.lastName;

        if (isValid) {
          return {
            values: {
              firstName: values.firstName,
              lastName: values.lastName,
            },
            errors: {},
          };
        }

        return {
          values: {},
          errors: {
            firstName: {
              type: 'error',
            },
            lastName: {
              type: 'error',
            },
          } as FieldErrors<Form>,
        };
      };

      const { register, formState } = useForm<Form>({
        mode: 'onChange',
        resolver,
      });

      return (
        <div>
          <input {...register('firstName')} />
          {formState.errors.firstName && <p>firstName error</p>}
          <input {...register('lastName', { deps: ['firstName'] })} />
          {formState.errors.lastName && <p>lastName error</p>}
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'test' },
    });

    expect(await screen.findByText('firstName error')).toBeVisible();

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'test1' },
    });

    expect(await screen.findByText('lastName error')).toBeVisible();

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'test' },
    });

    await waitFor(() =>
      expect(screen.queryByText(/error/)).not.toBeInTheDocument(),
    );
  });

  it('revalidate deps on setValue with shouldValidate', async () => {
    const App = () => {
      const { register, setValue, getValues, formState } = useForm<{
        password: string;
        confirmPassword: string;
      }>({
        mode: 'onChange',
      });

      return (
        <div>
          <input
            {...register('password', {
              deps: ['confirmPassword'],
              required: true,
            })}
          />
          <input
            {...register('confirmPassword', {
              validate: (value, formValues) =>
                value === formValues.password || 'passwords do not match',
            })}
          />
          {formState.errors.confirmPassword && <p>passwords do not match</p>}
          <button
            type={'button'}
            onClick={() =>
              setValue('password', getValues('confirmPassword'), {
                shouldValidate: true,
              })
            }
          >
            match password
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'secret' },
    });

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'other' },
    });

    expect(await screen.findByText('passwords do not match')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'match password' }));

    await waitFor(() =>
      expect(
        screen.queryByText('passwords do not match'),
      ).not.toBeInTheDocument(),
    );
  });

  it('revalidate deps on setValue with shouldValidate and resolver', async () => {
    type Form = {
      password: string;
      confirmPassword: string;
    };

    const resolver: Resolver<Form> = async (values) => {
      const errors: FieldErrors<Form> = {};

      if (values.confirmPassword !== values.password) {
        errors.confirmPassword = {
          type: 'validate',
          message: 'passwords do not match',
        };
      }

      return {
        values,
        errors,
      };
    };

    const App = () => {
      const { register, setValue, getValues, formState } = useForm<Form>({
        mode: 'onChange',
        resolver,
      });

      return (
        <div>
          <input {...register('password', { deps: ['confirmPassword'] })} />
          <input {...register('confirmPassword')} />
          {formState.errors.confirmPassword && <p>passwords do not match</p>}
          <button
            type={'button'}
            onClick={() =>
              setValue('password', getValues('confirmPassword'), {
                shouldValidate: true,
              })
            }
          >
            match password
          </button>
        </div>
      );
    };

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'secret' },
    });

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'other' },
    });

    expect(await screen.findByText('passwords do not match')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'match password' }));

    await waitFor(() =>
      expect(
        screen.queryByText('passwords do not match'),
      ).not.toBeInTheDocument(),
    );
  });

  it('trigger custom onChange event', async () => {
    const onChange = jest.fn();

    const App = () => {
      const { register } = useForm();

      return (
        <form>
          <input {...register('test', { onChange })} />
        </form>
      );
    };

    render(<App />);

    fireEvent.blur(screen.getAllByRole('textbox')[0], {
      target: {
        value: 'value',
      },
    });

    expect(onChange).toHaveBeenCalledTimes(0);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: {
        value: 'value',
      },
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        bubbles: true,
        cancelable: false,
        currentTarget: null,
        type: 'change',
      }),
    );
  });

  it('trigger custom onBlur event', async () => {
    const onBlur = jest.fn();

    const App = () => {
      const { register } = useForm();

      return (
        <form>
          <input {...register('test', { onBlur })} />
        </form>
      );
    };

    render(<App />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: {
        value: 'value',
      },
    });

    expect(onBlur).toHaveBeenCalledTimes(0);

    fireEvent.blur(screen.getAllByRole('textbox')[0]);

    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledWith(
      expect.objectContaining({
        bubbles: true,
        cancelable: false,
        currentTarget: null,
        type: 'blur',
      }),
    );
  });

  it('not programmatically set input file value with FileList', async () => {
    function App() {
      const { register, watch } = useForm();
      const moreDetail = watch('toggle');

      return (
        <form>
          <input type="checkbox" {...register('toggle')} />

          {moreDetail && (
            <div>
              <label>Interests</label>
              <input
                type="file"
                {...register('Interests')}
                placeholder={'test'}
              />
            </div>
          )}
        </form>
      );
    }

    render(<App />);

    fireEvent.click(screen.getByRole('checkbox'));

    expect(await screen.findByPlaceholderText('test')).toBeVisible();

    fireEvent.click(screen.getByRole('checkbox'));

    await waitFor(() =>
      expect(screen.queryByPlaceholderText('test')).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('checkbox'));

    expect(await screen.findByPlaceholderText('test')).toBeVisible();
  });

  it('set value before custom onChange', () => {
    const test = jest.fn();

    const App = () => {
      const { register, getValues } = useForm();

      return (
        <input
          {...register('test', {
            onChange: () => {
              test(getValues());
            },
          })}
        />
      );
    };

    render(<App />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'test' },
    });

    expect(test).toHaveBeenCalledWith({
      test: 'test',
    });
  });

  describe('when onChange or onBlur replaces the value with setValue', () => {
    it('should not mark the field dirty when onChange clears it with setValue', () => {
      let formState!: { dirtyFields: object };
      let getValues!: () => { test?: string };
      const App = () => {
        const form = useForm<{ test?: string }>();
        formState = form.formState;
        getValues = form.getValues;

        return (
          <input
            {...form.register('test', {
              onChange: () => form.setValue('test', undefined),
            })}
          />
        );
      };

      render(<App />);
      formState.dirtyFields;

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });

      expect(getValues().test).toBeUndefined();
      expect(formState.dirtyFields).toEqual({});
    });

    it.each([
      ['built-in validation', undefined],
      [
        'resolver',
        async (values: { test: string }) =>
          values.test
            ? { values, errors: {} }
            : {
                values: {},
                errors: { test: { type: 'required', message: 'required' } },
              },
      ],
    ])('clear the error of the previous value with %s', async (_, resolver) => {
      const App = () => {
        const {
          register,
          setValue,
          handleSubmit,
          formState: { errors, isValid },
        } = useForm<{ test: string }>({
          defaultValues: { test: '' },
          resolver: resolver as Resolver<{ test: string }> | undefined,
        });

        return (
          <form onSubmit={handleSubmit(noop)}>
            <input
              {...register('test', {
                ...(resolver ? {} : { required: 'required' }),
                onChange: (event) =>
                  setValue('test', event.target.value.toUpperCase()),
              })}
            />
            <p>{errors.test ? errors.test.message : 'no error'}</p>
            <p>{isValid ? 'valid' : 'invalid'}</p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));
      expect(await screen.findByText('required')).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });

      expect(await screen.findByText('no error')).toBeVisible();
      expect(await screen.findByText('valid')).toBeVisible();
      expect(screen.getByRole('textbox')).toHaveValue('A');
    });

    it('show the error of the new value on blur', async () => {
      const App = () => {
        const {
          register,
          setValue,
          formState: { errors },
        } = useForm({ mode: 'onBlur', defaultValues: { test: '' } });

        return (
          <>
            <input
              {...register('test', {
                required: 'required',
                onBlur: (event) => setValue('test', event.target.value.trim()),
              })}
            />
            <p>{errors.test ? errors.test.message : 'no error'}</p>
          </>
        );
      };

      render(<App />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: '  ' },
      });
      fireEvent.blur(screen.getByRole('textbox'));

      expect(await screen.findByText('required')).toBeVisible();
    });

    it('keep the field pristine when the new value is the default value', async () => {
      const App = () => {
        const {
          register,
          setValue,
          formState: { isDirty, dirtyFields },
        } = useForm({ defaultValues: { test: '' } });

        return (
          <>
            <input
              {...register('test', {
                onChange: (event) =>
                  setValue('test', event.target.value.replace(/\D/g, '')),
              })}
            />
            <p>{JSON.stringify({ isDirty, dirtyFields })}</p>
          </>
        );
      };

      render(<App />);

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a' },
      });

      expect(screen.getByRole('textbox')).toHaveValue('');
      expect(
        await screen.findByText('{"isDirty":false,"dirtyFields":{}}'),
      ).toBeVisible();

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: 'a1' },
      });

      expect(
        await screen.findByText('{"isDirty":true,"dirtyFields":{"test":true}}'),
      ).toBeVisible();
    });

    it.each(['onSubmit', 'onChange'] as const)(
      'only validate the new value when setValue uses shouldValidate in %s mode',
      async (mode) => {
        const validate = jest.fn(
          (value: string) => value.length > 1 || 'too short',
        );

        const App = () => {
          const {
            register,
            setValue,
            formState: { errors },
          } = useForm({ mode, defaultValues: { test: '' } });

          return (
            <>
              <input
                {...register('test', {
                  validate,
                  onChange: (event) =>
                    setValue('test', event.target.value.toUpperCase(), {
                      shouldValidate: true,
                    }),
                })}
              />
              <p>{errors.test ? errors.test.message : 'no error'}</p>
            </>
          );
        };

        render(<App />);

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'a' },
        });

        expect(await screen.findByText('too short')).toBeVisible();

        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'ab' },
        });

        expect(await screen.findByText('no error')).toBeVisible();
        expect(screen.getByRole('textbox')).toHaveValue('AB');

        const validatedValues = validate.mock.calls.map(([value]) => value);
        expect(new Set(validatedValues)).toEqual(new Set(['A', 'AB']));
      },
    );

    it('not validate the reset value when onChange resets the form', async () => {
      const App = () => {
        const {
          register,
          reset,
          formState: { errors },
        } = useForm({ mode: 'onChange', defaultValues: { test: '' } });

        return (
          <>
            <input
              {...register('test', {
                required: 'required',
                onChange: () => reset(),
              })}
            />
            <p>{errors.test ? errors.test.message : 'no error'}</p>
          </>
        );
      };

      render(<App />);

      await act(async () => {
        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'a' },
        });
      });

      expect(screen.getByText('no error')).toBeVisible();
    });
  });

  it('stop enforcing a validation rule removed at runtime', async () => {
    const onValid = jest.fn();
    const onInvalid = jest.fn();

    const App = ({ required }: { required: boolean }) => {
      const { register, handleSubmit } = useForm<{ test: string }>({
        defaultValues: { test: '' },
      });

      return (
        <form onSubmit={handleSubmit(onValid, onInvalid)}>
          <input
            {...register('test', required ? { required: 'required' } : {})}
          />
          <button>submit</button>
        </form>
      );
    };

    const { rerender } = render(<App required={true} />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(onInvalid).toHaveBeenCalledTimes(1));
    expect(onValid).not.toHaveBeenCalled();

    rerender(<App required={false} />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() =>
      expect(onValid).toHaveBeenCalledWith({ test: '' }, expect.anything()),
    );
  });

  it('stop enforcing a validate function removed at runtime', async () => {
    let trigger: (() => Promise<boolean>) | undefined;

    const App = ({ withValidate }: { withValidate: boolean }) => {
      const { register, trigger: formTrigger } = useForm<{ test: string }>({
        defaultValues: { test: '' },
      });

      trigger = () => formTrigger('test');

      return (
        <input
          {...register(
            'test',
            withValidate ? { validate: () => 'invalid' } : {},
          )}
        />
      );
    };

    const { rerender } = render(<App withValidate={true} />);

    await act(async () => {
      await expect(trigger!()).resolves.toBe(false);
    });

    rerender(<App withValidate={false} />);

    await act(async () => {
      await expect(trigger!()).resolves.toBe(true);
    });
  });

  it('stop triggering deps removed at runtime', async () => {
    const App = ({ withDeps }: { withDeps: boolean }) => {
      const {
        register,
        formState: { errors },
      } = useForm<{ password: string; confirm: string }>({
        mode: 'onChange',
      });

      return (
        <div>
          <input
            {...register('password', withDeps ? { deps: ['confirm'] } : {})}
          />
          <input {...register('confirm', { required: 'required' })} />
          {errors.confirm && <p>{errors.confirm.message}</p>}
        </div>
      );
    };

    const { rerender } = render(<App withDeps={true} />);

    rerender(<App withDeps={false} />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'test' },
    });

    await act(async () => {});

    expect(screen.queryByText('required')).not.toBeInTheDocument();
  });

  describe('when a server-rendered input is edited before hydration', () => {
    it('keep the typed text as the field value', async () => {
      let methods: UseFormReturn<{ test: string }>;

      function App() {
        methods = useForm({ defaultValues: { test: 'default' } });
        return <input {...methods.register('test')} />;
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);
      const input = container.querySelector('input') as HTMLInputElement;
      input.value = 'typed';

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(input.value).toBe('typed');
      expect(methods!.getValues('test')).toBe('typed');
      expect(methods!.getFieldState('test').isDirty).toBe(true);
    });

    it('keep the typed text through the values reset with keepDirtyValues', async () => {
      let methods: UseFormReturn<{ test: string }>;

      function App() {
        methods = useForm({
          values: { test: 'server' },
          resetOptions: { keepDirtyValues: true },
        });
        return <input {...methods.register('test')} />;
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);
      const input = container.querySelector('input') as HTMLInputElement;
      input.value = 'typed';

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(input.value).toBe('typed');
      expect(methods!.getValues('test')).toBe('typed');
    });

    it('keep the checkbox state as the field value', async () => {
      let methods: UseFormReturn<{ test: boolean }>;

      function App() {
        methods = useForm({ defaultValues: { test: false } });
        return <input type="checkbox" {...methods.register('test')} />;
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);
      const checkbox = container.querySelector('input') as HTMLInputElement;
      checkbox.checked = true;

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(checkbox.checked).toBe(true);
      expect(methods!.getValues('test')).toBe(true);
    });

    it('keep the selected options as the field values', async () => {
      let methods: UseFormReturn<{ single: string; multiple: string[] }>;

      function App() {
        methods = useForm({
          defaultValues: { single: 'a', multiple: ['a'] },
        });
        return (
          <>
            <select {...methods.register('single')}>
              <option value="a">A</option>
              <option value="b">B</option>
              <option value="c">C</option>
            </select>
            <select multiple {...methods.register('multiple')}>
              <option value="a">A</option>
              <option value="b">B</option>
              <option value="c">C</option>
            </select>
          </>
        );
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);
      const [single, multiple] = container.querySelectorAll('select');
      single.value = 'c';
      multiple.options[1].selected = true;
      multiple.options[2].selected = true;

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(single.value).toBe('c');
      expect(methods!.getValues()).toEqual({
        single: 'c',
        multiple: ['b', 'c'],
      });
      expect(methods!.getFieldState('single').isDirty).toBe(true);
      expect(methods!.getFieldState('multiple').isDirty).toBe(true);
    });

    it.each([true, false])(
      'still set the default value into an untouched select with optgroup disabled=%s',
      async (disabled) => {
        let methods: UseFormReturn<{ test: string }>;

        function App() {
          methods = useForm({ defaultValues: { test: 'c' } });
          return (
            <select {...methods.register('test')}>
              <optgroup label="Group" disabled={disabled}>
                <option value="a">A</option>
              </optgroup>
              <option value="b">B</option>
              <option value="c">C</option>
            </select>
          );
        }

        const container = document.createElement('div');
        container.innerHTML = renderToString(<App />);
        const select = container.querySelector('select') as HTMLSelectElement;

        expect(select.value).toBe(disabled ? 'b' : 'a');

        await act(async () => {
          hydrateRoot(container, <App />);
        });

        expect(select.value).toBe('c');
        expect(methods!.getValues('test')).toBe('c');
        expect(methods!.getFieldState('test').isDirty).toBe(false);
      },
    );

    it('keep a select edited before hydration when an optgroup is disabled', async () => {
      let methods: UseFormReturn<{ test: string }>;

      function App() {
        methods = useForm({ defaultValues: { test: 'c' } });
        return (
          <select {...methods.register('test')}>
            <optgroup label="Group" disabled>
              <option value="a">A</option>
            </optgroup>
            <option value="b">B</option>
            <option value="c">C</option>
            <option value="d">D</option>
          </select>
        );
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);
      const select = container.querySelector('select') as HTMLSelectElement;
      select.value = 'd';

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(select.value).toBe('d');
      expect(methods!.getValues('test')).toBe('d');
      expect(methods!.getFieldState('test').isDirty).toBe(true);
    });

    it.each([undefined, 'd'])(
      'respect a select with an explicitly selected option and pre-hydration value %s',
      async (editedValue) => {
        let methods: UseFormReturn<{ test: string }>;

        function App() {
          methods = useForm({ defaultValues: { test: 'c' } });
          return (
            <select {...methods.register('test')} defaultValue="b">
              <optgroup label="Group" disabled>
                <option value="a">A</option>
              </optgroup>
              <option value="b">B</option>
              <option value="c">C</option>
              <option value="d">D</option>
            </select>
          );
        }

        const container = document.createElement('div');
        container.innerHTML = renderToString(<App />);
        const select = container.querySelector('select') as HTMLSelectElement;

        expect(select.options[1].defaultSelected).toBe(true);
        if (editedValue) {
          select.value = editedValue;
        }

        await act(async () => {
          hydrateRoot(container, <App />);
        });

        expect(select.value).toBe(editedValue || 'c');
        expect(methods!.getValues('test')).toBe(editedValue || 'c');
        expect(methods!.getFieldState('test').isDirty).toBe(!!editedValue);
      },
    );

    it('still set the default values into selects nobody changed', async () => {
      let methods: UseFormReturn<{
        single: string;
        multiple: string[];
        listbox: string;
        placeholder: string;
      }>;

      function App() {
        methods = useForm({
          defaultValues: {
            single: 'b',
            multiple: ['b'],
            listbox: 'b',
            placeholder: 'b',
          },
        });
        return (
          <>
            <select {...methods.register('single')}>
              <option value="a">A</option>
              <option value="b">B</option>
            </select>
            <select multiple {...methods.register('multiple')}>
              <option value="a">A</option>
              <option value="b">B</option>
            </select>
            <select size={3} {...methods.register('listbox')}>
              <option value="a">A</option>
              <option value="b">B</option>
            </select>
            <select {...methods.register('placeholder')}>
              <option value="" disabled>
                Pick one
              </option>
              <option value="a">A</option>
              <option value="b">B</option>
            </select>
          </>
        );
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(methods!.getValues()).toEqual({
        single: 'b',
        multiple: ['b'],
        listbox: 'b',
        placeholder: 'b',
      });
      expect(methods!.formState.dirtyFields).toEqual({});
    });

    it('still set the default values into range and color inputs nobody changed', async () => {
      let methods: UseFormReturn<{
        text: string;
        range: string;
        color: string;
      }>;

      function App() {
        methods = useForm({
          defaultValues: { text: 'default', range: '35', color: '#ff0000' },
        });
        return (
          <>
            <input {...methods.register('text')} />
            <input type="range" {...methods.register('range')} />
            <input type="color" {...methods.register('color')} />
          </>
        );
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);
      const [text, range, color] = container.querySelectorAll('input');

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(text.value).toBe('default');
      expect(range.value).toBe('35');
      expect(color.value).toBe('#ff0000');
      expect(methods!.getValues()).toEqual({
        text: 'default',
        range: '35',
        color: '#ff0000',
      });
      expect(methods!.formState.dirtyFields).toEqual({});
    });

    it.each([
      ['value=20', { defaultValue: '20' }],
      ['min=10 and value=5', { min: '10', defaultValue: '5' }],
      ['max=80 and value=150', { max: '80', defaultValue: '150' }],
    ])(
      'still set the default value into an untouched range with %s',
      async (_, attributes) => {
        let methods: UseFormReturn<{ test: string }>;

        function App() {
          methods = useForm({ defaultValues: { test: '40' } });
          return (
            <input type="range" {...attributes} {...methods.register('test')} />
          );
        }

        const container = document.createElement('div');
        container.innerHTML = renderToString(<App />);
        const range = container.querySelector('input') as HTMLInputElement;

        await act(async () => {
          hydrateRoot(container, <App />);
        });

        expect(range.value).toBe('40');
        expect(methods!.getValues('test')).toBe('40');
        expect(methods!.getFieldState('test').isDirty).toBe(false);
      },
    );

    it('still set the default value into an untouched color with an upper case value', async () => {
      let methods: UseFormReturn<{ test: string }>;

      function App() {
        methods = useForm({ defaultValues: { test: '#ff0000' } });
        return (
          <input
            type="color"
            defaultValue="#00FF00"
            {...methods.register('test')}
          />
        );
      }

      const container = document.createElement('div');
      container.innerHTML = renderToString(<App />);
      const color = container.querySelector('input') as HTMLInputElement;

      expect(color.value).toBe('#00ff00');

      await act(async () => {
        hydrateRoot(container, <App />);
      });

      expect(color.value).toBe('#ff0000');
      expect(methods!.getValues('test')).toBe('#ff0000');
      expect(methods!.getFieldState('test').isDirty).toBe(false);
    });

    it('still set a reset value into an input edited after the form is ready', async () => {
      let methods: UseFormReturn<{ test: string }>;

      function App() {
        methods = useForm({ defaultValues: { test: 'default' } });
        return <input {...methods.register('test')} />;
      }

      render(<App />);
      const input = screen.getByRole('textbox') as HTMLInputElement;
      fireEvent.input(input, { target: { value: 'typed' } });

      act(() => methods!.reset({ test: 'reset' }));

      expect(input.value).toBe('reset');
      expect(methods!.getValues('test')).toBe('reset');
    });
  });

  describe('when registering past the end of an array', () => {
    it('should not add a row to a plain array when registered without a value', () => {
      const { result } = renderHook(() =>
        useForm<{ items: { name: string }[] }>({
          defaultValues: { items: [] },
        }),
      );

      result.current.register('items.0.name');

      expect(result.current.getValues('items')).toEqual([]);
    });

    it('should not add a row to a plain array from a Controller without a value', () => {
      let getValues: () => unknown;

      const Component = () => {
        const { control, getValues: _getValues } = useForm<{
          items: { name: string }[];
        }>({
          defaultValues: { items: [] },
        });
        getValues = () => _getValues('items');

        return (
          <Controller
            control={control}
            name="items.0.name"
            render={({ field }) => (
              <input {...field} value={field.value ?? ''} />
            )}
          />
        );
      };

      render(<Component />);

      expect(getValues!()).toEqual([]);
    });

    it('should not add a field array row but still update isValid', async () => {
      const Component = () => {
        const {
          control,
          register,
          getValues,
          formState: { isValid },
        } = useForm<{ test: { value: string }[] }>({
          mode: 'onChange',
          defaultValues: { test: [] },
        });
        useFieldArray({ control, name: 'test' });

        return (
          <>
            <button
              type="button"
              onClick={() => register('test.0.value', { required: true })}
            >
              Register
            </button>
            <p>{JSON.stringify(getValues('test'))}</p>
            <p>{isValid ? 'valid' : 'invalid'}</p>
          </>
        );
      };

      render(<Component />);

      expect(await screen.findByText('valid')).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'Register' }));

      expect(await screen.findByText('invalid')).toBeVisible();
      expect(screen.getByText('[]')).toBeVisible();
    });
  });
});
