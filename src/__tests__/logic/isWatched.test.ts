import isWatched from '../../logic/isWatched';

describe('isWatched', () => {
  it('return watched fields', () => {
    expect(
      isWatched('', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(),
        focus: '',
        watchAll: true,
      }),
    ).toBeTruthy();

    expect(
      isWatched('test', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(['test']),
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();
  });

  it('return true when watched with parent node', () => {
    expect(
      isWatched('test.test', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(['test']),
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();

    expect(
      isWatched('test.test.test', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(['test.test']),
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();

    expect(
      isWatched('test.test.test', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(['testFail.test', 'test.test']),
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();

    expect(
      isWatched('test.0', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(['test']),
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();

    expect(
      isWatched('test.0.test', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(['test.0']),
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();
  });

  it('return true when a child of the updated name is watched', () => {
    const names = {
      registerName: new Set<string>(),
      mount: new Set<string>(),
      disabled: new Set<string>(),
      unMount: new Set<string>(),
      array: new Set<string>(),
      watch: new Set(['test.test.test']),
      focus: '',
      watchAll: false,
    };

    expect(isWatched('test', names)).toBeTruthy();
    expect(isWatched('test.test', names)).toBeTruthy();
    expect(isWatched('tes', names)).toBeFalsy();
    expect(isWatched('test.tes', names)).toBeFalsy();
  });

  it('return true for bracket notation paths', () => {
    const names = (watch: string[]) => ({
      registerName: new Set<string>(),
      mount: new Set<string>(),
      disabled: new Set<string>(),
      unMount: new Set<string>(),
      array: new Set<string>(),
      watch: new Set(watch),
      focus: '',
      watchAll: false,
    });

    expect(isWatched('items[0].name', names(['items']))).toBeTruthy();
    expect(isWatched('items', names(['items[0].name']))).toBeTruthy();
    expect(isWatched('itemsExtra[0].name', names(['items']))).toBeFalsy();
  });

  it("return false when watched with parent node that doesn't match child name", () => {
    expect(
      isWatched('test.test.test', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch: new Set(['tesk.test']),
        focus: '',
        watchAll: false,
      }),
    ).toBeFalsy();

    expect(
      isWatched('test.test.test', {
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        registerName: new Set(),
        watch: new Set(['testFail.test']),
        focus: '',
        watchAll: false,
      }),
    ).toBeFalsy();
  });

  it('returns true on first prefix match without iterating the full Set', () => {
    const watch = new Set(['a', 'b', 'c', 'd', 'e']);

    expect(
      isWatched('a.child', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch,
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();

    expect(
      isWatched('e.child', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch,
        focus: '',
        watchAll: false,
      }),
    ).toBeTruthy();

    expect(
      isWatched('z.child', {
        registerName: new Set(),
        mount: new Set(),
        disabled: new Set(),
        unMount: new Set(),
        array: new Set(),
        watch,
        focus: '',
        watchAll: false,
      }),
    ).toBeFalsy();
  });

  it('return falsy for blur event', () => {
    expect(
      isWatched(
        '',
        {
          mount: new Set(),
          disabled: new Set(),
          registerName: new Set(),
          unMount: new Set(),
          array: new Set(),
          watch: new Set(),
          focus: '',
          watchAll: true,
        },
        true,
      ),
    ).toBeFalsy();
  });
});
