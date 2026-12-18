import isDateObject from './isDateObject';
import isObject from './isObject';
import isPlainObject from './isPlainObject';
import isPrimitive from './isPrimitive';
import isUndefined from './isUndefined';

const isEmptyObjectWithCustomPrototype = (object: object, keys: string[]) =>
  keys.length === 0 &&
  !Array.isArray(object) &&
  Object.getPrototypeOf(object) !== null &&
  !isPlainObject(object);

const countDefinedKeys = (object: object, keys: string[]) => {
  let count = 0;

  for (const key of keys) {
    if (!isUndefined((object as Record<string, unknown>)[key])) {
      count++;
    }
  }

  return count;
};

export default function deepEqual(
  object1: unknown,
  object2: unknown,
  isErrorObject = false,
  visited = new WeakMap<object, WeakSet<object>>(),
  ignoreUndefined = false,
): boolean {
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

  if (ignoreUndefined && Array.isArray(object1) !== Array.isArray(object2)) {
    return false;
  }

  const keys1 = Object.keys(object1);
  const keys2 = Object.keys(object2);
  const isLoose = ignoreUndefined && !Array.isArray(object1);
  const isSameLength = keys1.length === keys2.length;

  if (!isLoose && !isSameLength) {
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

  let skippedKeys = 0;

  for (const key of keys1) {
    const val1 = (object1 as Record<string, unknown>)[key];

    if (isLoose && isUndefined(val1)) {
      skippedKeys++;
      continue;
    }

    if (!Object.prototype.hasOwnProperty.call(object2, key)) {
      return false;
    }

    if (!isErrorObject || key !== 'ref') {
      const val2 = (object2 as Record<string, unknown>)[key];

      if (
        (isDateObject(val1) && isDateObject(val2)) ||
        ((isObject(val1) || Array.isArray(val1)) &&
          (isObject(val2) || Array.isArray(val2)))
          ? !deepEqual(val1, val2, isErrorObject, visited, ignoreUndefined)
          : !Object.is(val1, val2)
      ) {
        return false;
      }
    }
  }

  return (
    !isLoose ||
    (isSameLength && !skippedKeys) ||
    countDefinedKeys(object2, keys2) === keys1.length - skippedKeys
  );
}

export const deepEqualIgnoreUndefined = (object1: unknown, object2: unknown) =>
  deepEqual(object1, object2, false, undefined, true);
