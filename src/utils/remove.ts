import convertToArrayPayload from './convertToArrayPayload';
import isUndefined from './isUndefined';

export default <T>(data: T[], index?: number | number[] | Set<number>): T[] => {
  if (isUndefined(index)) {
    return [];
  }

  const indexes =
    index instanceof Set ? index : new Set(convertToArrayPayload(index));
  const result: T[] = [];

  // Preserve empty positions in sparse arrays of errors and touched fields.
  for (let i = 0; i < data.length; i++) {
    if (!indexes.has(i)) {
      result.push(data[i]);
    }
  }

  return result.some(Boolean) ? result : [];
};
