import type { Field } from '../types';
import isNullOrUndefined from '../utils/isNullOrUndefined';

export default ({ ref, refs }: Field['_f'], value: unknown) =>
  !refs &&
  !Array.isArray(value) &&
  ref.value === (isNullOrUndefined(value) ? '' : String(value));
