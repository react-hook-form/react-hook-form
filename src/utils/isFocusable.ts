import type { Ref } from '../types';

import isHTMLElement from './isHTMLElement';

export default (ref: Ref): ref is Ref & { focus: () => void } =>
  !!ref.focus &&
  !ref.disabled &&
  ref.type !== 'hidden' &&
  (!isHTMLElement(ref) || ref.isConnected);
