import type { Ref } from '../types';

import isHTMLElement from './isHTMLElement';

// options removed from the page stay in `refs` until another option registers
export default (ref: Ref) =>
  !ref.disabled && (!isHTMLElement(ref) || ref.isConnected);
