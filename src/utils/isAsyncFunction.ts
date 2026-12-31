import isFunction from './isFunction';

const ASYNC_FUNCTION = 'AsyncFunction';

export default (value: unknown) =>
  isFunction(value) && value.constructor.name === ASYNC_FUNCTION;
