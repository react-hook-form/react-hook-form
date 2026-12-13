import isTraversable from '../../utils/isTraversable';

describe('isTraversable', () => {
  it('should return true for plain objects and arrays', () => {
    expect(isTraversable({})).toBeTruthy();
    expect(isTraversable({ a: 1 })).toBeTruthy();
    expect(isTraversable([])).toBeTruthy();
    expect(isTraversable([1, 2])).toBeTruthy();
  });

  it('should return false for values compared as a whole', () => {
    expect(isTraversable(new File([''], 'a.txt'))).toBeFalsy();
    expect(isTraversable(new Blob(['']))).toBeFalsy();
    expect(isTraversable(new Date())).toBeFalsy();
    expect(isTraversable(null)).toBeFalsy();
    expect(isTraversable(undefined)).toBeFalsy();
    expect(isTraversable('a')).toBeFalsy();
    expect(isTraversable(1)).toBeFalsy();
  });
});
