import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';

import type { Resolver, UseFormReturn } from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';

type Values = { rows: { value: string }[]; other: { value: string }[] };

const pendingValidation = () => {
  let resolve!: (message: string) => void;
  const validate = () =>
    new Promise<string>((done) => {
      resolve = done;
    });
  return { validate, settle: () => resolve('invalid row') };
};

describe('stale field array validation', () => {
  it('ignores a validation from before a remount and edit', async () => {
    const { validate, settle } = pendingValidation();
    const { result } = renderHook(() =>
      useForm<Values>({ mode: 'onChange', defaultValues: { rows: [] } }),
    );
    const useRows = () =>
      useFieldArray({
        control: result.current.control,
        name: 'rows',
        rules: { validate },
      });
    const first = renderHook(useRows);
    act(() => first.result.current.append({ value: 'bad' }));
    first.unmount();
    renderHook(useRows);
    act(() => result.current.setValue('rows.0.value', 'good'));
    await act(async () => settle());

    expect(result.current.getFieldState('rows').error).toBeUndefined();
  });

  it.each(['setValue', 'replace'])(
    'ignores a pending parent result after %s in a nested array',
    async (action) => {
      const { validate, settle } = pendingValidation();
      const { result } = renderHook(() => {
        const methods = useForm<{ sections: { items: Values['rows'] }[] }>({
          mode: 'onChange',
          defaultValues: { sections: [{ items: [{ value: 'bad' }] }] },
        });
        const { replace } = useFieldArray({
          control: methods.control,
          name: 'sections.0.items',
        });
        const { append } = useFieldArray({
          control: methods.control,
          name: 'sections',
          rules: { validate },
        });
        return { methods, append, replace };
      });
      act(() => result.current.append({ items: [] }));
      if (action === 'replace') {
        act(() => result.current.replace([{ value: 'good' }]));
      } else {
        act(() =>
          result.current.methods.setValue('sections.0.items.0.value', 'good'),
        );
      }
      await act(async () => settle());

      expect(
        result.current.methods.getFieldState('sections').error?.root?.message,
      ).toBeUndefined();
    },
  );

  it.each([
    ['resolver', 'setValue', 'rows'],
    ['resolver', 'onChange', 'rows'],
    ['validate', 'setValue', 'rows'],
    ['validate', 'onChange', 'rows'],
    ['resolver', 'setValue', 'other'],
    ['resolver', 'onChange', 'other'],
    ['validate', 'setValue', 'other'],
    ['validate', 'onChange', 'other'],
  ] as const)(
    'checks a pending %s result for rows after %s in %s',
    async (kind, action, name) => {
      const pending: (() => void)[] = [];
      let methods!: UseFormReturn<Values>;
      const isInvalid = (rows: Values['rows']) =>
        rows.some((row) => row.value === 'bad');
      const resolver: Resolver<Values> = (values) => {
        const invalid = isInvalid(values.rows);
        return new Promise((resolve) =>
          pending.push(() =>
            resolve(
              invalid
                ? {
                    values: {},
                    errors: {
                      rows: {
                        root: { type: 'validate', message: 'invalid row' },
                      },
                    },
                  }
                : { values, errors: {} },
            ),
          ),
        );
      };

      const App = () => {
        methods = useForm<Values>({
          mode: 'onChange',
          defaultValues: {
            rows: [{ value: 'bad' }],
            other: [{ value: '' }],
          },
          resolver: kind === 'resolver' ? resolver : undefined,
        });
        const { fields, append } = useFieldArray({
          control: methods.control,
          name: 'rows',
          rules:
            kind === 'validate'
              ? {
                  validate: (rows) => {
                    const invalid = isInvalid(rows);
                    return new Promise<true | string>((resolve) =>
                      pending.push(() =>
                        resolve(invalid ? 'invalid row' : true),
                      ),
                    );
                  },
                }
              : undefined,
        });

        useFieldArray({ control: methods.control, name: 'other' });

        return (
          <>
            {fields.map((field, index) => (
              <input
                key={field.id}
                aria-label={`rows${index}`}
                {...methods.register(`rows.${index}.value`)}
              />
            ))}
            <input aria-label="other0" {...methods.register('other.0.value')} />
            <button onClick={() => append({ value: 'ok' })}>append</button>
            <p>{methods.formState.errors.rows?.root?.message}</p>
          </>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByText('append'));

      if (action === 'setValue') {
        act(() => methods.setValue(`${name}.0.value`, 'good'));
      } else {
        fireEvent.change(screen.getByLabelText(`${name}0`), {
          target: { value: 'good' },
        });
      }

      await act(async () => pending[0]());

      if (name === 'rows') {
        expect(screen.queryByText('invalid row')).not.toBeInTheDocument();
      } else {
        expect(screen.getByText('invalid row')).toBeVisible();
      }
    },
  );
});
