import type { Field } from '../types';
import isMultipleSelect from '../utils/isMultipleSelect';
import isNullOrUndefined from '../utils/isNullOrUndefined';

export default ({ ref, refs }: Field['_f'], value: unknown) =>
  !refs &&
  !isMultipleSelect(ref) &&
  ref.value === (isNullOrUndefined(value) ? '' : String(value));
