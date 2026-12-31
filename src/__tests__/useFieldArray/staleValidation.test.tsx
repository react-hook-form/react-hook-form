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
  let settle!: () => void;
  const validate = jest
    .fn()
    .mockResolvedValue(true)
    .mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          settle = () => resolve('invalid row');
        }),
    );
  return { validate, settle: () => settle() };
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

    expect(validate).toHaveBeenCalledTimes(1);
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

      expect(validate).toHaveBeenCalledTimes(2);
      expect(
        result.current.methods.getFieldState('sections').error?.root?.message,
      ).toBeUndefined();
    },
  );

  it.each([
    ['resolver', 'setValue', 'rows', 'independent'],
    ['resolver', 'onChange', 'rows', 'independent'],
    ['validate', 'setValue', 'rows', 'independent'],
    ['validate', 'onChange', 'rows', 'independent'],
    ['resolver', 'setValue', 'other', 'independent'],
    ['resolver', 'onChange', 'other', 'independent'],
    ['validate', 'setValue', 'other', 'independent'],
    ['validate', 'onChange', 'other', 'independent'],
    ['resolver', 'onChange', 'other', 'clears'],
    ['validate', 'setValue', 'other', 'clears'],
    ['resolver', 'setValue', 'other', 'appears'],
    ['validate', 'onChange', 'other', 'appears'],
    ['resolver', 'replace', 'other', 'clears'],
    ['validate', 'replace', 'other', 'appears'],
    ['resolver', 'setValues', 'other', 'clears'],
    ['validate', 'setValues', 'other', 'appears'],
  ] as const)(
    'checks a pending %s result for rows after %s in %s (%s)',
    async (kind, action, name, dependency) => {
      let release: () => void;
      let methods!: UseFormReturn<Values>;
      let replaceOther!: (values: Values['other']) => void;
      const isInvalid = ({ rows, other }: Values) =>
        rows.some((row) => row.value === 'bad') &&
        (dependency === 'independent' ||
          (dependency === 'appears'
            ? other[0].value === 'good'
            : other[0].value !== 'good'));
      const holdFirst = <T,>(result: T) =>
        release
          ? Promise.resolve(result)
          : new Promise<T>((resolve) => {
              release = () => resolve(result);
            });
      const resolver: Resolver<Values> = (values) =>
        isInvalid(values)
          ? holdFirst({
              values: {},
              errors: {
                rows: { root: { type: 'validate', message: 'invalid row' } },
              },
            })
          : holdFirst({ values, errors: {} });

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
                  validate: (_, values) =>
                    holdFirst(isInvalid(values) ? 'invalid row' : true),
                }
              : undefined,
        });

        replaceOther = useFieldArray({
          control: methods.control,
          name: 'other',
        }).replace;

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

      if (action === 'replace') {
        act(() => replaceOther([{ value: 'good' }]));
      } else if (action === 'setValues') {
        act(() => methods.setValues({ other: [{ value: 'good' }] }));
      } else if (action === 'setValue') {
        act(() => methods.setValue(`${name}.0.value`, 'good'));
      } else {
        fireEvent.change(screen.getByLabelText(`${name}0`), {
          target: { value: 'good' },
        });
      }

      await act(async () => release());

      if (name === 'rows' || dependency === 'clears') {
        expect(screen.queryByText('invalid row')).not.toBeInTheDocument();
      } else {
        expect(screen.getByText('invalid row')).toBeVisible();
      }
    },
  );

  it('uses the latest rule when rechecking a watched dependency', async () => {
    const { validate, settle } = pendingValidation();
    const { result } = renderHook(() => {
      const methods = useForm<Values>({
        mode: 'onChange',
        defaultValues: { rows: [], other: [{ value: 'bad' }] },
      });
      const other = methods.watch('other.0.value');
      const { append } = useFieldArray({
        control: methods.control,
        name: 'rows',
        rules: { validate: () => (other === 'bad' ? validate() : true) },
      });
      return { methods, append };
    });
    act(() => result.current.append({ value: 'ok' }));
    act(() => result.current.methods.setValue('other.0.value', 'good'));
    await act(async () => settle());

    expect(validate).toHaveBeenCalledTimes(1);
    expect(result.current.methods.getFieldState('rows').error).toBeUndefined();
  });

  it('discards a stale retry without starting another one', async () => {
    const pending: (() => void)[] = [];
    const { result } = renderHook(() => {
      const methods = useForm<Values>({
        mode: 'onChange',
        defaultValues: { rows: [], other: [{ value: 'a' }] },
        resolver: () =>
          new Promise((resolve) => {
            pending.push(() =>
              resolve({
                values: {},
                errors: {
                  rows: { root: { type: 'validate', message: 'invalid row' } },
                },
              }),
            );
          }),
      });
      const { append } = useFieldArray({
        control: methods.control,
        name: 'rows',
      });
      return { methods, append, validating: methods.formState.isValidating };
    });
    act(() => result.current.append({ value: 'ok' }));
    act(() => result.current.methods.setValue('other.0.value', 'b'));
    await act(async () => pending[0]());
    expect(result.current.validating).toBe(true);
    act(() => result.current.methods.setValue('other.0.value', 'c'));
    await act(async () => pending[1]());

    expect(pending).toHaveLength(2);
    expect(result.current.validating).toBe(false);
    expect(result.current.methods.getFieldState('rows').error).toBeUndefined();
  });
});
