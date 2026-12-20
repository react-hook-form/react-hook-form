import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import type { Control } from '../types';
import { useForm } from '../useForm';
import { useFormState } from '../useFormState';

describe('validationScope', () => {
  describe('field (default)', () => {
    it('should only populate errors for the field the user interacted with', async () => {
      function Component() {
        const {
          register,
          formState: { errors },
        } = useForm<{ firstName: string; lastName: string }>({
          mode: 'onChange',
        });

        return (
          <div>
            <input
              data-testid="firstName"
              {...register('firstName', { required: 'First name required' })}
            />
            <input
              data-testid="lastName"
              {...register('lastName', { required: 'Last name required' })}
            />
            {errors.firstName && <span>{errors.firstName.message}</span>}
            {errors.lastName && <span>{errors.lastName.message}</span>}
          </div>
        );
      }

      render(<Component />);

      fireEvent.input(screen.getByTestId('firstName'), {
        target: { value: 'John' },
      });

      await waitFor(() =>
        expect(
          screen.queryByText('First name required'),
        ).not.toBeInTheDocument(),
      );
      expect(screen.queryByText('Last name required')).not.toBeInTheDocument();
    });
  });

  describe('form', () => {
    type NameValues = { firstName: string; lastName: string };
    type PasswordValues = { password: string; confirm: string };

    const matchPassword = (value: string, values: PasswordValues) =>
      value === values.password || 'Passwords must match';

    const passwordResolver = async (data: PasswordValues) => ({
      values: data,
      errors:
        data.confirm === data.password
          ? {}
          : { confirm: { type: 'validate', message: 'Passwords must match' } },
    });

    function NameForm({ resolver }: { resolver?: any }) {
      const {
        register,
        formState: { errors, isValid },
      } = useForm<NameValues>({
        mode: 'onChange',
        validationScope: 'form',
        resolver,
      });
      const rules = (message: string) =>
        resolver ? {} : { required: message };

      return (
        <div>
          <input
            data-testid="firstName"
            {...register('firstName', rules('First name required'))}
          />
          <input
            data-testid="lastName"
            {...register('lastName', rules('Last name required'))}
          />
          {errors.firstName && <span>{errors.firstName.message}</span>}
          {errors.lastName && <span>{errors.lastName.message}</span>}
          <span>{isValid ? 'valid' : 'invalid'}</span>
        </div>
      );
    }

    const nameResolver = async (data: NameValues) => {
      const errors: Record<string, { type: string; message: string }> = {};

      if (!data.firstName) {
        errors.firstName = { type: 'required', message: 'First name required' };
      }
      if (!data.lastName) {
        errors.lastName = { type: 'required', message: 'Last name required' };
      }

      return { values: data, errors };
    };

    it.each([
      ['built-in rules', undefined],
      ['a schema resolver', nameResolver],
    ])(
      'should not show errors on untouched fields with %s',
      async (_, resolver) => {
        render(<NameForm resolver={resolver} />);

        fireEvent.input(screen.getByTestId('firstName'), {
          target: { value: 'John' },
        });

        await waitFor(() => expect(screen.getByText('invalid')).toBeVisible());
        expect(
          screen.queryByText('Last name required'),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByText('First name required'),
        ).not.toBeInTheDocument();
      },
    );

    it.each([
      ['built-in rules', undefined],
      ['a schema resolver', nameResolver],
    ])(
      'should show errors on touched fields when another field changes with %s',
      async (_, resolver) => {
        render(<NameForm resolver={resolver} />);

        fireEvent.blur(screen.getByTestId('lastName'));
        fireEvent.input(screen.getByTestId('firstName'), {
          target: { value: 'John' },
        });

        await waitFor(() =>
          expect(screen.getByText('Last name required')).toBeVisible(),
        );

        fireEvent.input(screen.getByTestId('lastName'), {
          target: { value: 'Doe' },
        });

        await waitFor(() => expect(screen.getByText('valid')).toBeVisible());
        expect(
          screen.queryByText('Last name required'),
        ).not.toBeInTheDocument();
      },
    );

    it.each([
      ['built-in rules', undefined],
      ['a schema resolver', passwordResolver],
    ])(
      'should clear a cross-field error when the other field changes with %s',
      async (_, resolver) => {
        function Component() {
          const {
            register,
            formState: { errors },
          } = useForm<PasswordValues>({
            mode: 'onChange',
            validationScope: 'form',
            resolver,
          });

          return (
            <div>
              <input data-testid="password" {...register('password')} />
              <input
                data-testid="confirm"
                {...register(
                  'confirm',
                  resolver ? {} : { validate: matchPassword },
                )}
              />
              {errors.confirm && <span>{errors.confirm.message}</span>}
            </div>
          );
        }

        render(<Component />);

        fireEvent.input(screen.getByTestId('confirm'), {
          target: { value: 'secret' },
        });

        await waitFor(() =>
          expect(screen.getByText('Passwords must match')).toBeVisible(),
        );

        fireEvent.input(screen.getByTestId('password'), {
          target: { value: 'secret' },
        });

        await waitFor(() =>
          expect(
            screen.queryByText('Passwords must match'),
          ).not.toBeInTheDocument(),
        );
      },
    );

    it('should validate deps of the changed field even when untouched', async () => {
      function Component() {
        const {
          register,
          formState: { errors },
        } = useForm<PasswordValues>({
          mode: 'onChange',
          validationScope: 'form',
        });

        return (
          <div>
            <input
              data-testid="password"
              {...register('password', { deps: 'confirm' })}
            />
            <input
              data-testid="confirm"
              {...register('confirm', { validate: matchPassword })}
            />
            {errors.confirm && <span>{errors.confirm.message}</span>}
          </div>
        );
      }

      render(<Component />);

      fireEvent.input(screen.getByTestId('password'), {
        target: { value: 'secret' },
      });

      await waitFor(() =>
        expect(screen.getByText('Passwords must match')).toBeVisible(),
      );
    });

    it('should notify named error subscribers for other fields', async () => {
      function LastNameError({ control }: { control: Control<NameValues> }) {
        const { errors } = useFormState({ control, name: 'lastName' });

        return errors.lastName ? <span>{errors.lastName.message}</span> : null;
      }

      const MemoLastNameError = React.memo(LastNameError);

      function Component() {
        const { register, control } = useForm<NameValues>({
          mode: 'onChange',
          validationScope: 'form',
        });

        return (
          <div>
            <input
              data-testid="firstName"
              {...register('firstName', { required: 'First name required' })}
            />
            <input
              data-testid="lastName"
              {...register('lastName', { required: 'Last name required' })}
            />
            <MemoLastNameError control={control} />
          </div>
        );
      }

      render(<Component />);

      fireEvent.blur(screen.getByTestId('lastName'));
      fireEvent.input(screen.getByTestId('firstName'), {
        target: { value: 'John' },
      });

      await waitFor(() =>
        expect(screen.getByText('Last name required')).toBeVisible(),
      );
    });

    it('should keep errors from the latest change when an earlier schema validation resolves last', async () => {
      const pending: (() => void)[] = [];
      const resolver = jest.fn(
        (data: any) =>
          new Promise<any>((resolve) => {
            const errors: Record<string, { type: string; message: string }> =
              {};

            if (!data.lastName) {
              errors.lastName = {
                type: 'required',
                message: 'Last name required',
              };
            }

            pending.push(() => resolve({ values: data, errors }));
          }),
      );

      function Component() {
        const {
          register,
          formState: { errors },
        } = useForm<NameValues>({
          mode: 'onChange',
          validationScope: 'form',
          resolver,
        });

        return (
          <div>
            <input data-testid="firstName" {...register('firstName')} />
            <input data-testid="lastName" {...register('lastName')} />
            {errors.lastName && <span>{errors.lastName.message}</span>}
          </div>
        );
      }

      render(<Component />);

      fireEvent.blur(screen.getByTestId('lastName'));
      fireEvent.input(screen.getByTestId('firstName'), {
        target: { value: 'John' },
      });
      fireEvent.input(screen.getByTestId('lastName'), {
        target: { value: 'Doe' },
      });

      await waitFor(() => expect(pending).toHaveLength(2));

      await act(async () => {
        pending[1]();
      });
      await act(async () => {
        pending[0]();
      });

      expect(screen.queryByText('Last name required')).not.toBeInTheDocument();
    });

    it('should keep errors from the latest change when an earlier built-in validation resolves last', async () => {
      const pending: (() => void)[] = [];

      function Component() {
        const {
          register,
          formState: { errors },
        } = useForm<NameValues>({
          mode: 'onChange',
          validationScope: 'form',
        });

        return (
          <div>
            <input
              data-testid="lastName"
              {...register('lastName', {
                validate: (value) =>
                  new Promise<string | true>((resolve) =>
                    pending.push(() =>
                      resolve(value ? true : 'Last name required'),
                    ),
                  ),
              })}
            />
            <input data-testid="firstName" {...register('firstName')} />
            {errors.lastName && <span>{errors.lastName.message}</span>}
          </div>
        );
      }

      render(<Component />);

      fireEvent.blur(screen.getByTestId('lastName'));
      fireEvent.input(screen.getByTestId('firstName'), {
        target: { value: 'John' },
      });
      await waitFor(() => expect(pending).toHaveLength(1));

      fireEvent.input(screen.getByTestId('lastName'), {
        target: { value: 'Doe' },
      });

      await waitFor(() => expect(pending).toHaveLength(2));

      await act(async () => {
        pending[1]();
      });
      await act(async () => {
        pending[0]();
      });

      expect(screen.queryByText('Last name required')).not.toBeInTheDocument();
    });
  });
});
