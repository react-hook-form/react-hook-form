import type { Field, NativeFieldValue } from '../types';
import isHTMLElement from '../utils/isHTMLElement';
import isString from '../utils/isString';
import isUndefined from '../utils/isUndefined';

const getDate = (value: string, ref: Field['_f']['ref']) => {
  if ((ref.type === 'time' || ref.type === 'week') && isHTMLElement(ref)) {
    const input = (
      ref.value === value ? ref : ref.cloneNode()
    ) as HTMLInputElement;
    if (input !== ref) {
      input.value = value;
    }
    return input.valueAsDate || new Date(value);
  }
  return new Date(value);
};

export default <T extends NativeFieldValue>(
  value: T,
  { ref, valueAsNumber, valueAsDate, setValueAs }: Field['_f'],
) =>
  isUndefined(value)
    ? value
    : valueAsNumber
      ? value === ''
        ? NaN
        : value
          ? +value
          : value
      : valueAsDate && isString(value)
        ? getDate(value, ref)
        : setValueAs
          ? setValueAs(value)
          : value;
