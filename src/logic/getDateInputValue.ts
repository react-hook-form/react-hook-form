import isDateObject from '../utils/isDateObject';

const toText = (date: Date, length: number) =>
  (date.toJSON() || '').slice(0, length);

export default (
  value: unknown,
  { type, step = '' }: { type?: string; step?: string },
) => {
  if (isDateObject(value)) {
    if (type === 'date' || type === 'month') {
      return toText(value, type === 'date' ? 10 : 7);
    }

    if (type === 'datetime-local') {
      // Unlike the other two, this input's text is read as local time. It takes
      // whole minutes unless its step is smaller, and the browser blocks the
      // submit when the text is more precise than the step.
      return toText(
        new Date(+value - value.getTimezoneOffset() * 60000),
        +step % 60 === 0 ? 16 : +step % 1 === 0 ? 19 : 23,
      );
    }
  }

  return value;
};
