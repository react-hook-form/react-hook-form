import isDateObject from './isDateObject';
import isFunction from './isFunction';
import isObject from './isObject';
import isPlainObject from './isPlainObject';
import isPrimitive from './isPrimitive';
import isString from './isString';
import isUndefined from './isUndefined';

const isEmptyObjectWithCustomPrototype = (object: object, keys: string[]) =>
  keys.length === 0 &&
  !Array.isArray(object) &&
  Object.getPrototypeOf(object) !== null &&
  !isPlainObject(object);

const hasOwn = (value: object, key: string) =>
  Object.prototype.hasOwnProperty.call(value, key);

// A field or validation rule can also be named "ref".
const isFieldRef = (value: unknown) => {
  if (isUndefined(value)) {
    return true;
  }

  if (!isObject<Record<string, unknown>>(value)) {
    return false;
  }

  if (typeof window !== 'undefined') {
    try {
      if (value.nodeType === 1) {
        const owner = value.ownerDocument as Document | undefined;
        const elementCtor =
          owner?.defaultView?.HTMLElement || window.HTMLElement;
        if (isFunction(elementCtor) && value instanceof elementCtor) {
          return true;
        }
      }
    } catch {
      // A detached custom ref can still expose a name or focus method.
    }
  }

  try {
    if (
      value instanceof Error ||
      Object.prototype.toString.call(value) === '[object Error]' ||
      (((hasOwn(value, 'message') && isString(value.message)) ||
        (hasOwn(value, 'types') && isObject(value.types)) ||
        (hasOwn(value, 'ref') && !isFunction(value.ref))) &&
        (isString(value.type) || typeof value.type === 'number'))
    ) {
      return false;
    }

    return isString(value.name) || isFunction(value.focus);
  } catch {
    // A custom getter may throw. Fall back to comparing the field values.
    return false;
  }
};

export default function deepEqual(
  object1: unknown,
  object2: unknown,
  isErrorObject = false,
  visited = new WeakMap<object, WeakSet<object>>(),
) {
  if (object1 === object2) {
    return true;
  }

  if (isPrimitive(object1) || isPrimitive(object2)) {
    return Object.is(object1, object2);
  }

  if (isDateObject(object1) && isDateObject(object2)) {
    return Object.is(object1.getTime(), object2.getTime());
  }

  if (
    Array.isArray(object1) &&
    Array.isArray(object2) &&
    object1.length !== object2.length
  ) {
    return false;
  }

  const keys1 = Object.keys(object1);
  const keys2 = Object.keys(object2);

  if (keys1.length !== keys2.length) {
    return false;
  }

  if (
    isEmptyObjectWithCustomPrototype(object1, keys1) ||
    isEmptyObjectWithCustomPrototype(object2, keys2)
  ) {
    return Object.is(object1, object2);
  }

  if (!keys1.length && Array.isArray(object1) !== Array.isArray(object2)) {
    return false;
  }

  const visitedPairs = visited.get(object1);

  if (visitedPairs && visitedPairs.has(object2)) {
    return true;
  }

  if (visitedPairs) {
    visitedPairs.add(object2);
  } else {
    const ws = new WeakSet();
    ws.add(object2);
    visited.set(object1, ws);
  }

  for (const key of keys1) {
    const val1 = (object1 as Record<string, unknown>)[key];

    if (!Object.prototype.hasOwnProperty.call(object2, key)) {
      return false;
    }

    const val2 = (object2 as Record<string, unknown>)[key];

    if (
      !isErrorObject ||
      key !== 'ref' ||
      !isFieldRef(val1) ||
      !isFieldRef(val2)
    ) {
      if (
        (isDateObject(val1) && isDateObject(val2)) ||
        ((isObject(val1) || Array.isArray(val1)) &&
          (isObject(val2) || Array.isArray(val2)))
          ? !deepEqual(val1, val2, isErrorObject, visited)
          : !Object.is(val1, val2)
      ) {
        return false;
      }
    }
  }

  return true;
}
