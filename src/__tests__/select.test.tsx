import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import { Controller } from '../controller';
import { ErrorMessage } from '../errorMessage';
import { FieldArray } from '../fieldArray';
import { createFormControl } from '../logic/createFormControl';
import { scopeFormState } from '../logic/createSelect';
import type { Control, FieldPath, FormSelection, FormState } from '../types';
import { useController } from '../useController';
import { useFieldArray } from '../useFieldArray';
import { useForm } from '../useForm';
import { useFormState } from '../useFormState';
import { useWatch } from '../useWatch';
import noop from '../utils/noop';

type FormValues = {
  title: string;
  user: {
    firstName: string;
    lastName: string;
    address: {
      city: string;
    };
  };
  items: { name: string }[];
};

const defaultValues: FormValues = {
  title: 'title',
  user: {
    firstName: 'bill',
    lastName: 'luo',
    address: {
      city: 'sydney',
    },
  },
  items: [{ name: 'a' }, { name: 'b' }],
};

describe('select', () => {
  describe('references', () => {
    it('should return the same selection for the same path', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      expect(result.current.select('user')).toBe(result.current.select('user'));
      expect(result.current.select()).toBe(result.current.select());
      expect(result.current.select('user').select('address')).toBe(
        result.current.select('user.address'),
      );
      expect(result.current.select('items').select(0)).toBe(
        result.current.select('items.0'),
      );
    });

    it('should keep selections stable across re-renders', () => {
      const { result, rerender } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const user = result.current.select('user');
      const control = user.control;

      act(() => {
        result.current.setValue('title', 'changed');
      });
      rerender();

      expect(result.current.select('user')).toBe(user);
      expect(result.current.select('user').control).toBe(control);
    });

    it('should use the form control for the root selection', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      expect(result.current.select().control).toBe(result.current.control);
      expect(result.current.select().name).toBe('');
      expect(result.current.select('user.address').name).toBe('user.address');
    });

    it('should keep separate caches per form', () => {
      const { result: first } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const { result: second } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      expect(first.current.select('user')).not.toBe(
        second.current.select('user'),
      );
    });

    it('should be available from createFormControl', () => {
      const { select, control } = createFormControl<FormValues>({
        defaultValues,
      });

      select('user').setValue('firstName', 'kotaro');

      expect(control._formValues.user.firstName).toBe('kotaro');
      expect(select('user')).toBe(select('user'));
    });
  });

  describe('methods', () => {
    it('should read values relative to the selection', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const user = result.current.select('user');

      expect(user.getValues()).toEqual(defaultValues.user);
      expect(user.getValues('firstName')).toBe('bill');
      expect(user.getValues(['firstName', 'address.city'])).toEqual([
        'bill',
        'sydney',
      ]);
      expect(user.watch('lastName')).toBe('luo');
      expect(user.watch()).toEqual(defaultValues.user);
      expect(user.watch(['firstName', 'lastName'])).toEqual(['bill', 'luo']);
      expect(result.current.select('user.firstName').getValues()).toBe('bill');
      expect(result.current.select('items').getValues()).toEqual(
        defaultValues.items,
      );
    });

    it.each([{ dirtyFields: true }, { touchedFields: true }] as const)(
      'should filter values once for multiple selected names with %o',
      (config) => {
        const { formControl } = createFormControl<FormValues>({
          defaultValues,
        });
        const unsubscribe = formControl.subscribe({
          formState: config,
          callback: noop,
        });
        const user = formControl.select('user').select({
          name: 'firstName',
          city: 'address.city',
        });

        user.setValue('city', 'tokyo', {
          shouldDirty: true,
          shouldTouch: true,
        });
        const read = jest.spyOn(formControl, 'getValues');

        expect(user.getValues(['city', 'name', 'city'], config)).toEqual([
          'tokyo',
          undefined,
          'tokyo',
        ]);
        expect(read).toHaveBeenCalledTimes(1);
        unsubscribe();
      },
    );

    it('should write values relative to the selection', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const user = result.current.select('user');

      act(() => {
        user.setValue('firstName', 'kotaro', { shouldDirty: true });
      });

      expect(result.current.getValues('user.firstName')).toBe('kotaro');
      expect(result.current.getValues('title')).toBe('title');
      expect(user.getFieldState('firstName').isDirty).toBe(true);
      expect(user.getFieldState('lastName').isDirty).toBe(false);
    });

    it('should merge setValues into the selected object only', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      act(() => {
        result.current.select('user.address').setValues({ city: 'tokyo' });
      });

      expect(result.current.getValues()).toEqual({
        ...defaultValues,
        user: { ...defaultValues.user, address: { city: 'tokyo' } },
      });

      act(() => {
        result.current
          .select('user')
          .setValues((user) => ({ ...user, lastName: 'luo2' }));
      });

      expect(result.current.getValues('user')).toEqual({
        firstName: 'bill',
        lastName: 'luo2',
        address: { city: 'tokyo' },
      });
      expect(result.current.getValues('title')).toBe('title');
    });

    it('should set the value of a leaf selection', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const firstName = result.current.select('user.firstName');

      act(() => firstName.setValues('updated'));
      expect(result.current.getValues()).toEqual({
        ...defaultValues,
        user: { ...defaultValues.user, firstName: 'updated' },
      });

      act(() => firstName.setValues((value) => value + '!'));
      expect(firstName.getValues()).toBe('updated!');
    });

    it('should register fields with their full name', async () => {
      const onSubmit = jest.fn();

      const App = () => {
        const form = useForm<FormValues>({ defaultValues });
        const user = form.select('user');
        const city = user.select('address.city');

        return (
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <input {...user.register('firstName')} />
            <input {...city.register({ required: true })} />
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      const [firstName, city] = screen.getAllByRole('textbox');

      expect(firstName).toHaveAttribute('name', 'user.firstName');
      expect(city).toHaveAttribute('name', 'user.address.city');

      fireEvent.change(firstName, { target: { value: 'kotaro' } });
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith(
          {
            ...defaultValues,
            user: { ...defaultValues.user, firstName: 'kotaro' },
          },
          expect.anything(),
        ),
      );
    });

    it('should validate, set and clear errors relative to the selection', async () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const user = form.select('user');

        user.register('firstName', { validate: () => 'firstName' });
        user.register('lastName', { validate: () => 'lastName' });
        form.register('title', { validate: () => 'title' });

        return form;
      });
      const user = result.current.select('user');

      await act(async () => {
        expect(await user.trigger('firstName')).toBe(false);
      });

      expect(user.getErrors('firstName')).toMatchObject({
        message: 'firstName',
      });
      expect(user.getErrors('lastName')).toBeUndefined();

      await act(async () => {
        await user.trigger();
      });

      expect(result.current.getErrors('user.lastName')).toMatchObject({
        message: 'lastName',
      });
      expect(result.current.getErrors('title')).toBeUndefined();

      act(() => {
        user.clearErrors('firstName');
      });

      expect(result.current.getErrors('user.firstName')).toBeUndefined();
      expect(result.current.getErrors('user.lastName')).toBeDefined();

      act(() => {
        user.setError('address.city', { type: 'custom', message: 'city' });
      });

      expect(user.getFieldState('address.city').error).toMatchObject({
        message: 'city',
      });

      act(() => {
        result.current.select('user.lastName').clearErrors();
      });

      expect(result.current.getErrors('user.lastName')).toBeUndefined();

      act(() => {
        result.current.select('user.lastName').setError({
          type: 'custom',
          message: 'leaf',
        });
      });

      expect(result.current.getErrors('user.lastName')).toMatchObject({
        message: 'leaf',
      });
      expect(result.current.select('user.lastName').getFieldState()).toEqual(
        expect.objectContaining({ invalid: true }),
      );

      await act(async () => {
        await result.current.trigger('title');
      });

      act(() => {
        user.clearErrors();
      });

      expect(result.current.getErrors('user')).toBeUndefined();
      expect(result.current.getErrors('title')).toBeDefined();
    });

    it('should trigger a leaf selection', async () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        form.register('user.firstName', { validate: () => 'error' });

        return form;
      });

      await act(async () => {
        expect(await result.current.select('user.firstName').trigger()).toBe(
          false,
        );
      });

      expect(result.current.getErrors('user.firstName')).toMatchObject({
        message: 'error',
      });
    });

    it('should reset and unregister fields relative to the selection', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        form.register('user.firstName');
        form.register('user.lastName');
        form.register('title');

        return form;
      });
      const user = result.current.select('user');

      act(() => {
        user.setValue('firstName', 'kotaro');
        user.setValue('lastName', 'kotaro');
      });

      act(() => {
        user.resetField('firstName');
        result.current.select('user.lastName').resetField();
      });

      expect(user.getValues()).toEqual(defaultValues.user);

      act(() => {
        user.unregister();
      });

      expect(result.current.getValues('user.firstName')).toBeUndefined();
      expect(result.current.getValues('user.lastName')).toBeUndefined();
      expect(result.current.getValues('title')).toBe('title');
    });

    it('should focus fields relative to the selection', async () => {
      const App = ({ onReady }: { onReady: (form: any) => void }) => {
        const form = useForm<FormValues>({ defaultValues });
        onReady(form);

        return (
          <>
            <input {...form.register('user.firstName')} />
            <input {...form.register('user.lastName')} />
          </>
        );
      };
      let form: ReturnType<typeof useForm<FormValues>>;

      render(<App onReady={(f) => (form = f)} />);

      act(() => form.select('user').setFocus('lastName'));

      await waitFor(() =>
        expect(screen.getAllByRole('textbox')[1]).toHaveFocus(),
      );

      act(() => form.select('user.firstName').setFocus());

      await waitFor(() =>
        expect(screen.getAllByRole('textbox')[0]).toHaveFocus(),
      );
    });

    it('should only notify watch callbacks for the selected subtree', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const callback = jest.fn();
      const leafCallback = jest.fn();

      const subscription = result.current.select('user').watch(callback);
      const leafSubscription = result.current
        .select('user.firstName')
        .watch(leafCallback);

      act(() => {
        result.current.setValue('title', 'changed');
      });

      expect(callback).not.toHaveBeenCalled();
      expect(leafCallback).not.toHaveBeenCalled();

      act(() => {
        result.current.setValue('user.firstName', 'kotaro');
      });

      expect(callback).toHaveBeenLastCalledWith(
        { ...defaultValues.user, firstName: 'kotaro' },
        expect.objectContaining({ name: 'firstName' }),
      );
      expect(leafCallback).toHaveBeenLastCalledWith(
        'kotaro',
        expect.objectContaining({ name: '' }),
      );

      subscription.unsubscribe();
      leafSubscription.unsubscribe();
    });

    it('should scope subscribe callbacks to the selection', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const callback = jest.fn();

      const unsubscribe = result.current.select('user').subscribe({
        formState: { values: true, dirtyFields: true },
        callback,
      });

      act(() => {
        result.current.setValue('title', 'changed', { shouldDirty: true });
      });

      expect(callback).not.toHaveBeenCalled();

      act(() => {
        result.current.setValue('user.lastName', 'kotaro', {
          shouldDirty: true,
        });
      });

      expect(callback).toHaveBeenCalled();

      const data = callback.mock.lastCall[0];

      expect(data.name).toBe('lastName');
      expect(data.values).toEqual({
        ...defaultValues.user,
        lastName: 'kotaro',
      });
      expect(data.dirtyFields).toEqual({ lastName: true });

      unsubscribe();
    });
  });

  describe('formState', () => {
    it('should scope field maps and derived flags to the selection', async () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        form.register('user.firstName', { validate: () => 'error' });

        return { form, user: form.select('user') };
      });

      expect(result.current.user.formState.errors).toEqual({});
      expect(result.current.user.formState.isDirty).toBe(false);
      expect(result.current.user.formState.defaultValues).toEqual(
        defaultValues.user,
      );

      act(() => {
        result.current.form.setValue('title', 'changed', { shouldDirty: true });
      });

      expect(result.current.form.getFieldState('title').isDirty).toBe(true);
      expect(result.current.user.formState.isDirty).toBe(false);

      act(() => {
        result.current.form.setValue('user.firstName', 'kotaro', {
          shouldDirty: true,
          shouldTouch: true,
        });
      });

      expect(result.current.user.formState.isDirty).toBe(true);
      expect(result.current.user.formState.dirtyFields).toEqual({
        firstName: true,
      });
      expect(result.current.user.formState.touchedFields).toEqual({
        firstName: true,
      });

      await act(async () => {
        await result.current.form.trigger();
      });

      expect(result.current.user.formState.errors).toEqual({
        firstName: expect.objectContaining({ message: 'error' }),
      });
      expect(result.current.user.formState.isValid).toBe(false);
      expect(result.current.user.formState.submitCount).toBe(0);
    });

    it('should expose the form isValid on a selection', async () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({
          defaultValues: { ...defaultValues, title: '' },
        });
        const user = form.select('user');

        form.register('title', { required: 'title' });
        form.register('user.firstName');

        return {
          form,
          user,
          formState: useFormState({ control: user.control }),
        };
      });

      await act(async () => {
        await result.current.form.trigger();
      });

      expect(result.current.form.getErrors('title')).toBeDefined();
      expect(result.current.user.formState.errors).toEqual({});
      expect(result.current.user.formState.isValid).toBe(false);
      expect(result.current.formState.errors).toEqual({});
      expect(result.current.formState.isValid).toBe(false);

      act(() => {
        result.current.form.setValue('title', 'title', {
          shouldValidate: true,
        });
      });

      await waitFor(() => expect(result.current.formState.isValid).toBe(true));
      expect(result.current.user.formState.isValid).toBe(true);
    });

    it('should scope useFormState to the selection', async () => {
      let renderCount = 0;

      const UserErrors = ({
        control,
      }: {
        control: Control<FormValues['user']>;
      }) => {
        const { errors } = useFormState({ control });
        renderCount++;

        return (
          <p>error: {errors.firstName ? errors.firstName.message : 'none'}</p>
        );
      };

      const App = () => {
        const form = useForm<FormValues>({ defaultValues });

        return (
          <>
            <input {...form.register('title', { required: 'title' })} />
            <input
              {...form.register('user.firstName', { required: 'firstName' })}
            />
            <UserErrors control={form.select('user').control} />
            <button
              onClick={() => form.setError('title', { message: 'title' })}
            >
              title
            </button>
            <button
              onClick={() =>
                form.setError('user.firstName', { message: 'firstName' })
              }
            >
              firstName
            </button>
          </>
        );
      };

      render(<App />);

      expect(screen.getByText('error: none')).toBeVisible();

      const count = renderCount;

      fireEvent.click(screen.getByRole('button', { name: 'title' }));

      expect(renderCount).toBe(count);

      fireEvent.click(screen.getByRole('button', { name: 'firstName' }));

      expect(await screen.findByText('error: firstName')).toBeVisible();
    });

    it('should scope useFormState names to the selection', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const formState = useFormState({
          control: form.select('user').control,
          name: 'lastName',
        });

        return { form, formState };
      });

      act(() => {
        result.current.form.setError('user.lastName', { message: 'lastName' });
      });

      expect(result.current.formState.errors.lastName).toMatchObject({
        message: 'lastName',
      });
    });

    it('should return the scoped formState from getFieldState', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const user = form.select('user');
        const formState = useFormState({ control: user.control });

        return { form, user, formState };
      });

      act(() => {
        result.current.form.setError('user.lastName', { message: 'lastName' });
      });

      expect(
        result.current.user.getFieldState('lastName', result.current.formState)
          .error,
      ).toMatchObject({ message: 'lastName' });
    });
  });

  describe('hooks', () => {
    it('should work with useController and relative names', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const controller = useController({
          control: form.select('user').control,
          name: 'firstName',
        });

        return { form, controller };
      });

      expect(result.current.controller.field.name).toBe('user.firstName');
      expect(result.current.controller.field.value).toBe('bill');

      act(() => {
        result.current.controller.field.onChange('kotaro');
      });

      expect(result.current.controller.field.value).toBe('kotaro');
      expect(result.current.form.getValues('user.firstName')).toBe('kotaro');
      expect(result.current.controller.fieldState.isDirty).toBe(true);
      expect(result.current.controller.formState.dirtyFields).toEqual({
        firstName: true,
      });
    });

    it('should work with useController and a leaf control without name', async () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const controller = useController({
          control: form.select('user.address.city').control,
          rules: { minLength: { value: 10, message: 'short' } },
        });

        return { form, controller };
      });

      expect(result.current.controller.field.name).toBe('user.address.city');
      expect(result.current.controller.field.value).toBe('sydney');

      act(() => {
        result.current.controller.field.onChange('tokyo');
      });

      expect(result.current.form.getValues('user.address.city')).toBe('tokyo');

      await act(async () => {
        await result.current.form.trigger();
      });

      expect(result.current.controller.fieldState.error).toMatchObject({
        message: 'short',
      });
      expect(result.current.controller.formState.isDirty).toBe(true);
    });

    it('should work with Controller and a leaf control', () => {
      const App = () => {
        const form = useForm<FormValues>({ defaultValues });

        return (
          <>
            <Controller
              control={form.select('user.lastName').control}
              render={({ field }) => <input {...field} />}
            />
            <p>{form.watch('user.lastName')}</p>
          </>
        );
      };

      render(<App />);

      const input = screen.getByRole('textbox');

      expect(input).toHaveValue('luo');
      expect(input).toHaveAttribute('name', 'user.lastName');

      fireEvent.change(input, { target: { value: 'kotaro' } });

      expect(screen.getByText('kotaro')).toBeVisible();
    });

    it('should work with ErrorMessage and a leaf control', async () => {
      const App = () => {
        const form = useForm<FormValues>({
          defaultValues: { ...defaultValues, title: '' },
        });
        const title = form.select('title');

        return (
          <form onSubmit={form.handleSubmit(() => {})}>
            <input {...title.register({ required: 'title is required' })} />
            <p>
              error: <ErrorMessage control={title.control} name="" />
            </p>
            <button>submit</button>
          </form>
        );
      };

      render(<App />);

      expect(screen.getByText('error:')).toBeVisible();

      await act(async () => {
        fireEvent.click(screen.getByRole('button'));
      });

      expect(screen.getByText('error: title is required')).toBeVisible();

      fireEvent.input(screen.getByRole('textbox'), {
        target: { value: 'title' },
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button'));
      });

      expect(screen.getByText('error:')).toBeVisible();
    });

    it('should work with useWatch', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const user = form.select('user');

        return {
          form,
          user: useWatch({ control: user.control }),
          lastName: useWatch({ control: user.control, name: 'lastName' }),
          names: useWatch({
            control: user.control,
            name: ['firstName', 'address.city'],
          }),
          city: useWatch({ control: form.select('user.address.city').control }),
          length: useWatch({
            control: form.select('user.firstName').control,
            compute: (value) => value.length,
          }),
        };
      });

      expect(result.current.user).toEqual(defaultValues.user);
      expect(result.current.lastName).toBe('luo');
      expect(result.current.names).toEqual(['bill', 'sydney']);
      expect(result.current.city).toBe('sydney');
      expect(result.current.length).toBe(4);

      act(() => {
        result.current.form.setValue('user.firstName', 'kotaro');
        result.current.form.setValue('user.address.city', 'tokyo');
      });

      expect(result.current.user.firstName).toBe('kotaro');
      expect(result.current.names).toEqual(['kotaro', 'tokyo']);
      expect(result.current.city).toBe('tokyo');
      expect(result.current.length).toBe(6);
    });

    it('should not re-render useWatch for other subtrees', () => {
      let renderCount = 0;

      const City = ({ selection }: { selection: FormSelection<string> }) => {
        const city = useWatch({ control: selection.control });
        renderCount++;

        return <p>{city}</p>;
      };

      const App = () => {
        const form = useForm<FormValues>({ defaultValues });

        return (
          <>
            <input {...form.register('title')} />
            <input {...form.register('user.address.city')} />
            <City selection={form.select('user.address.city')} />
          </>
        );
      };

      render(<App />);

      const [title, city] = screen.getAllByRole('textbox');
      const count = renderCount;

      fireEvent.change(title, { target: { value: 'changed' } });

      expect(renderCount).toBe(count);

      fireEvent.change(city, { target: { value: 'tokyo' } });

      expect(screen.getByText('tokyo')).toBeVisible();
      expect(renderCount).toBe(count + 1);
    });

    it('should work with useFieldArray and relative names', () => {
      const { result } = renderHook(() => {
        const form = useForm<{ user: { items: { name: string }[] } }>({
          defaultValues: { user: { items: [{ name: 'a' }] } },
        });
        const fieldArray = useFieldArray({
          control: form.select('user').control,
          name: 'items',
        });

        return { form, fieldArray };
      });

      act(() => {
        result.current.fieldArray.append({ name: 'b' });
      });

      expect(result.current.fieldArray.fields).toEqual([
        expect.objectContaining({ name: 'a' }),
        expect.objectContaining({ name: 'b' }),
      ]);
      expect(result.current.form.getValues('user.items')).toEqual([
        { name: 'a' },
        { name: 'b' },
      ]);
    });

    it('should work with useFieldArray and an array selection without name', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items');
        const fieldArray = useFieldArray({ control: items.control });

        return { form, items, fieldArray };
      });

      expect(result.current.fieldArray.fields).toEqual([
        expect.objectContaining({ name: 'a' }),
        expect.objectContaining({ name: 'b' }),
      ]);

      act(() => {
        result.current.fieldArray.remove(0);
      });

      expect(result.current.form.getValues('items')).toEqual([{ name: 'b' }]);
      expect(result.current.items.select(0).getValues()).toEqual({
        name: 'b',
      });
    });

    it('should work with FieldArray and an array selection', () => {
      const App = () => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items');

        return (
          <FieldArray
            control={items.control}
            render={({ fields, append }) => (
              <>
                {fields.map((field, index) => (
                  <input
                    key={field.id}
                    {...items.select(index).register('name')}
                  />
                ))}
                <button onClick={() => append({ name: 'c' })}>append</button>
              </>
            )}
          />
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      const inputs = screen.getAllByRole('textbox');

      expect(inputs).toHaveLength(3);
      expect(inputs[2]).toHaveAttribute('name', 'items.2.name');
      expect(inputs[2]).toHaveValue('c');
    });

    it('should support registering through the scoped control', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const { control } = form.select('user');

        return { form, registered: control.register('firstName') };
      });

      expect(result.current.registered.name).toBe('user.firstName');
      expect(
        result.current.form.select('user').control.getFieldState('firstName'),
      ).toEqual(expect.objectContaining({ invalid: false }));
    });
  });

  describe('review regressions', () => {
    it('should resolve getFieldState against the form formState with the full name', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        form.formState.errors;
        return form;
      });

      act(() => {
        result.current.setError('user.firstName', { message: 'user' });
      });

      expect(
        result.current
          .select('user')
          .getFieldState('firstName', result.current.formState).error,
      ).toMatchObject({ message: 'user' });
      expect(
        result.current
          .select('user.address')
          .getFieldState('city', result.current.formState).invalid,
      ).toBe(false);
    });

    it('should resolve getFieldState against a formState scoped to another path', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const formState = useFormState({
          control: form.select('user').control,
        });

        return { form, formState };
      });

      act(() => {
        result.current.form.setError('user.address.city', { message: 'city' });
      });

      expect(
        result.current.form
          .select('user.address')
          .getFieldState('city', result.current.formState).error,
      ).toMatchObject({ message: 'city' });
    });

    it('should pass options to leaf setError and trigger', async () => {
      const App = ({ onReady }: { onReady: (form: any) => void }) => {
        const form = useForm<FormValues>({ defaultValues });
        onReady(form);

        return (
          <input
            {...form.register('user.firstName', { validate: () => 'error' })}
          />
        );
      };
      let form: ReturnType<typeof useForm<FormValues>>;

      render(<App onReady={(f) => (form = f)} />);

      act(() => {
        form
          .select('user.firstName')
          .setError(
            { type: 'manual', message: 'manual' },
            { shouldFocus: true },
          );
      });

      expect(screen.getByRole('textbox')).toHaveFocus();
      expect(form.getErrors('user.firstName')).toMatchObject({
        message: 'manual',
      });

      (screen.getByRole('textbox') as HTMLInputElement).blur();

      await act(async () => {
        await form.select('user.firstName').trigger({ shouldFocus: true });
      });

      expect(screen.getByRole('textbox')).toHaveFocus();
      expect(form.getErrors('user.firstName')).toMatchObject({
        message: 'error',
      });
    });

    it('should keep siblings when setValues targets a nested object', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      act(() => {
        result.current.select('user.address').setValues((address) => {
          expect(address).toEqual({ city: 'sydney' });
          return { city: 'tokyo' };
        });
      });

      expect(result.current.getValues()).toEqual({
        ...defaultValues,
        user: { ...defaultValues.user, address: { city: 'tokyo' } },
      });
    });

    it('should set values for a missing subtree', () => {
      const { result } = renderHook(() =>
        useForm<{ title: string; user?: { firstName: string } }>({
          defaultValues: { title: 'title' },
        }),
      );

      act(() => {
        result.current.select('user').setValues({ firstName: 'bill' });
      });

      expect(result.current.getValues()).toEqual({
        title: 'title',
        user: { firstName: 'bill' },
      });
    });

    it('should not mutate form values when setValues computes from a function', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const user = result.current.getValues('user');

      act(() => {
        result.current
          .select('user')
          .setValues((current) => ({ ...current, lastName: 'kotaro' }));
      });

      expect(user.lastName).toBe('luo');
      expect(result.current.getValues('user.lastName')).toBe('kotaro');
    });

    it('should compare values with defaults for scoped isDirty', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const user = form.select('user');

        return { form, user, isDirty: user.formState.isDirty };
      });

      act(() => {
        result.current.form.setValue('user.firstName', 'kotaro');
      });

      expect(result.current.user.formState.dirtyFields).toEqual({});
      expect(result.current.user.formState.isDirty).toBe(true);
      expect(result.current.form.select('user.address').formState.isDirty).toBe(
        false,
      );

      act(() => {
        result.current.form.setValue('user.firstName', 'bill', {
          shouldDirty: true,
        });
      });

      expect(result.current.user.formState.isDirty).toBe(false);
      expect(result.current.isDirty).toBe(false);
    });

    it('should notify scoped subscriptions when a parent object is replaced', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const onUser = jest.fn();
      const onCity = jest.fn();
      const nextUser = {
        firstName: 'kotaro',
        lastName: 'luo',
        address: { city: 'tokyo' },
      };

      const unsubscribe = result.current.select('user').subscribe({
        formState: { values: true },
        callback: onUser,
      });
      const subscription = result.current
        .select('user.address.city')
        .watch(onCity);

      act(() => {
        result.current.setValue('user', nextUser);
      });

      expect(onUser.mock.lastCall[0].values).toEqual(nextUser);
      expect(onCity).toHaveBeenLastCalledWith('tokyo', expect.anything());

      act(() => {
        result.current.setValue('user.address', { city: 'osaka' });
      });

      expect(onUser.mock.lastCall[0].values.address).toEqual({ city: 'osaka' });
      expect(onCity).toHaveBeenLastCalledWith('osaka', expect.anything());

      unsubscribe();
      subscription.unsubscribe();
    });

    it('should update useWatch on a nested selection when an ancestor changes', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const city = useWatch({
          control: form.select('user.address.city').control,
        });

        return { form, city };
      });

      act(() => {
        result.current.form.setValue('user.address', { city: 'tokyo' });
      });

      expect(result.current.city).toBe('tokyo');

      act(() => {
        result.current.form.setValue('user', {
          ...defaultValues.user,
          address: { city: 'osaka' },
        });
      });

      expect(result.current.city).toBe('osaka');
    });

    it.each([
      ['remove', (fieldArray: any) => fieldArray.remove(0), ['b', 'c']],
      ['move', (fieldArray: any) => fieldArray.move(2, 0), ['c', 'a', 'b']],
      ['swap', (fieldArray: any) => fieldArray.swap(0, 1), ['b', 'a', 'c']],
    ])(
      'should resolve cached index selections by path after %s',
      (_, action, expected) => {
        const Item = React.memo(
          ({ selection }: { selection: FormSelection<{ name: string }> }) => {
            const name = useWatch({
              control: selection.control,
              name: 'name',
            });

            return <p>{`${selection.name}:${name}`}</p>;
          },
        );

        let fieldArray: ReturnType<typeof useFieldArray<FormValues, 'items'>>;
        let form: ReturnType<typeof useForm<FormValues>>;

        const App = () => {
          form = useForm<FormValues>({
            defaultValues: {
              ...defaultValues,
              items: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
            },
          });
          fieldArray = useFieldArray({ control: form.control, name: 'items' });

          return (
            <>
              {fieldArray.fields.map((field, index) => (
                <Item
                  key={field.id}
                  selection={form.select(`items.${index}`)}
                />
              ))}
            </>
          );
        };

        render(<App />);

        const first = form!.select('items.0');

        act(() => action(fieldArray));

        expect(form!.select('items.0')).toBe(first);
        expect(first.getValues()).toEqual({ name: expected[0] });
        expect(
          screen.getAllByText(/^items\./).map((node) => node.textContent),
        ).toEqual(
          expect.arrayContaining(
            expected.map((name, index) => `items.${index}:${name}`),
          ),
        );
      },
    );

    it('should resolve getFieldState against any supplied formState', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const user = form.select('user');
        const city = form.select('user.address.city');

        form.formState.errors;

        return {
          form,
          root: form.formState,
          user: useFormState({ control: user.control }),
          address: useFormState({
            control: form.select('user.address').control,
          }),
          items: useFormState({ control: form.select('items').control }),
          city: useFormState({ control: city.control }),
        };
      });

      act(() => {
        result.current.form.setError('user.address.city', { message: 'city' });
      });

      const city = result.current.form.select('user.address');
      const expected = expect.objectContaining({
        invalid: true,
        error: expect.objectContaining({ message: 'city' }),
      });

      expect(city.getFieldState('city', result.current.root)).toEqual(expected);
      expect(city.getFieldState('city', result.current.address)).toEqual(
        expected,
      );
      expect(city.getFieldState('city', result.current.user)).toEqual(expected);
      expect(city.getFieldState('city', result.current.items)).toEqual(
        expected,
      );
      expect(
        result.current.form
          .select('user.address.city')
          .control.getFieldState('', result.current.city as never),
      ).toEqual(expected);
    });

    it('should read unrelated and leaf scoped formState from its snapshot', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const control = result.current.control;
      const snapshot = {
        ...control._formState,
        errors: {
          user: { firstName: { type: 'custom', message: 'snapshot' } },
        },
      } as FormState<FormValues>;
      const expected = expect.objectContaining({
        invalid: true,
        error: expect.objectContaining({ message: 'snapshot' }),
      });

      expect(
        result.current
          .select('user')
          .getFieldState(
            'firstName',
            scopeFormState(snapshot, 'items', control),
          ),
      ).toEqual(expected);
      expect(
        result.current
          .select('user.firstName')
          .control.getFieldState(
            '',
            scopeFormState(snapshot, 'user.firstName', control) as never,
          ),
      ).toEqual(expected);
      expect(
        result.current.select('user').getFieldState('firstName').invalid,
      ).toBe(false);
    });

    it('should match the root setValues merge semantics for partial nested values', () => {
      type User = {
        firstName: string;
        address: { city: string; postcode: string; country: string };
      };
      const user: User = {
        firstName: 'bill',
        address: { city: 'sydney', postcode: '2000', country: 'au' },
      };
      const update = { address: { city: 'tokyo' } } as Partial<User>;

      const { result } = renderHook(() => ({
        form: useForm<{ user: User; title: string }>({
          defaultValues: { user, title: 'title' },
        }),
        userForm: useForm<User>({ defaultValues: user }),
      }));

      act(() => {
        result.current.form.select('user').setValues(update);
        result.current.userForm.setValues(update);
      });

      expect(result.current.form.getValues('user')).toEqual(
        result.current.userForm.getValues(),
      );
      expect(result.current.form.getValues('user')).toEqual({
        firstName: 'bill',
        address: { city: 'tokyo' },
      });
      expect(result.current.form.getValues('title')).toBe('title');
    });

    it('should update scoped isDirty while the form is already dirty', () => {
      const scopedDirty: boolean[] = [];

      const UserDirty = ({
        control,
      }: {
        control: Control<FormValues['user']>;
      }) => {
        const { isDirty } = useFormState({ control });
        scopedDirty.push(isDirty);

        return <p>user: {String(isDirty)}</p>;
      };

      const App = () => {
        const form = useForm<FormValues>({ defaultValues });

        return (
          <>
            <input {...form.register('title')} />
            <input {...form.register('user.firstName')} />
            <p>form: {String(form.formState.isDirty)}</p>
            <UserDirty control={form.select('user').control} />
          </>
        );
      };

      render(<App />);

      const [title, firstName] = screen.getAllByRole('textbox');

      fireEvent.input(title, { target: { value: 'changed' } });

      expect(screen.getByText('form: true')).toBeVisible();
      expect(screen.getByText('user: false')).toBeVisible();

      const renders = scopedDirty.length;

      fireEvent.input(firstName, { target: { value: 'kotaro' } });

      expect(screen.getByText('user: true')).toBeVisible();

      fireEvent.input(firstName, { target: { value: 'bill' } });

      expect(screen.getByText('user: false')).toBeVisible();
      expect(screen.getByText('form: true')).toBeVisible();
      expect(scopedDirty.slice(renders)).toEqual([true, false]);
    });
  });

  describe('reshape', () => {
    const template = {
      name: 'firstName',
      town: 'address.city',
    } as const;

    it('should return the same selection for an equal map', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const user = result.current.select('user');

      expect(user.select({ ...template })).toBe(user.select(template));
      expect(user.select(template).select('name')).toBe(
        result.current.select('user.firstName'),
      );
      expect(user.select(template).select('town')).toBe(
        result.current.select('user.address.city'),
      );
    });

    it('should read and write values through the map', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const person = result.current.select('user').select(template);

      expect(person.getValues()).toEqual({
        name: 'bill',
        town: 'sydney',
      });
      expect(person.getValues('town')).toBe('sydney');

      act(() => {
        person.setValue('name', 'kotaro');
      });

      expect(result.current.getValues('user.firstName')).toBe('kotaro');

      act(() => {
        person.setValues({ town: 'tokyo' });
      });

      expect(result.current.getValues()).toEqual({
        ...defaultValues,
        user: {
          ...defaultValues.user,
          firstName: 'kotaro',
          address: { city: 'tokyo' },
        },
      });
    });

    it('should register mapped names with their full name', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const person = result.current.select('user').select(template);

      expect(person.register('town').name).toBe('user.address.city');
      expect(person.control.register('name').name).toBe('user.firstName');
    });

    it('should scope formState and errors through the map', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const person = form.select('user').select(template);

        return {
          form,
          person,
          formState: useFormState({ control: person.control }),
        };
      });

      act(() => {
        result.current.form.setError('user.address.city', { message: 'city' });
        result.current.form.setValue('user.lastName', 'changed');
      });

      expect(result.current.formState.errors).toEqual({
        town: expect.objectContaining({ message: 'city' }),
      });
      expect(result.current.formState.isDirty).toBe(false);
      expect(result.current.person.getFieldState('town').invalid).toBe(true);

      act(() => {
        result.current.form.setValue('user.firstName', 'kotaro', {
          shouldDirty: true,
        });
      });

      expect(result.current.formState.isDirty).toBe(true);
      expect(result.current.formState.dirtyFields).toEqual({ name: true });
    });

    it('should watch a reshaped selection', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const person = form.select('user').select(template);

        return {
          form,
          person,
          value: useWatch({ control: person.control }),
          name: useWatch({ control: person.control, name: 'name' }),
        };
      });
      const callback = jest.fn();
      const subscription = result.current.person.watch(callback);

      expect(result.current.value).toEqual({
        name: 'bill',
        town: 'sydney',
      });
      expect(result.current.person.watch()).toEqual(result.current.value);

      act(() => {
        result.current.form.setValue('user.address.city', 'tokyo');
      });

      expect(result.current.value).toEqual({
        name: 'bill',
        town: 'tokyo',
      });
      expect(callback).toHaveBeenLastCalledWith(
        { name: 'bill', town: 'tokyo' },
        expect.objectContaining({ name: 'town' }),
      );

      act(() => {
        result.current.form.setValue('user.lastName', 'changed');
      });

      expect(callback).toHaveBeenCalledTimes(1);

      act(() => {
        result.current.form.setValue('user.firstName', 'kotaro');
      });

      expect(result.current.name).toBe('kotaro');

      subscription.unsubscribe();
    });

    it('should reshape the form from the root', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const reshaped = result.current.select({
        heading: 'title',
        city: 'user.address.city',
      });

      expect(reshaped.getValues()).toEqual({
        heading: 'title',
        city: 'sydney',
      });
      expect(reshaped.select('city')).toBe(
        result.current.select('user.address.city'),
      );
    });

    it('should wrap a leaf selection', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const wrapped = form.select('title').select({ data: '' });

        return {
          form,
          wrapped,
          controller: useController({ control: wrapped.control, name: 'data' }),
        };
      });

      expect(result.current.wrapped.getValues()).toEqual({ data: 'title' });
      expect(result.current.controller.field.name).toBe('title');

      act(() => {
        result.current.controller.field.onChange('changed');
      });

      expect(result.current.form.getValues('title')).toBe('changed');

      act(() => {
        result.current.wrapped.setValues({ data: 'again' });
      });

      expect(result.current.form.getValues('title')).toBe('again');
    });

    it('should reshape array items for useFieldArray', () => {
      type Values = { items: { value: { inside: string } }[] };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { items: [{ value: { inside: 'a' } }] },
        });
        const items = form.select('items').select([{ data: 'value.inside' }]);

        return {
          form,
          items,
          fieldArray: useFieldArray({ control: items.control }),
        };
      });

      expect(result.current.fieldArray.fields).toEqual([
        { data: 'a', id: expect.any(String) },
      ]);
      expect(result.current.items.getValues()).toEqual([{ data: 'a' }]);

      act(() => {
        result.current.fieldArray.append({ data: 'b' });
      });

      expect(result.current.form.getValues('items')).toEqual([
        { value: { inside: 'a' } },
        { value: { inside: 'b' } },
      ]);
      expect(result.current.fieldArray.fields).toEqual([
        { data: 'a', id: expect.any(String) },
        { data: 'b', id: expect.any(String) },
      ]);

      act(() => {
        result.current.fieldArray.update(0, { data: 'c' });
        result.current.fieldArray.insert(1, [{ data: 'd' }]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { value: { inside: 'c' } },
        { value: { inside: 'd' } },
        { value: { inside: 'b' } },
      ]);

      act(() => {
        result.current.fieldArray.replace([{ data: 'e' }]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { value: { inside: 'e' } },
      ]);

      const item = result.current.items.select(0);

      expect(item.getValues()).toEqual({ data: 'e' });
      expect(item.register('data').name).toBe('items.0.value.inside');
      expect(result.current.items.register('0.data').name).toBe(
        'items.0.value.inside',
      );
    });

    it.each([
      ['remove', (fieldArray: any) => fieldArray.remove(1), ['a', 'c', 'd']],
      [
        'move',
        (fieldArray: any) => fieldArray.move(3, 0),
        ['d', 'a', 'b', 'c'],
      ],
      [
        'swap',
        (fieldArray: any) => fieldArray.swap(0, 2),
        ['c', 'b', 'a', 'd'],
      ],
    ])('should keep reshaped array indices after %s', (_, action, expected) => {
      type Values = {
        items: { value: { inside: string; tag: string } }[];
      };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: {
            items: ['a', 'b', 'c', 'd'].map((inside) => ({
              value: { inside, tag: `${inside}-tag` },
            })),
          },
        });
        const items = form
          .select('items')
          .select([{ data: 'value.inside', tag: 'value.tag' }]);

        return {
          form,
          items,
          fieldArray: useFieldArray({ control: items.control }),
          last: useWatch({
            control: items.control,
            name: `${expected.length - 1}.data` as '0.data',
          }),
        };
      });

      act(() => action(result.current.fieldArray));

      expect(
        result.current.fieldArray.fields.map(({ data, tag }) => [data, tag]),
      ).toEqual(expected.map((inside) => [inside, `${inside}-tag`]));
      expect(result.current.form.getValues('items')).toEqual(
        expected.map((inside) => ({
          value: { inside, tag: `${inside}-tag` },
        })),
      );
      expect(result.current.last).toBe(expected[expected.length - 1]);

      expected.forEach((inside, index) => {
        const item = result.current.items.select(index);

        expect(item.getValues()).toEqual({
          data: inside,
          tag: `${inside}-tag`,
        });
        expect(item.register('tag').name).toBe(`items.${index}.value.tag`);
        expect(
          result.current.items.register(`${index}.data` as '0.data').name,
        ).toBe(`items.${index}.value.inside`);
      });

      act(() => {
        result.current.items.select(0).setValue('data', 'changed');
      });

      expect(result.current.form.getValues('items.0.value.inside')).toBe(
        'changed',
      );
    });

    it('should map fields to item selections', () => {
      const App = () => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items');
        const { fields } = useFieldArray({ control: items.control });

        return (
          <>
            {items.map(fields, (field, item, index, all, origin) => (
              <input
                key={field.id}
                data-origin={origin.name}
                data-count={all.length}
                aria-label={String(index)}
                {...item.register('name')}
              />
            ))}
          </>
        );
      };

      render(<App />);

      const inputs = screen.getAllByRole('textbox');

      expect(inputs).toHaveLength(2);
      expect(inputs[1]).toHaveAttribute('name', 'items.1.name');
      expect(inputs[1]).toHaveValue('b');
      expect(inputs[1]).toHaveAttribute('data-origin', 'items');
      expect(inputs[1]).toHaveAttribute('data-count', '2');
    });

    it('should map reshaped array fields to reshaped item selections', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items').select([{ label: 'name' }]);
        const { fields } = useFieldArray({ control: items.control });

        return items.map(fields, (field, item) => [
          field.label,
          item.getValues(),
        ]);
      });

      expect(result.current).toEqual([
        ['a', { label: 'a' }],
        ['b', { label: 'b' }],
      ]);
    });

    it('should apply useWatch default values through the scope', () => {
      type Values = { user: { firstName?: string; lastName?: string } };

      const { result } = renderHook(() => {
        const form = useForm<Values>();
        const user = form.select('user');
        const person = user.select({ name: 'firstName' });

        return {
          names: useWatch({
            control: user.control,
            name: ['firstName', 'lastName'],
            defaultValue: { firstName: 'first', lastName: 'last' },
          }),
          person: useWatch({
            control: person.control,
            defaultValue: { name: 'name' },
          }),
        };
      });

      expect(result.current.names).toEqual(['first', 'last']);
      expect(result.current.person).toEqual({ name: 'name' });
    });

    it('should keep the useWatch defaultValue of unset fields in a reshaped selection', () => {
      const { result } = renderHook(() => {
        const form = useForm<Partial<FormValues>>({
          defaultValues: { user: { lastName: 'luo' } },
        });
        const { control } = form.select({
          first: 'user.firstName',
          last: 'user.lastName',
        });

        return {
          setValue: form.setValue,
          person: useWatch({
            control,
            defaultValue: { first: 'bill', last: 'bob' },
          }),
        };
      });

      expect(result.current.person).toEqual({ first: 'bill', last: 'luo' });

      act(() => result.current.setValue('user.lastName', 'lee'));

      expect(result.current.person).toEqual({ first: 'bill', last: 'lee' });

      act(() => result.current.setValue('user.firstName', 'jane'));

      expect(result.current.person).toEqual({ first: 'jane', last: 'lee' });
    });

    it('should resolve mapped array item names before and after array operations', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items').select([{ title: 'name' }]);

        return {
          form,
          items,
          fieldArray: useFieldArray({ control: items.control }),
        };
      });
      const expectNames = (names: string[]) =>
        names.forEach((name, index) => {
          const item = result.current.items.select(index);

          expect(item.register('title').name).toBe(`items.${index}.name`);
          expect(item.getValues()).toEqual({ title: name });
        });

      expectNames(['a', 'b']);

      act(() => {
        result.current.fieldArray.append({ title: 'c' });
      });

      expectNames(['a', 'b', 'c']);

      act(() => {
        result.current.fieldArray.insert(1, { title: 'd' });
      });

      expectNames(['a', 'd', 'b', 'c']);

      act(() => {
        result.current.fieldArray.move(0, 3);
      });

      expectNames(['d', 'b', 'c', 'a']);

      act(() => {
        result.current.fieldArray.remove(0);
      });

      expectNames(['b', 'c', 'a']);
      expect(result.current.form.getValues('items')).toEqual([
        { name: 'b' },
        { name: 'c' },
        { name: 'a' },
      ]);
    });

    it.each([
      ['move', (fieldArray: any) => fieldArray.move(0, 2), ['b', 'c', 'a']],
      ['swap', (fieldArray: any) => fieldArray.swap(0, 2), ['c', 'b', 'a']],
    ])(
      'should pass matching fields and items to map after %s',
      (_, action, expected) => {
        let fieldArray: any;

        const App = () => {
          const form = useForm<FormValues>({
            defaultValues: {
              ...defaultValues,
              items: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
            },
          });
          const items = form.select('items');
          fieldArray = useFieldArray({ control: items.control });

          return (
            <>
              {items.map(fieldArray.fields, (field: any, item, index) => (
                <p key={field.id}>
                  {`${index}:${field.name}:${item.getValues().name}:${item.name}`}
                </p>
              ))}
            </>
          );
        };

        render(<App />);

        act(() => action(fieldArray));

        expect(
          screen.getAllByText(/^\d:/).map((node) => node.textContent),
        ).toEqual(
          expected.map(
            (name, index) => `${index}:${name}:${name}:items.${index}`,
          ),
        );
      },
    );

    it('should resolve names through chained maps', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const person = result.current.select('user').select({
        first: 'firstName',
        city: 'address.city',
      });
      const renamed = person.select({ name: 'first', town: 'city' });
      const title = result.current
        .select('items')
        .select([{ title: 'name' }])
        .select(1)
        .select({ heading: 'title' });

      expect(renamed.register('name').name).toBe('user.firstName');
      expect(renamed.register('town').name).toBe('user.address.city');
      expect(renamed.getValues()).toEqual({ name: 'bill', town: 'sydney' });
      expect(renamed.select('name')).toBe(
        result.current.select('user.firstName'),
      );
      expect(title.register('heading').name).toBe('items.1.name');
      expect(title.getValues()).toEqual({ heading: 'b' });
    });

    it('should read and write two names mapped to the same field', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const aliases = result.current
        .select('user')
        .select({ first: 'firstName', alias: 'firstName' });

      expect(aliases.getValues()).toEqual({ first: 'bill', alias: 'bill' });
      expect(aliases.register('alias').name).toBe('user.firstName');

      act(() => {
        aliases.setValue('first', 'kotaro');
      });

      expect(aliases.getValues('alias')).toBe('kotaro');

      act(() => {
        aliases.setValues({ first: 'jane' });
      });

      expect(aliases.getValues('alias')).toBe('jane');

      act(() => {
        aliases.setValues({ first: 'first', alias: 'alias' });
      });

      expect(result.current.getValues('user.firstName')).toBe('alias');
    });

    it('should keep other mapped fields when one is unregistered', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        form.register('user.firstName', { required: 'required' });
        form.register('user.lastName', { required: 'required' });

        return form;
      });
      const person = result.current
        .select('user')
        .select({ name: 'firstName', surname: 'lastName' });

      act(() => {
        person.setError('surname', { message: 'surname' });
        person.unregister('name');
      });

      expect(person.getValues()).toEqual({ surname: 'luo' });
      expect(person.getValues('surname')).toBe('luo');
      expect(person.getErrors()).toEqual({
        surname: expect.objectContaining({ message: 'surname' }),
      });
      expect(result.current.control._names.mount.has('user.lastName')).toBe(
        true,
      );
    });

    it('should only unregister mapped fields when unregister has no name', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      act(() => {
        result.current.register('user.firstName');
        result.current.register('user.lastName');
        result.current.register('user.address.city');
      });

      act(() => {
        result.current
          .select('user')
          .select({ name: 'firstName', town: 'address.city' })
          .unregister();
      });

      expect(result.current.getValues('user')).toEqual({ lastName: 'luo' });
      expect([...result.current.control._names.mount]).toEqual([
        'user.lastName',
      ]);
    });

    it('should use hooks on reshaped array items', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const item = form
          .select('items')
          .select([{ title: 'name' }])
          .select(1);

        return {
          form,
          title: useWatch({ control: item.control, name: 'title' }),
          value: useWatch({ control: item.control }),
          controller: useController({ control: item.control, name: 'title' }),
        };
      });

      expect(result.current.title).toBe('b');
      expect(result.current.value).toEqual({ title: 'b' });
      expect(result.current.controller.field.name).toBe('items.1.name');

      act(() => {
        result.current.controller.field.onChange('changed');
      });

      expect(result.current.form.getValues('items.1.name')).toBe('changed');
      expect(result.current.title).toBe('changed');
      expect(result.current.value).toEqual({ title: 'changed' });
    });

    it('should keep unrelated fields when mapped setValues updates one field', () => {
      type Values = {
        title: string;
        user: {
          firstName: string;
          lastName: string;
          address: { city: string; postcode: string };
        };
      };
      const values: Values = {
        title: 'title',
        user: {
          firstName: 'bill',
          lastName: 'luo',
          address: { city: 'sydney', postcode: '2000' },
        },
      };

      const { result } = renderHook(() =>
        useForm<Values>({ defaultValues: values }),
      );
      const person = result.current.select('user').select({
        first: 'firstName',
        last: 'lastName',
        town: 'address.city',
      });

      act(() => {
        person.setValues({ first: 'kotaro' });
      });

      expect(result.current.getValues()).toEqual({
        ...values,
        user: { ...values.user, firstName: 'kotaro' },
      });

      act(() => {
        person.setValues((current) => ({ ...current, town: 'tokyo' }));
      });

      expect(result.current.getValues()).toEqual({
        title: 'title',
        user: {
          firstName: 'kotaro',
          lastName: 'luo',
          address: { city: 'tokyo', postcode: '2000' },
        },
      });
    });

    it('should only touch supplied fields when setValues uses shouldTouch', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        form.register('title');
        form.register('user.firstName');
        form.register('user.lastName');
        form.register('user.address.city');

        return { form, touchedFields: form.formState.touchedFields };
      });

      act(() => {
        result.current.form
          .select({ first: 'user.firstName', last: 'user.lastName' })
          .setValues({ first: 'kotaro' }, { shouldTouch: true });
      });

      expect(result.current.touchedFields).toEqual({
        user: { firstName: true },
      });

      act(() => {
        result.current.form
          .select('user.address')
          .setValues({ city: 'tokyo' }, { shouldTouch: true });
      });

      expect(result.current.touchedFields).toEqual({
        user: { firstName: true, address: { city: true } },
      });
    });

    it('should only notify changed fields when mapped setValues runs', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        form.register('user.firstName');
        form.register('user.lastName');

        return { form, touchedFields: form.formState.touchedFields };
      });
      const callback = jest.fn();
      const unsubscribe = result.current.form.subscribe({
        formState: { values: true },
        callback,
      });
      const person = result.current.form.select({
        first: 'user.firstName',
        last: 'user.lastName',
      });

      act(() => {
        person.setValues({ first: 'kotaro', last: 'luo' });
      });

      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback.mock.calls[0][0].name).toBe('user.firstName');

      callback.mockClear();

      act(() => {
        person.setValues({ first: 'kotaro', last: 'luo' });
      });

      expect(callback).not.toHaveBeenCalled();

      act(() => {
        person.setValues(
          { first: 'kotaro', last: 'luo' },
          { shouldTouch: true },
        );
      });

      expect(result.current.touchedFields).toEqual({
        user: { firstName: true, lastName: true },
      });

      unsubscribe();
    });

    it.each(['nested', 'mapped'])(
      'should notify %s isDirty subscribers while the form stays dirty',
      (kind) => {
        const form = createFormControl({ defaultValues });
        const callback = jest.fn();
        const selection =
          kind === 'nested'
            ? form.select('user')
            : form.select({ name: 'user.firstName' });
        const unsubscribe = selection.subscribe({
          formState: { isDirty: true },
          callback: ({ isDirty }) => callback(isDirty),
        });

        form.setValue('title', 'changed', { shouldDirty: true });
        expect(callback).not.toHaveBeenCalled();

        form.setValue('user.firstName', 'kotaro', { shouldDirty: true });
        form.setValue('user.firstName', defaultValues.user.firstName, {
          shouldDirty: true,
        });

        expect(callback.mock.calls).toEqual([[true], [false]]);
        unsubscribe();
      },
    );

    it('should keep root isDirty subscriptions independent of dirtyFields', () => {
      const form = createFormControl({ defaultValues });
      const callback = jest.fn();
      const unsubscribe = form.select().subscribe({
        formState: { isDirty: true },
        callback: ({ isDirty }) => callback(isDirty),
      });

      form.setValue('title', 'changed', { shouldDirty: true });
      form.setValue('user.firstName', 'kotaro', { shouldDirty: true });

      expect(callback.mock.calls).toEqual([[true]]);
      unsubscribe();
    });

    it('should report mapped values and names to subscribe', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const callback = jest.fn();
      const unsubscribe = result.current
        .select('user')
        .select({ name: 'firstName', town: 'address.city' })
        .subscribe({ formState: { values: true }, callback });

      act(() => {
        result.current.setValue('title', 'changed');
        result.current.setValue('user.lastName', 'changed');
      });

      expect(callback).not.toHaveBeenCalled();

      act(() => {
        result.current.setValue('user.address.city', 'tokyo');
      });

      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback.mock.lastCall[0].name).toBe('town');
      expect(callback.mock.lastCall[0].values).toEqual({
        name: 'bill',
        town: 'tokyo',
      });

      act(() => {
        result.current.setValue('user.firstName', 'kotaro');
      });

      expect(callback.mock.lastCall[0].name).toBe('name');
      expect(callback.mock.lastCall[0].values).toEqual({
        name: 'kotaro',
        town: 'tokyo',
      });

      unsubscribe();
    });

    it('should expose validation state under mapped names', async () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({
          defaultValues: {
            ...defaultValues,
            user: { ...defaultValues.user, firstName: '' },
          },
        });

        form.register('user.firstName', { required: 'name' });
        form.register('user.address.city', {
          validate: (value) => value !== 'invalid' || 'town',
        });

        const person = form
          .select('user')
          .select({ name: 'firstName', town: 'address.city' });

        return {
          form,
          person,
          formState: useFormState({ control: person.control }),
        };
      });

      await act(async () => {
        expect(await result.current.person.trigger('name')).toBe(false);
      });

      expect(result.current.formState.errors).toEqual({
        name: expect.objectContaining({ message: 'name' }),
      });
      expect(result.current.person.getFieldState('name').invalid).toBe(true);
      expect(result.current.formState.isValid).toBe(false);

      act(() => {
        result.current.form.setValue('user.address.city', 'invalid');
      });

      await act(async () => {
        expect(await result.current.person.trigger()).toBe(false);
      });

      expect(result.current.formState.errors).toEqual({
        name: expect.objectContaining({ message: 'name' }),
        town: expect.objectContaining({ message: 'town' }),
      });

      act(() => {
        result.current.person.setError('town', {
          type: 'manual',
          message: 'manual',
        });
      });

      expect(result.current.formState.errors.town).toMatchObject({
        message: 'manual',
      });
      expect(
        result.current.person.getFieldState('town', result.current.formState)
          .error,
      ).toMatchObject({ message: 'manual' });

      act(() => {
        result.current.form.setValue('user.firstName', 'bill');
        result.current.form.setValue('user.address.city', 'tokyo');
      });

      await act(async () => {
        expect(await result.current.person.trigger()).toBe(true);
      });

      expect(result.current.formState.errors).toEqual({});
      expect(result.current.person.getFieldState('name').invalid).toBe(false);
      expect(result.current.person.getFieldState('town').invalid).toBe(false);
      expect(result.current.formState.isValid).toBe(true);
    });

    it('should preserve a manual error on a reshaped array selection', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items').select([{ label: 'name' }]);

        return { items, formState: useFormState({ control: form.control }) };
      });
      const error = { type: 'manual', message: 'Invalid items' };

      expect(result.current.formState.errors).toEqual({});
      act(() => result.current.items.setError(error));

      expect(result.current.items.getErrors()).toMatchObject(error);
      expect(result.current.formState.errors.items).toMatchObject(error);

      act(() => result.current.items.clearErrors());

      expect(result.current.items.getErrors()).toBeUndefined();
      expect(result.current.formState.errors).toEqual({});
    });

    it('should prefer a selected field over a row message with the same key', () => {
      const form = createFormControl<FormValues>({ defaultValues });
      const items = form.select('items').select([{ message: 'name' }]);
      const error = { type: 'required', message: 'Name required' };

      form.setError('items.0.name', error);
      form.setError('items.0', { message: 'Invalid row' });

      expect(items.getErrors()?.[0]?.message).toEqual(error);
      expect(items.select(0).getErrors().message).toEqual(error);
      expect(items.select(0).formState.errors.message).toEqual(error);
      expect(items.select(0).getErrors('message')).toEqual(error);

      form.clearErrors('items.0.name');
      expect(items.getErrors()?.[0]?.message).toBe('Invalid row');
      expect(items.select(0).getErrors('message')).toBeUndefined();
    });

    it('should exclude an unselected field named ref from row errors', () => {
      const form = createFormControl({
        defaultValues: { items: [{ name: 'a', ref: '' }] },
      });
      const items = form.select('items').select([{ label: 'name' }]);
      const error = { type: 'required' };

      form.setError('items.0', { message: 'Invalid row' });
      form.setError('items.0.ref', { type: 'manual' });
      form.setError('items.0.name', error);

      const expected = { label: error, message: 'Invalid row' };
      expect(items.getErrors()).toEqual([expected]);
      expect(items.select(0).getErrors()).toEqual(expected);
      expect(items.select(0).formState.errors).toEqual(expected);
      expect(form.getErrors('items.0.ref')).toEqual({ type: 'manual' });
    });

    it('should isolate nested and empty errors without default values', () => {
      const form = createFormControl<{
        items: { user: { name: string }; hidden: string; ref: string }[];
      }>();
      const items = form.select('items').select([{ label: 'user.name' }]);
      const error = { type: 'required' };

      form.setError('items.0.user.name', error);
      form.setError('items.0.hidden', {});
      form.setError('items.0.ref', {});

      expect(items.getErrors()).toEqual([{ label: error }]);
      expect(items.select(0).getErrors()).toEqual({ label: error });
    });

    it('should map externally supplied row errors without exposing other fields', () => {
      const field = { type: 'required' };
      const row = { type: 'manual', message: 'Invalid row' };
      const form = createFormControl({
        defaultValues: { items: [{ name: '', ref: '', price: 0 }] },
        errors: {
          items: [{ ...row, name: field, ref: field, price: field }],
        },
      });
      const items = form.select('items').select([{ type: 'name' }]);

      const expected = { type: field, message: row.message };
      expect(items.getErrors()).toEqual([expected]);
      expect(items.select(0).formState.errors).toEqual(expected);
    });

    it('should map a field named types only when selected', () => {
      const form = createFormControl({
        defaultValues: { items: [{ name: '', types: '' }] },
      });
      const items = form.select('items');
      const error = { type: 'required', message: 'Missing types' };

      form.setError('items.0.types', error);

      expect(items.select([{ label: 'name' }]).getErrors()).toEqual([{}]);
      expect(items.select([{ label: 'types' }]).getErrors()).toEqual([
        { label: error },
      ]);
    });

    it('should not restore a row message after its key is replaced and cleared', () => {
      const form = createFormControl({
        defaultValues: { items: [{ name: 'a', message: '' }] },
      });
      const items = form.select('items').select([{ label: 'name' }]);

      form.setError('items.0', { type: 'manual', message: 'Invalid row' });
      form.setError('items.0.message', { type: 'required' });
      form.clearErrors('items.0.message');

      expect(form.getErrors('items.0')).toEqual({ type: 'manual' });
      expect(items.getErrors()).toEqual([{ type: 'manual' }]);
    });

    it('should preserve the registered row reference without a name property', () => {
      const form = createFormControl<FormValues>({ defaultValues });
      const items = form.select('items').select([{ label: 'name' }]);
      const ref = { focus: jest.fn() };

      form.register('items.0').ref(ref);
      form.setError('items.0', {});

      expect(items.getErrors()?.[0]?.ref).toBe(ref);
      expect(items.select(0).getErrors()).toHaveProperty('ref', ref);
    });

    it('should preserve the ref of a registered row with an empty error', () => {
      const form = createFormControl<FormValues>({ defaultValues });
      const items = form.select('items').select([{ label: 'name' }]);

      form.register('items.0');
      form.setError('items.0', {});

      const ref = form.getFieldState('items.0').error?.ref;

      expect(ref).toBeDefined();
      expect(items.getErrors()?.[0]?.ref).toBe(ref);
      expect(items.select(0).getErrors()).toHaveProperty('ref', ref);
    });

    it('should preserve a manual row error on a reshaped array selection', () => {
      const form = createFormControl<FormValues>({ defaultValues });
      const items = form.select('items').select([{ label: 'name' }]);
      const error = {
        type: 'manual',
        message: 'Invalid row',
        types: { server: ['Missing name', 'Invalid price'] },
      };

      form.setError('items.0', error);

      expect(items.getErrors()).toEqual([error]);
      expect(items.select(0).formState.errors).toEqual(error);
      expect(items.select(0).getErrors()).toMatchObject(error);

      form.clearErrors('items.0');
      expect(items.getErrors()).toBeUndefined();
    });

    it('should keep sparse row errors separate from the array root error', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items').select([{ label: 'name' }]);

        return { form, items, state: useFormState({ control: form.control }) };
      });
      const row = { types: { server: 'Invalid row' } };
      const root = { type: 'maxLength', message: 'Too many items' };

      expect(result.current.state.errors).toEqual({});
      act(() => {
        result.current.form.setError('items.1', row);
        result.current.form.setError('items.root', root);
      });

      const errors = result.current.items.getErrors();

      expect(Array.isArray(errors)).toBe(true);
      expect(errors?.[0]).toBeUndefined();
      expect(errors?.[1]).toMatchObject(row);
      expect(errors).toMatchObject({ 1: row, root });
      expect(result.current.state.errors.items).toMatchObject({ 1: row, root });

      act(() => result.current.form.clearErrors('items.1'));

      expect(result.current.items.getErrors()?.[1]).toBeUndefined();
      expect(result.current.items.getErrors()).toMatchObject({ root });
      expect(result.current.state.errors.items).toMatchObject({ root });
    });

    it('should keep field errors separate from row errors when selecting a single field per item', () => {
      const form = createFormControl<FormValues>({ defaultValues });
      const names = form.select('items').select(['name']);
      const field = { type: 'required', message: 'Name required' };
      const row = { type: 'manual', message: 'Invalid row' };

      form.setError('items.0', row);
      expect(names.getErrors()?.[0]).toBeUndefined();

      form.setError('items.0.name', field);
      expect(names.getErrors()?.[0]).toEqual(field);
      expect(names.select(0).getErrors()).toEqual(field);

      form.setError('items.0', row);
      expect(names.getErrors()?.[0]).toEqual(field);
      expect(form.getFieldState('items.0').error).toMatchObject(row);
    });

    it('should reshape selected fields alongside manual array and row errors', () => {
      const form = createFormControl({
        defaultValues: { items: [{ name: 'a', price: 1 }] },
      });
      const items = form.select('items').select([{ label: 'name' }]);
      const error = { type: 'required', message: 'Name required' };
      const rowError = { message: 'Invalid row', types: { server: 'Invalid' } };

      form.setError('items.0.name', error);
      form.setError('items.0.price', { type: 'min' });
      form.setError('items.0', rowError);
      items.setError({ message: 'Invalid items' });

      expect(items.getErrors()).toEqual({
        0: { ...rowError, label: error },
        message: 'Invalid items',
      });
    });

    it('should keep the field array root error under a reshaped array selection', async () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items').select([{ label: 'name' }]);

        form.formState.errors;

        return {
          form,
          items,
          fieldArray: useFieldArray({
            control: items.control,
            rules: { maxLength: { value: 1, message: 'too many' } },
          }),
          formState: useFormState({ control: items.control }),
        };
      });

      await act(async () => {
        await result.current.form.handleSubmit(() => {})();
      });

      expect(result.current.form.formState.errors.items?.root).toMatchObject({
        type: 'maxLength',
        message: 'too many',
      });
      expect(result.current.items.formState.errors.root).toMatchObject({
        message: 'too many',
      });
      expect(result.current.formState.errors.root).toMatchObject({
        message: 'too many',
      });
      expect(result.current.items.getErrors()?.root).toMatchObject({
        message: 'too many',
      });

      act(() => {
        result.current.fieldArray.remove(1);
      });

      await act(async () => {
        await result.current.form.handleSubmit(() => {})();
      });

      expect(result.current.items.formState.errors.root).toBeUndefined();
    });

    it('should keep hidden fields with their rows when writing a reshaped array', () => {
      type Values = { items: { name: string; id: number }[] };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: {
            items: [
              { name: 'a', id: 1 },
              { name: 'b', id: 2 },
            ],
          },
        });
        const items = form.select('items').select([{ label: 'name' }]);

        return {
          form,
          items,
          controller: useController({ control: items.control }),
        };
      });

      act(() => {
        result.current.items.setValues([{ label: 'b' }, { label: 'a' }]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { name: 'b', id: 2 },
        { name: 'a', id: 1 },
      ]);

      act(() => {
        result.current.controller.field.onChange([{ label: 'a' }]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { name: 'a', id: 1 },
      ]);
    });

    it('should not reuse hidden fields when inserting a row into a reshaped array', () => {
      type Values = { items: { name: string; id?: number }[] };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: {
            items: [
              { name: 'a', id: 1 },
              { name: 'b', id: 2 },
            ],
          },
        });

        return {
          form,
          items: form.select('items').select([{ label: 'name' }]),
        };
      });

      act(() => {
        result.current.items.setValues([
          { label: 'x' },
          { label: 'a' },
          { label: 'b' },
        ]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { name: 'x' },
        { name: 'a', id: 1 },
        { name: 'b', id: 2 },
      ]);
    });

    it('should match rows when resetting a reshaped array default value', () => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: {
            items: [
              { name: 'a', id: 1 },
              { name: 'b', id: 2 },
            ],
          },
        }),
      );
      const { register, getValues, select } = result.current;

      register('items');

      act(() =>
        select('items')
          .select([{ label: 'name' }])
          .resetField({ defaultValue: [{ label: 'b' }] }),
      );

      expect(getValues('items')).toEqual([{ name: 'b', id: 2 }]);
    });

    it('should write array-valued items of a reshaped array as values', () => {
      type Values = { items: { tags: string[]; qty: number }[] };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { items: [{ tags: ['a'], qty: 1 }] },
        });
        const tags = form.select('items').select(['tags']);

        return {
          form,
          controller: useController({ control: tags.control }),
        };
      });

      expect(result.current.controller.field.value).toEqual([['a']]);

      act(() => {
        result.current.controller.field.onChange([['c', 'd']]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { tags: ['c', 'd'], qty: 1 },
      ]);
    });

    it('should keep a row when clearing its value in a string-template array', () => {
      type Values = { items: { name?: string; id: number }[] };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { items: [{ name: 'a', id: 1 }] },
        });

        return {
          form,
          controller: useController({
            control: form.select('items').select(['name']).control,
          }),
        };
      });

      act(() => {
        result.current.controller.field.onChange([undefined]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { name: undefined, id: 1 },
      ]);
      expect(result.current.controller.field.value).toEqual([undefined]);
    });

    it('should keep hidden fields when a row is edited to match another row', () => {
      type Values = { items: { name: string; id: number }[] };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: {
            items: [
              { name: 'a', id: 1 },
              { name: 'b', id: 2 },
            ],
          },
        });

        return {
          form,
          items: form.select('items').select([{ label: 'name' }]),
        };
      });

      act(() => {
        result.current.items.setValues([{ label: 'b' }, { label: 'b' }]);
      });

      expect(result.current.form.getValues('items')).toEqual([
        { name: 'b', id: 1 },
        { name: 'b', id: 2 },
      ]);
    });

    it('should keep hidden fields when every row is edited to the next value', () => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: {
            items: [
              { name: 'a', id: 1 },
              { name: 'b', id: 2 },
            ],
          },
        }),
      );

      act(() => {
        result.current
          .select('items')
          .select([{ label: 'name' }])
          .setValues([{ label: 'b' }, { label: 'c' }]);
      });

      expect(result.current.getValues('items')).toEqual([
        { name: 'b', id: 1 },
        { name: 'c', id: 2 },
      ]);
    });

    it('should keep hidden fields when rows are edited and appended together', () => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: {
            items: [
              { name: 'a', id: 1 },
              { name: 'b', id: 2 },
            ],
          },
        }),
      );

      act(() => {
        result.current
          .select('items')
          .select([{ label: 'name' }])
          .setValues([{ label: 'b' }, { label: 'c' }, { label: 'd' }]);
      });

      expect(result.current.getValues('items')).toEqual([
        { name: 'b', id: 1 },
        { name: 'c', id: 2 },
        { name: 'd' },
      ]);
    });

    it.each([
      ['bad', [2, 1, 3]],
      ['bcad', [2, 3, 1, undefined]],
      ['bcd', [1, 2, 3]],
      ['dab', [1, 2, 3]],
      ['cba', [3, 2, 1]],
      ['dabc', [undefined, 1, 2, 3]],
      ['ca', [3, 1]],
    ])('should match hidden fields when rows abc become %s', (names, ids) => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: {
            items: [
              { name: 'a', id: 1 },
              { name: 'b', id: 2 },
              { name: 'c', id: 3 },
            ],
          },
        }),
      );

      act(() => {
        result.current
          .select('items')
          .select([{ label: 'name' }])
          .setValues([...names].map((label) => ({ label })));
      });

      expect(result.current.getValues('items').map(({ id }) => id)).toEqual(
        ids,
      );
    });

    it('should update useWatch when switching between reshaped selections', () => {
      const { result, rerender } = renderHook(
        ({ field }: { field: 'name' | 'email' }) => {
          const { select } = useForm({
            defaultValues: { items: [{ name: 'a', email: 'b' }] },
          });

          return useWatch({
            control: select('items').select([{ label: field }]).control,
          });
        },
        { initialProps: { field: 'name' } as { field: 'name' | 'email' } },
      );

      expect(result.current).toEqual([{ label: 'a' }]);

      rerender({ field: 'email' });

      expect(result.current).toEqual([{ label: 'b' }]);
    });

    it('should clear a mapped field set to undefined in a reshaped array', () => {
      type Values = { items: { name?: string; id: number }[] };

      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { items: [{ name: 'a', id: 1 }] },
        });
        const items = form.select('items').select([{ label: 'name' }]);

        return {
          form,
          items,
          controller: useController({ control: items.control }),
        };
      });

      act(() => {
        result.current.controller.field.onChange([{ label: undefined }]);
      });

      expect(result.current.form.getValues('items')).toEqual([{ id: 1 }]);

      act(() => {
        result.current.items.setValues([{ label: 'b' }]);
      });

      act(() => {
        result.current.items.setValues([{ label: undefined }]);
      });

      expect(result.current.form.getValues('items')).toEqual([{ id: 1 }]);
    });

    it('should return the same selection from type helpers', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const user = result.current.select('user');

      expect(user.narrow('firstName', 'bill')).toBe(user);
      expect(user.cast()).toBe(user);
      expect(user.select()).toBe(user);
    });
  });

  describe('scoped names and rules', () => {
    it('should resolve a leaf picked from a string item template', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const leaf = result.current.select('items').select(['name']).select(0);

      expect(leaf.getValues()).toBe('a');
      expect(leaf.register().name).toBe('items.0.name');
    });

    it('should resolve an object template on an item template selection', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      expect(
        result.current
          .select('items')
          .select([{ label: 'name' }])
          .select({ first: '0.label' })
          .getValues(),
      ).toEqual({ first: 'a' });
    });

    it('should scope deps and validate values in register', async () => {
      const validate = jest.fn(() => true);
      const leafValidate = jest.fn(() => true);
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues, mode: 'onChange' }),
      );
      const user = result.current.select('user');

      user.register('lastName', { validate });
      const { onChange } = user.register('firstName', { deps: 'lastName' });
      result.current.select('title').register({ validate: leafValidate });

      await act(() =>
        onChange({ target: { name: 'user.firstName', value: 'kotaro' } }),
      );

      expect(validate).toHaveBeenCalledWith('luo', {
        ...defaultValues.user,
        firstName: 'kotaro',
      });

      await act(() => result.current.trigger('title'));

      expect(leafValidate).toHaveBeenCalledWith('title', { '': 'title' });
    });

    it.each([
      ['a function', (validate: () => Promise<boolean>) => validate],
      ['an object', (validate: () => Promise<boolean>) => ({ validate })],
    ])(
      'should track isValidating when async validate is %s',
      async (_, getValidate) => {
        let resolveValidation: (value: boolean) => void = () => {};
        const { result } = renderHook(() => {
          const form = useForm<FormValues>({ defaultValues });
          const user = form.select('user');

          user.register('firstName', {
            validate: getValidate(
              async () =>
                await new Promise<boolean>((resolve) => {
                  resolveValidation = resolve;
                }),
            ),
          });

          return {
            form,
            user,
            formState: useFormState({ control: user.control }),
          };
        });

        result.current.formState.isValidating;
        result.current.formState.validatingFields;

        let validation: Promise<boolean>;

        await act(async () => {
          validation = result.current.form.trigger();
        });

        expect(result.current.formState.isValidating).toBe(true);
        expect(result.current.formState.validatingFields).toEqual({
          firstName: true,
        });

        await act(async () => {
          resolveValidation(true);
          expect(await validation).toBe(true);
        });

        expect(result.current.formState.isValidating).toBe(false);
        expect(result.current.formState.validatingFields).toEqual({});
      },
    );

    it.each([
      ['a function', (validate: () => boolean) => validate],
      ['an object', (validate: () => boolean) => ({ validate })],
    ])(
      'should not trigger isValidating when sync validate is %s',
      async (_, getValidate) => {
        const validate = jest.fn(() => true);
        const callback = jest.fn();
        const { result } = renderHook(() => {
          const form = useForm<FormValues>({ defaultValues });
          form
            .select('user')
            .register('firstName', { validate: getValidate(validate) });
          return form;
        });

        const unsubscribe = result.current.subscribe({
          formState: { isValidating: true, validatingFields: true },
          callback: ({ isValidating }) => callback(isValidating),
        });

        await act(async () => {
          expect(await result.current.trigger()).toBe(true);
        });

        expect(validate).toHaveBeenCalled();
        expect(callback).not.toHaveBeenCalledWith(true);

        unsubscribe();
      },
    );

    it('should only track validation of selected fields in a reshaped array', async () => {
      const form = createFormControl<{
        rows: { name: string; price: number }[];
      }>();
      const rows = form.select('rows').select([{ label: 'name' }]);
      const names = form.select('rows').select(['name']);

      form.register('rows.1.name', { validate: async () => true });
      form.register('rows.1.price', { validate: async () => true });

      expect(rows.formState.isValidating).toBe(false);

      const priceValidation = form.trigger('rows.1.price');
      expect(rows.formState.isValidating).toBe(false);
      expect(names.formState.isValidating).toBe(false);
      await priceValidation;

      const nameValidation = form.trigger('rows.1.name');
      expect(rows.formState.isValidating).toBe(true);
      expect(names.formState.isValidating).toBe(true);
      await nameValidation;

      expect(rows.formState.isValidating).toBe(false);
      expect(names.formState.isValidating).toBe(false);
    });

    it('should ignore inherited properties of the validation flags', () => {
      const form = createFormControl<{ toString: string }>();
      expect(form.select('toString').formState.isValidating).toBe(false);
    });

    it('should track validation of a whole row in a reshaped array', async () => {
      const form = createFormControl<FormValues>({ defaultValues });
      const items = form.select('items').select([{ label: 'name' }]);
      form.register('items.1', { validate: async () => true });

      expect(items.formState.isValidating).toBe(false);
      const validation = form.trigger('items.1');
      expect(items.formState.isValidating).toBe(true);
      await validation;
      expect(items.formState.isValidating).toBe(false);
    });

    it('should track validation of the entire reshaped array', async () => {
      const form = createFormControl<FormValues>({ defaultValues });
      const items = form.select('items').select([{ label: 'name' }]);
      items.register({ validate: async () => true });

      expect(items.formState.isValidating).toBe(false);
      const validation = items.trigger();
      expect(items.formState.isValidating).toBe(true);
      await validation;
      expect(items.formState.isValidating).toBe(false);
    });

    describe('when validating a path related to the selection', () => {
      type Values = {
        rows: { name: string; details: { name: string; price: number } }[];
      };
      type Form = ReturnType<typeof createFormControl<Values>>;

      const expectValidating = async (
        select: (form: Form) => { formState: { isValidating: boolean } },
        name: FieldPath<Values>,
        expected: boolean,
      ) => {
        const form = createFormControl<Values>();
        const selection = select(form);

        form.register(name, { validate: async () => true });
        expect(selection.formState.isValidating).toBe(false);

        const validation = form.trigger(name);
        expect(selection.formState.isValidating).toBe(expected);
        await validation;

        expect(selection.formState.isValidating).toBe(false);
      };

      it.each<[FieldPath<Values>]>([
        ['rows'],
        ['rows.1'],
        ['rows.1.name'],
        ['rows.1.details.name'],
      ])('should track %s with whole items selected', async (name) => {
        await expectValidating(
          (form) => form.select('rows').select(['']),
          name,
          true,
        );
        await expectValidating(
          (form) => form.select('rows').select([{ item: '' }]),
          name,
          true,
        );
      });

      it.each<[FieldPath<Values>, boolean]>([
        ['rows', true],
        ['rows.1', true],
        ['rows.1.details', true],
        ['rows.1.details.name', true],
        ['rows.1.details.price', false],
        ['rows.1.name', false],
      ])(
        'should track %s as %s with a nested field selected',
        async (name, expected) => {
          await expectValidating(
            (form) => form.select('rows').select([{ label: 'details.name' }]),
            name,
            expected,
          );
          await expectValidating(
            (form) => form.select('rows.1').select({ label: 'details.name' }),
            name,
            expected,
          );
          await expectValidating(
            (form) => form.select('rows.1.details.name'),
            name,
            expected,
          );
        },
      );
    });

    it('should scope validate values in Controller rules', async () => {
      const validate = jest.fn(() => true);
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        useController({
          control: form.select('user').control,
          name: 'firstName',
          rules: { validate },
        });

        return form;
      });

      await act(() => result.current.trigger('user.firstName'));

      expect(validate).toHaveBeenCalledWith('bill', defaultValues.user);
    });

    it('should pass options to unregister without a name', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      result.current.register('user.firstName');

      act(() => {
        result.current.select('user').unregister(undefined, {
          keepValue: true,
        });
      });

      expect(result.current.getValues('user')).toEqual(defaultValues.user);
    });

    it('should unregister unmounted values without a name', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      act(() => {
        result.current.select('user').unregister();
      });

      expect(result.current.getValues('user')).toBeUndefined();
      expect(result.current.getValues('title')).toBe('title');
    });

    it('should keep fields outside the item template on update', () => {
      type Values = { rows: { name: string; price: number }[] };
      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { rows: [{ name: 'a', price: 5 }] },
        });

        return {
          form,
          ...useFieldArray({
            control: form.select('rows').select([{ label: 'name' }]).control,
          }),
        };
      });

      act(() => {
        result.current.update(0, { label: 'b' });
      });

      expect(result.current.form.getValues('rows')).toEqual([
        { name: 'b', price: 5 },
      ]);
    });

    it('should keep a missing array undefined on an item template', () => {
      const { result } = renderHook(() =>
        useForm<{ rows?: { name: string }[] }>(),
      );

      expect(
        result.current
          .select('rows')
          .select([{ label: 'name' }])
          .getValues(),
      ).toBeUndefined();
    });

    it('should keep fields outside the item template on setValues', () => {
      type Values = { rows: { name: string; price: number }[] };
      const { result } = renderHook(() =>
        useForm<Values>({
          defaultValues: { rows: [{ name: 'a', price: 5 }] },
        }),
      );

      act(() => {
        result.current
          .select('rows')
          .select([{ label: 'name' }])
          .setValues((rows) => rows.map(() => ({ label: 'b' })));
      });

      expect(result.current.getValues('rows')).toEqual([
        { name: 'b', price: 5 },
      ]);
    });

    it('should scope validate values in field array rules', async () => {
      const validate = jest.fn(() => true);
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        useFieldArray({
          control: form.select('items').control,
          rules: { validate },
        });

        return form;
      });

      await act(() => result.current.trigger('items'));

      expect(validate).toHaveBeenCalledWith(defaultValues.items, {
        '': defaultValues.items,
      });
    });

    it('should store a reshaped resetField defaultValue in the form shape', () => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: {
            items: [
              { name: 'a', qty: 1 },
              { name: 'b', qty: 2 },
            ],
          },
        }),
      );
      const { register, getValues, select, resetField, formState } =
        result.current;
      const items = select('items').select([{ label: 'name' }]);

      formState.dirtyFields;
      register('items.0.name');
      register('items.0.qty');
      register('items.1.name');

      act(() => items.resetField('0', { defaultValue: { label: 'c' } }));

      expect(getValues('items')).toEqual([
        { name: 'c', qty: 1 },
        { name: 'b', qty: 2 },
      ]);
      expect(items.getValues()).toEqual([{ label: 'c' }, { label: 'b' }]);
      expect(result.current.formState.defaultValues).toEqual({
        items: [
          { name: 'c', qty: 1 },
          { name: 'b', qty: 2 },
        ],
      });

      act(() => items.resetField('1.label', { defaultValue: 'd' }));

      expect(getValues('items.1')).toEqual({ name: 'd', qty: 2 });

      act(() => resetField('items', { defaultValue: [] }));

      expect(getValues('items')).toEqual([]);
    });

    it('should store a reshaped resetField defaultValue on a leaf array', () => {
      const { result } = renderHook(() =>
        useForm({ defaultValues: { items: [{ name: 'a', qty: 1 }] } }),
      );
      const { register, getValues, select } = result.current;

      register('items');

      act(() =>
        select('items')
          .select(['name'])
          .resetField({ defaultValue: ['b', 'c'] }),
      );

      expect(getValues('items')).toEqual([
        { name: 'b', qty: 1 },
        { name: 'c' },
      ]);
    });

    it('should store a reshaped resetField defaultValue of array-valued fields', () => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: {
            items: [
              { tags: ['a'], qty: 1 },
              { tags: ['b'], qty: 2 },
            ],
          },
        }),
      );
      const { register, getValues, select } = result.current;
      const tags = select('items').select(['tags']);

      register('items.0.tags');
      register('items.1.tags');

      act(() => tags.resetField('0', { defaultValue: ['c', 'd'] }));

      expect(getValues('items')).toEqual([
        { tags: ['c', 'd'], qty: 1 },
        { tags: ['b'], qty: 2 },
      ]);

      act(() => tags.resetField({ defaultValue: [['e', 'f'], ['g']] }));

      expect(getValues('items')).toEqual([
        { tags: ['e', 'f'], qty: 1 },
        { tags: ['g'], qty: 2 },
      ]);
      expect(result.current.formState.defaultValues).toEqual({
        items: [
          { tags: ['e', 'f'], qty: 1 },
          { tags: ['g'], qty: 2 },
        ],
      });
    });

    it('should keep nested fields outside the item template on update', () => {
      type Values = { rows: { data: { name: string; price: number } }[] };
      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { rows: [{ data: { name: 'a', price: 5 } }] },
        });

        return {
          form,
          ...useFieldArray({
            control: form.select('rows').select([{ label: 'data.name' }])
              .control,
          }),
        };
      });

      act(() => {
        result.current.update(0, { label: 'b' });
      });

      expect(result.current.form.getValues('rows')).toEqual([
        { data: { name: 'b', price: 5 } },
      ]);
    });

    it('should map reshaped array values in useController', () => {
      type Values = { rows: { name: string; price: number }[] };
      const { result } = renderHook(() => {
        const form = useForm<Values>({
          defaultValues: { rows: [{ name: 'a', price: 5 }] },
        });

        return {
          form,
          ...useController({
            control: form.select('rows').select([{ label: 'name' }]).control,
          }),
        };
      });

      expect(result.current.field.value).toEqual([{ label: 'a' }]);

      act(() => {
        result.current.field.onChange([{ label: 'b' }]);
      });

      expect(result.current.form.getValues('rows')).toEqual([
        { name: 'b', price: 5 },
      ]);
      expect(result.current.field.value).toEqual([{ label: 'b' }]);
    });

    it('should pass reshaped array values to field array validate', async () => {
      const validate = jest.fn(() => true);
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });

        useFieldArray({
          control: form.select('items').select([{ label: 'name' }]).control,
          rules: { validate },
        });

        return form;
      });

      await act(() => result.current.trigger('items'));

      expect(validate).toHaveBeenCalledWith(
        defaultValues.items.map(({ name }) => ({ label: name })),
        { '': defaultValues.items.map(({ name }) => ({ label: name })) },
      );
    });

    it('should use the useWatch default value for a missing reshaped array', () => {
      const { result } = renderHook(() => {
        const form = useForm<{ rows?: { name: string }[] }>();

        return useWatch({
          control: form.select('rows').select([{ label: 'name' }]).control,
          defaultValue: [{ label: 'default' }],
        });
      });

      expect(result.current).toEqual([{ label: 'default' }]);
    });

    it('should reshape array items on a remapped array selection', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );
      const items = result.current
        .select({ '': 'items' })
        .select([{ label: 'name' }]);

      expect(items.getValues()).toEqual(
        defaultValues.items.map(({ name }) => ({ label: name })),
      );
      expect(items.select(0).select('label').name).toBe('items.0.name');
    });

    it('should return the same selection regardless of template key order', () => {
      const { result } = renderHook(() =>
        useForm<FormValues>({ defaultValues }),
      );

      expect(result.current.select({ a: 'title', b: 'user.firstName' })).toBe(
        result.current.select({ b: 'user.firstName', a: 'title' }),
      );
    });

    it('should register the original value for a reshaped array controller', () => {
      type Values = { rows: { name: string; price: number }[] };
      const { result } = renderHook(() => {
        const form = useForm<Values>({
          shouldUnregister: true,
          defaultValues: { rows: [{ name: 'a', price: 5 }] },
        });

        useController({
          control: form.select('rows').select([{ label: 'name' }]).control,
        });

        return form;
      });

      expect(result.current.getValues('rows')).toEqual([
        { name: 'a', price: 5 },
      ]);
    });

    it('should store a reshaped array controller defaultValue in the form shape', () => {
      type Values = { rows?: { name: string }[] };
      const { result } = renderHook(() => {
        const form = useForm<Values>();

        return {
          form,
          ...useController({
            control: form.select('rows').select([{ label: 'name' }]).control,
            defaultValue: [{ label: 'a' }],
          }),
        };
      });

      act(() => {
        result.current.field.onChange([{ label: 'b' }]);
      });

      act(() => {
        result.current.form.reset();
      });

      expect(result.current.form.getValues('rows')).toEqual([{ name: 'a' }]);
      expect(result.current.field.value).toEqual([{ label: 'a' }]);
    });

    it('should treat an empty name as no name on a leaf array control', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const names = form.select('items').select(['name']);

        return [
          useWatch({ control: names.control }),
          useWatch({ control: names.control, name: '' }),
        ];
      });

      expect(result.current[1]).toEqual(result.current[0]);
      expect(result.current[1]).toEqual(
        defaultValues.items.map(({ name }) => name),
      );
    });

    it('should map item indices inside name arrays', () => {
      const { result } = renderHook(() => {
        const form = useForm<FormValues>({ defaultValues });
        const items = form.select('items').select([{ label: 'name' }]);

        return {
          items,
          watched: useWatch({ control: items.control, name: ['0', '1'] }),
        };
      });
      const expected = defaultValues.items
        .slice(0, 2)
        .map(({ name }) => ({ label: name }));

      expect(result.current.watched).toEqual(expected);
      expect(result.current.items.watch(['0', '1'])).toEqual(expected);
      expect(result.current.items.getValues(['0', '1'])).toEqual(expected);
    });

    it('should not notify watch or subscribe callbacks for fields sharing a prefix', () => {
      type Values = { user: { name: string }; username: string };
      const { result } = renderHook(() =>
        useForm<Values>({
          defaultValues: { user: { name: 'bill' }, username: 'bill' },
        }),
      );
      const callback = jest.fn();
      const user = result.current.select('user');
      const subscription = user.watch(callback);
      const onValues = jest.fn();
      const unsubscribe = user.subscribe({
        formState: { values: true },
        callback: onValues,
      });

      act(() => {
        result.current.setValue('username', 'kotaro');
      });

      expect(callback).not.toHaveBeenCalled();
      expect(onValues).not.toHaveBeenCalled();

      act(() => {
        result.current.setValue('user', { name: 'kotaro' });
      });

      expect(callback).toHaveBeenCalledWith(
        { name: 'kotaro' },
        expect.objectContaining({ values: { name: 'kotaro' } }),
      );
      expect(onValues).toHaveBeenCalledWith(
        expect.objectContaining({ name: '', values: { name: 'kotaro' } }),
      );

      subscription.unsubscribe();
      unsubscribe();
    });

    it('should not notify a named subscription for fields sharing a prefix', () => {
      const { result } = renderHook(() =>
        useForm({
          defaultValues: { user: { first: { name: '' }, firstName: '' } },
        }),
      );
      const callback = jest.fn();

      const unsubscribe = result.current.select('user').subscribe({
        name: 'first',
        formState: { values: true },
        callback,
      });

      act(() => result.current.setValue('user.firstName', 'bill'));

      expect(callback).not.toHaveBeenCalled();

      act(() => result.current.setValue('user.first.name', 'bill'));

      expect(callback).toHaveBeenCalledTimes(1);

      act(() =>
        result.current.setValue('user', {
          first: { name: 'luo' },
          firstName: '',
        }),
      );

      expect(callback).toHaveBeenLastCalledWith(
        expect.objectContaining({
          values: { first: { name: 'luo' }, firstName: '' },
        }),
      );

      unsubscribe();
    });
  });
});
