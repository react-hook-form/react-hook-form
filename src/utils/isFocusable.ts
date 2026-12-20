import type { Ref } from '../types';

export default (ref: Ref): ref is Ref & { focus: () => void } =>
  !!ref.focus && !ref.disabled && ref.type !== 'hidden';
