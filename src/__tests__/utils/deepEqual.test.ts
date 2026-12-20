import { createFormControl } from '../../logic/createFormControl';
import type { FieldError } from '../../types';
import deepEqual from '../../utils/deepEqual';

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

  it('return true when comparing sparse array against plain object with numeric string keys (issue #13346)', () => {
    const sparseArray: any[] = [];
    sparseArray[123] = { name: 'Alice' };
    sparseArray[456] = { name: 'Bob' };

    const plainObject: any = {
      '123': { name: 'Alice' },
      '456': { name: 'Bob' },
    };

    expect(deepEqual(sparseArray, plainObject)).toBeTruthy();
    expect(deepEqual(plainObject, sparseArray)).toBeTruthy();

    expect(
      deepEqual({ items: sparseArray }, { items: plainObject }),
    ).toBeTruthy();
    expect(
      deepEqual({ items: plainObject }, { items: sparseArray }),
    ).toBeTruthy();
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
        true,
      ),
    ).toBeTruthy();
    expect(
      deepEqual(
        { type: 'required', message: 'required', ref: input1 },
        { type: 'pattern', message: 'required', ref: input1 },
        true,
      ),
    ).toBeFalsy();
    expect(
      deepEqual({ type: 1 }, { type: 1, ref: undefined }, true),
    ).toBeFalsy();
  });

  it.each([
    ['a', 'b'],
    [['a'], ['b']],
    [
      Object.assign(['a'], { name: 'rule' }),
      Object.assign(['b'], { name: 'rule' }),
    ],
    [false, true],
    [undefined, 'required'],
  ])('compare a ref rule changing from %p to %p', (a, b) => {
    const error = (ref: unknown) => ({
      type: 'validate',
      types: { type: 'a', message: 'b', name: 'c', focus: 'd', ref },
    });

    expect(deepEqual(error(a), error(b), true)).toBeFalsy();
  });

  it('compare a ref rule when the rules also include name', () => {
    const error = (ref: string) => ({
      type: 'validate',
      types: { name: 'rule', ref },
    });

    expect(deepEqual(error('a'), error('b'), true)).toBeFalsy();
  });

  const fieldError = (message: string) => ({ type: 'required', message });

  it.each([
    {},
    { types: { type: 'required' } },
    { type: 'group' },
    { type: fieldError('a'), message: fieldError('b'), types: fieldError('c') },
  ])('compare a field named ref alongside %p', (siblings) => {
    const a = { ...siblings, ref: fieldError('a') };
    const b = { ...siblings, ref: fieldError('b') };

    expect(deepEqual([a], [b], true)).toBeFalsy();
    expect(deepEqual({ order: a }, { order: b }, true)).toBeFalsy();
  });

  class Failure extends Error implements FieldError {
    name = 'Failure';

    constructor(readonly type: string) {
      super();
    }
  }

  class NamedError implements FieldError {
    name = 'test.0.ref';

    constructor(readonly message: string) {}

    get type() {
      return 'required';
    }
  }

  const focus = jest.fn();
  const name = 'test.0.ref';

  it.each([
    [{ name: 'field' }, fieldError('a')],
    [null, undefined],
    [new Error('a'), new Error('b')],
    [new Failure('required'), new Failure('validate')],
    [new NamedError('a'), new NamedError('b')],
    [
      { name, type: 'required', ref: { name } },
      { name, type: 'minLength', ref: { name } },
    ],
    [
      { name, type: 'required', ref: undefined },
      { name, type: 'minLength', ref: undefined },
    ],
    [
      { ...fieldError('a'), name: 'field' },
      { ...fieldError('b'), name: 'field' },
    ],
    [
      { ...fieldError('a'), focus },
      { ...fieldError('b'), focus },
    ],
    [
      { type: 1, types: { rule: 'a' }, name: 'field' },
      { type: 1, types: { rule: 'b' }, name: 'field' },
    ],
    [
      { ownerDocument: { defaultView: fieldError('a') } },
      { ownerDocument: { defaultView: fieldError('b') } },
    ],
    [
      { name: fieldError('x'), focus: fieldError('a') },
      { name: fieldError('x'), focus: fieldError('b') },
    ],
  ])('compare ref unless both sides are input references (%p, %p)', (a, b) => {
    const left = { type: 'group', ref: a };
    const right = { type: 'group', ref: b };

    expect(deepEqual(left, right, true)).toBeFalsy();
    expect(deepEqual(right, left, true)).toBeFalsy();
  });

  it.each(['nodeType', 'ownerDocument', 'name', 'focus'])(
    'compare nested errors when an inherited %s getter throws',
    (key) => {
      const prototype = {
        ...(key === 'ownerDocument' && { nodeType: 1 }),
        get [key]() {
          throw new Error(key);
        },
      };
      const error = (message: string) => ({
        ref: Object.assign(Object.create(prototype), { message }),
      });

      expect(deepEqual(error('a'), error('b'), true)).toBeFalsy();
    },
  );

  it('ignore input refs under a group error with a child named types', () => {
    const errors = () => ({
      type: 'group',
      types: { type: 'required', ref: document.createElement('input') },
    });

    expect(deepEqual(errors(), errors(), true)).toBeTruthy();
  });

  class ValueRef {
    get name() {
      return 'field';
    }
  }

  it.each([
    [{}, { type: 'radio', name: 'choice' }],
    [{ rule: undefined }, { type: 'checkbox', name: 'choice' }],
    [{ rule: [] }, { focus: jest.fn() }],
    [{ rule: 'required' }, { name: 'field' }],
    [{ rule: true }, new ValueRef()],
    [
      { rule: false },
      { name: 'group', type: 'text', ref: jest.fn(), value: 'a' },
    ],
  ])('ignore input refs on errors with only types %p', (types, ref) => {
    const error = { types, ref };
    const unregistered = { types, ref: undefined };

    expect(deepEqual(error, unregistered, true)).toBeTruthy();
    expect(deepEqual(error, unregistered)).toBeFalsy();
  });

  it('ignore refs on null-prototype and array root errors', () => {
    const errors = (ref: unknown) =>
      Object.assign([{ type: 1, ref }], {
        root: Object.assign(Object.create(null), { message: 'invalid', ref }),
      });

    expect(
      deepEqual(errors(undefined), errors({ name: 'test' }), true),
    ).toBeTruthy();
  });

  it('distinguish DOM refs from errors across realms', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    try {
      const frame = iframe.contentDocument!.defaultView!;
      const error = Object.assign(new frame.Object(), {
        type: 'required',
        ref: frame.document.createElement('input'),
      });

      expect(
        deepEqual(error, { type: 'required', ref: undefined }, true),
      ).toBeTruthy();
      for (const doc of [document, frame.document]) {
        const ref = Object.defineProperty(doc.createElement('div'), 'focus', {
          value: undefined,
        });
        expect(deepEqual({ ref }, { ref: undefined }, true)).toBeTruthy();
      }
      expect(
        deepEqual(
          { ref: new frame.Error('a') },
          { ref: new frame.Error('b') },
          true,
        ),
      ).toBeFalsy();
    } finally {
      iframe.remove();
    }
  });

  it.each(['nodeType', 'ownerDocument'])(
    'ignore custom refs with a throwing %s getter on change',
    async (key) => {
      const ref = () => ({
        name: 'test',
        ...(key === 'ownerDocument' && { nodeType: 1 }),
        get [key]() {
          throw new Error('detached');
        },
      });
      const form = createFormControl<{ test: string }>({
        mode: 'onChange',
        resolver: () => ({
          values: {},
          errors: { test: { type: 'required', ref: ref() } },
        }),
      });
      const callback = jest.fn();
      const unsubscribe = form.subscribe({
        formState: { errors: true },
        callback,
      });
      const { onChange } = form.register('test');

      try {
        for (const value of ['a', 'b']) {
          await onChange({ type: 'change', target: { name: 'test', value } });
        }
        expect(callback).toHaveBeenCalledTimes(1);
      } finally {
        unsubscribe();
      }
    },
  );

  it('notify subscribers when a group error changes only under ref', async () => {
    const form = createFormControl<{ order: { ref: string } }>({
      mode: 'onChange',
      resolver: ({ order }) => ({
        values: {},
        errors: {
          order: { type: 'group', ref: fieldError(order.ref) },
        },
      }),
    });
    const messages: (string | undefined)[] = [];
    const unsubscribe = form.subscribe({
      formState: { errors: true },
      callback: ({ errors }) => messages.push(errors?.order?.ref?.message),
    });
    const { onChange } = form.register('order');

    for (const ref of ['a', 'b']) {
      await onChange({
        type: 'change',
        target: { name: 'order', value: { ref } },
      });
    }
    unsubscribe();
    expect(messages).toEqual(['a', 'b']);
  });
});
