import isObject from './isObject';
import objectHasFunction from './objectHasFunction';

export default <T>(value: T): boolean =>
  Array.isArray(value) || (isObject(value) && !objectHasFunction(value));
