import isObject from '../utils/isObject';

export default (error: unknown) =>
  isObject<{ root?: unknown }>(error) &&
  !!error.root &&
  Object.keys(error).some((key) => !Number.isNaN(+key));
