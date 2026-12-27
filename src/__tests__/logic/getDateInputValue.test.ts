import getDateInputValue from '../../logic/getDateInputValue';

describe('getDateInputValue', () => {
  it.each([
    ['date', '2024-03-05'],
    ['month', '2024-03'],
    ['datetime-local', '2024-03-05T00:30'],
    ['datetime-local', '2024-03-05T23:30'],
    ['datetime-local', '2024-07-05T10:30'],
  ])(
    'should return the text a %s input made the Date from: %s',
    (type, text) => {
      expect(getDateInputValue(new Date(text), { type })).toBe(text);
    },
  );

  it.each([
    [undefined, '2024-03-05T10:30'],
    ['', '2024-03-05T10:30'],
    ['60', '2024-03-05T10:30'],
    ['900', '2024-03-05T10:30'],
    ['1', '2024-03-05T10:30:15'],
    ['0.001', '2024-03-05T10:30:15.250'],
    ['any', '2024-03-05T10:30:15.250'],
  ])('should be as precise as a datetime-local step of %p', (step, text) => {
    expect(
      getDateInputValue(new Date('2024-03-05T10:30:15.250'), {
        type: 'datetime-local',
        step,
      }),
    ).toBe(text);
  });

  it.each(['date', 'month', 'datetime-local'])(
    'should return an empty string for an invalid Date in a %s input',
    (type) => {
      expect(getDateInputValue(new Date(''), { type })).toBe('');
    },
  );

  it('should return other values as they are', () => {
    const date = new Date('2024-03-05');

    expect(getDateInputValue(date, { type: 'text' })).toBe(date);
    expect(getDateInputValue(date, {})).toBe(date);
    expect(getDateInputValue('2024-03', { type: 'month' })).toBe('2024-03');
    expect(getDateInputValue('', { type: 'datetime-local' })).toBe('');
    expect(getDateInputValue(undefined, { type: 'date' })).toBeUndefined();
  });
});
