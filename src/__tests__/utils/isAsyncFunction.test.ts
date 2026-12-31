import isAsyncFunction from '../../utils/isAsyncFunction';

describe('isAsyncFunction', () => {
  it('should return true when value is an async function', () => {
    expect(isAsyncFunction(async () => true)).toBeTruthy();
    expect(isAsyncFunction(async function () {})).toBeTruthy();
  });

  it('should return false when value is not an async function', () => {
    expect(isAsyncFunction(() => true)).toBeFalsy();
    expect(isAsyncFunction(() => Promise.resolve(true))).toBeFalsy();
    expect(isAsyncFunction(Promise.resolve(true))).toBeFalsy();
    expect(isAsyncFunction({})).toBeFalsy();
    expect(isAsyncFunction(null)).toBeFalsy();
    expect(isAsyncFunction(undefined)).toBeFalsy();
  });
});
