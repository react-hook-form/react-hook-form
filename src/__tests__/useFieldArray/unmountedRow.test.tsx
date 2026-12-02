import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { Controller } from '../../controller';
import type {
  Control,
  UseFieldArrayReturn,
  UseFormRegister,
} from '../../types';
import { useFieldArray } from '../../useFieldArray';
import { useForm } from '../../useForm';

type Values = { items: { title: string }[] };
type FieldArray = UseFieldArrayReturn<Values, 'items'>;

const Row = ({
  index,
  control,
  register,
  withController,
}: {
  index: number;
  control: Control<Values>;
  register: UseFormRegister<Values>;
  withController: boolean;
}) => {
  const [open, setOpen] = React.useState(true);
  const name = `items.${index}.title` as const;

  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)}>
        toggle {index}
      </button>
      {open &&
        (withController ? (
          <Controller
            control={control}
            name={name}
            rules={{ required: true }}
            render={({ field }) => <input aria-label={name} {...field} />}
          />
        ) : (
          <input aria-label={name} {...register(name, { required: true })} />
        ))}
    </div>
  );
};

const setup = (items: Values['items'], withController = false) => {
  const onValid = jest.fn();
  const onInvalid = jest.fn();
  let fieldArray!: FieldArray;

  const App = () => {
    const { control, register, handleSubmit } = useForm<Values>({
      defaultValues: { items },
    });
    fieldArray = useFieldArray({ control, name: 'items' });

    return (
      <form onSubmit={handleSubmit(onValid, onInvalid)}>
        {fieldArray.fields.map((field, index) => (
          <Row
            key={field.id}
            index={index}
            control={control}
            register={register}
            withController={withController}
          />
        ))}
        <button>submit</button>
      </form>
    );
  };

  render(<App />);

  return { onValid, onInvalid, getFieldArray: () => fieldArray };
};

const saved = { title: 'saved' };
const empty = { title: '' };

describe('useFieldArray with an unmounted row', () => {
  describe.each([
    ['register', false],
    ['Controller', true],
  ])('with %s', (_, withController) => {
    it.each<[string, Values['items'], (fieldArray: FieldArray) => void]>([
      ['prepend', [saved], (fieldArray) => fieldArray.prepend(empty)],
      ['insert', [saved], (fieldArray) => fieldArray.insert(0, empty)],
      ['swap', [saved, empty], (fieldArray) => fieldArray.swap(0, 1)],
      ['move', [saved, empty], (fieldArray) => fieldArray.move(1, 0)],
    ])(
      'should validate the row that %s puts before it',
      async (_, items, action) => {
        const { onValid, onInvalid, getFieldArray } = setup(
          items,
          withController,
        );

        fireEvent.click(screen.getByText('toggle 0'));

        act(() => action(getFieldArray()));

        expect(screen.getByLabelText('items.0.title')).toHaveValue('');

        await act(async () => {
          fireEvent.click(screen.getByText('submit'));
        });

        expect(onValid).not.toHaveBeenCalled();
        expect(onInvalid.mock.calls[0][0].items[0].title.type).toBe('required');
      },
    );
  });

  it('should keep the value of the unmounted row when it mounts again', async () => {
    const { onValid, getFieldArray } = setup([saved]);

    fireEvent.click(screen.getByText('toggle 0'));

    act(() => getFieldArray().prepend(empty));

    fireEvent.click(screen.getByText('toggle 1'));

    expect(screen.getByLabelText('items.1.title')).toHaveValue('saved');

    fireEvent.change(screen.getByLabelText('items.0.title'), {
      target: { value: 'new' },
    });

    await act(async () => {
      fireEvent.click(screen.getByText('submit'));
    });

    expect(onValid.mock.calls[0][0]).toEqual({
      items: [{ title: 'new' }, saved],
    });
  });
});
