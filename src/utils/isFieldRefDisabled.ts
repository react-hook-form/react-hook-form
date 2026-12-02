import type { Ref } from '../types';

import isHTMLElement from './isHTMLElement';

export default (ref: Ref) =>
  ref.disabled || (isHTMLElement(ref) && ref.matches(':disabled'));
