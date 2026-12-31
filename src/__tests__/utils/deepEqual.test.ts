import deepEqual, { deepEqualIgnoreUndefined } from '../../utils/deepEqual';

describe('deepEqual', () => {
  it('return false when two sets not match', () => {
    expect(
      deepEqual([{ test: '123' }, { test: '455' }, { test: '455' }], []),
    ).toBeFalsy();

    expect(
      deepEqual(
        [{ test: '123' }, { test: '455' }, { test: '455' }],
        [{ test: '123' }, { test: '455' }, { test: '455', test1: 'what' }],
      ),
    ).toBeFalsy();

    expect(deepEqual([{}], [])).toBeFalsy();

    expect(deepEqual([], [{}])).toBeFalsy();
    expect(deepEqual(new Date(), new Date('1999'))).toBeFalsy();

    expect(
      deepEqual(
        {
          unknown: undefined,
          userName: '',
          fruit: '',
        },
        {
          userName: '',
          fruit: '',
          break: {},
        },
      ),
    ).toBeFalsy();
  });

  it('return false when either type is primitive', () => {
    expect(deepEqual(null, [])).toBeFalsy();
    expect(deepEqual([], null)).toBeFalsy();
    expect(deepEqual({}, undefined)).toBeFalsy();
    expect(deepEqual(undefined, {})).toBeFalsy();
  });

  it('return true when two sets matches', () => {
    expect(
      deepEqual([{ name: 'useFieldArray' }], [{ name: 'useFieldArray' }]),
    ).toBeTruthy();

    expect(
      deepEqual(
        [{ test: '123' }, { test: '455' }, { test: '455' }],
        [{ test: '123' }, { test: '455' }, { test: '455' }],
      ),
    ).toBeTruthy();

    expect(deepEqual({}, {})).toBeTruthy();

    expect(deepEqual([], [])).toBeTruthy();

    expect(
      deepEqual(
        [{ test: '123' }, { test: '455' }],
        [{ test: '123' }, { test: '455' }],
      ),
    ).toBeTruthy();

    expect(
      deepEqual(
        [
          {
            test: '123',
            nestedArray: [{ test: '123' }, { test: '455' }, { test: '455' }],
          },
          {
            test: '455',
            nestedArray: [{ test: '123' }, { test: '455' }, { test: '455' }],
          },
        ],
        [
          {
            test: '123',
            nestedArray: [{ test: '123' }, { test: '455' }, { test: '455' }],
          },
          {
            test: '455',
            nestedArray: [{ test: '123' }, { test: '455' }, { test: '455' }],
          },
        ],
      ),
    ).toBeTruthy();
  });

  it('return false when comparing sparse arrays with different lengths', () => {
    expect(deepEqual(new Array(2), new Array(3))).toBeFalsy();
  });

  it('return true when ignoring undefined for class instances whose fields are all undefined', () => {
    class Item {
      name = undefined;
    }

    expect(deepEqualIgnoreUndefined(new Item(), new Item())).toBeTruthy();
  });

  it('return true when ignoring undefined for a sparse array and a plain object with the same undefined entry', () => {
    const sparseArray: unknown[] = [];
    sparseArray[123] = 'Alice';
    sparseArray[456] = undefined;

    const plainObject = { '123': 'Alice', '456': undefined };

    expect(deepEqualIgnoreUndefined(sparseArray, plainObject)).toBeTruthy();
    expect(deepEqualIgnoreUndefined(plainObject, sparseArray)).toBeTruthy();
  });

  it('return true when comparing sparse array against plain object in loose mode (issue #13346)', () => {
    const sparseArray: any[] = [];
    sparseArray[123] = { name: 'Alice' };
    sparseArray[456] = { name: 'Bob' };

    const plainObject: any = {
      '123': { name: 'Alice' },
      '456': { name: 'Bob' },
    };

    expect(deepEqual(sparseArray, plainObject, { loose: true })).toBeTruthy();
    expect(deepEqual(plainObject, sparseArray, { loose: true })).toBeTruthy();

    expect(
      deepEqual(
        { items: sparseArray },
        { items: plainObject },
        { loose: true },
      ),
    ).toBeTruthy();
    expect(
      deepEqual(
        { items: plainObject },
        { items: sparseArray },
        { loose: true },
      ),
    ).toBeTruthy();
  });

  it('return false when comparing an array with a numeric key object by default', () => {
    expect(deepEqual(['a'], { 0: 'a' })).toBeFalsy();
    expect(deepEqual({ 0: 'a' }, ['a'])).toBeFalsy();
    expect(deepEqual({ items: ['a'] }, { items: { 0: 'a' } })).toBeFalsy();
    expect(deepEqual({ items: { 0: 'a' } }, { items: ['a'] })).toBeFalsy();
  });

  it('return false when comparing an empty array with an empty object in loose mode', () => {
    expect(deepEqual([], {}, { loose: true })).toBeFalsy();
  });

  it('compare date time object valueOf', () => {
    expect(
      deepEqual({ test: new Date('1990') }, { test: new Date('1990') }),
    ).toBeTruthy();
  });

  it('return true when comparing invalid Date objects', () => {
    expect(deepEqual(new Date('invalid'), new Date('abc'))).toBeTruthy();
  });

  it('be capable of comparing objects with circular references', () => {
    const a: any = { test: '123' };
    const b: any = { test: '123' };
    a.self = a;
    b.self = b;

    expect(deepEqual(a, b)).toBeTruthy();

    a.other = { test: '123' };
    b.other = { test: '456' };

    expect(deepEqual(a, b)).toBeFalsy();

    b.other.test = '123';

    a.other.parent = b;
    b.other.parent = a;

    expect(deepEqual(a, b)).toBeTruthy();

    b.other.parent = a.other;

    expect(deepEqual(a, b)).toBeFalsy();
  });

  it('not treat different values as equal when one side reuses an object reference', () => {
    const shared = { value: 1 };

    expect(
      deepEqual(
        { first: shared, second: shared },
        { first: { value: 1 }, second: { value: 2 } },
      ),
    ).toBeFalsy();

    expect(
      deepEqual(
        { first: { value: 1 }, second: { value: 2 } },
        { first: shared, second: shared },
      ),
    ).toBeFalsy();

    expect(
      deepEqual([shared, shared], [{ value: 1 }, { value: 9 }]),
    ).toBeFalsy();

    expect(
      deepEqual(
        { first: shared, second: shared },
        { first: { value: 1 }, second: { value: 1 } },
      ),
    ).toBeTruthy();
  });

  it('return true when comparing NaN values', () => {
    expect(deepEqual(NaN, NaN)).toBeTruthy();

    // Object NaN
    expect(deepEqual({ value: NaN }, { value: NaN })).toBeTruthy();

    // Array NaN
    expect(deepEqual([NaN], [NaN])).toBeTruthy();

    // Nested Structures NaN
    expect(
      deepEqual(
        { user: { age: NaN, name: 'test' } },
        { user: { age: NaN, name: 'test' } },
      ),
    ).toBeTruthy();

    // Mixed with other values
    expect(
      deepEqual({ a: NaN, b: 1, c: 'test' }, { a: NaN, b: 1, c: 'test' }),
    ).toBeTruthy();
  });

  it('return false when comparing NaN with other values', () => {
    expect(deepEqual({ value: NaN }, { value: 0 })).toBeFalsy();
    expect(deepEqual({ value: NaN }, { value: undefined })).toBeFalsy();
    expect(deepEqual({ value: NaN }, { value: null })).toBeFalsy();
    expect(deepEqual({ value: NaN }, { value: 'NaN' })).toBeFalsy();
    expect(deepEqual([NaN], [0])).toBeFalsy();
  });

  it('compare empty non-plain objects by reference', () => {
    class EmptyObject {}

    const file = new File(['a'], 'a.svg', { type: 'image/svg+xml' });

    expect(deepEqual(file, file)).toBeTruthy();
    expect(
      deepEqual(file, new File(['b'], 'b.jpg', { type: 'image/jpeg' })),
    ).toBeFalsy();
    expect(deepEqual(new Blob(['a']), new Blob(['a']))).toBeFalsy();
    expect(deepEqual(new FormData(), new FormData())).toBeFalsy();
    expect(
      deepEqual(new Map([['test', '1']]), new Map([['test', '1']])),
    ).toBeFalsy();
    expect(deepEqual(new Set(['test']), new Set(['test']))).toBeFalsy();
    expect(deepEqual(new EmptyObject(), new EmptyObject())).toBeFalsy();
  });

  it('compare empty null prototype objects by content', () => {
    expect(deepEqual(Object.create(null), Object.create(null))).toBeTruthy();
    expect(
      deepEqual(
        { filters: Object.create(null) },
        { filters: Object.create(null) },
      ),
    ).toBeTruthy();
  });

  it('return false when comparing an empty array with an empty plain object', () => {
    expect(deepEqual([], {})).toBeFalsy();
    expect(deepEqual({}, [])).toBeFalsy();
    expect(deepEqual({ items: [] }, { items: {} })).toBeFalsy();
    expect(deepEqual({ items: {} }, { items: [] })).toBeFalsy();
  });

  it('compare values stored under a `ref` key', () => {
    expect(deepEqual({ ref: 'A-100' }, { ref: 'B-200' })).toBeFalsy();
    expect(
      deepEqual({ order: { ref: 'A-100' } }, { order: { ref: 'B-200' } }),
    ).toBeFalsy();
    expect(deepEqual([{ ref: 'A-100' }], [{ ref: 'A-100' }])).toBeTruthy();
  });

  it('return false when a key only matches via the prototype chain', () => {
    expect(
      deepEqual({ toString: Object.prototype.toString }, { x: 1 }),
    ).toBeFalsy();
    expect(
      deepEqual({ x: 1 }, { toString: Object.prototype.toString }),
    ).toBeFalsy();
  });

  it('ignore the `ref` key when comparing field errors', () => {
    const input1 = document.createElement('input');
    const input2 = document.createElement('input');

    expect(
      deepEqual(
        { type: 'required', message: 'required', ref: input1 },
        { type: 'required', message: 'required', ref: input2 },
        { noRef: true },
      ),
    ).toBeTruthy();
    expect(
      deepEqual(
        { type: 'required', message: 'required', ref: input1 },
        { type: 'pattern', message: 'required', ref: input1 },
        { noRef: true },
      ),
    ).toBeFalsy();
  });
});
