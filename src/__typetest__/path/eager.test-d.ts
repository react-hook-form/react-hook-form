import type { ArrayPath, FieldPathValues, Path, PathValue } from '../../types';
import type { Depth3Type } from '../__fixtures__';
import type { Equal, Expect } from '../__fixtures__';
import { _ } from '../__fixtures__';

/** {@link Path} */ {
  /** it should evaluate to never for an empty object */ {
    const actual = _ as Path<object>;
    type _t = Expect<Equal<typeof actual, never>>;
  }

  /** it should evaluate to all paths of an object */ {
    const actual = _ as Path<{ foo: { bar: string; baz: string } }>;
    type _t = Expect<Equal<typeof actual, 'foo' | 'foo.bar' | 'foo.baz'>>;
  }

  /** it should include paths through tuples */ {
    const actual = _ as Path<{ foo: [string, number] }>;
    type _t = Expect<Equal<typeof actual, 'foo' | 'foo.0' | 'foo.1'>>;
  }

  /** it should include paths through arrays */ {
    const actual = _ as Path<{ foo: string[] }>;
    type _t = Expect<Equal<typeof actual, 'foo' | `foo.${number}`>>;
  }

  /** it should be able to avoid self-referencing/recursion, not crashing on self-referencing types. */ {
    type Foo = { foo: Foo };
    const actual = _ as Path<Foo>;
    type _t = Expect<Equal<typeof actual, 'foo'>>;
  }

  /** it should not erroneously match subtypes as traversed */ {
    type Foo =
      | {
          foo?: Foo;
          bar?: {
            baz: 1;
          };
        }
      | Record<string, never>;
    const actual = _ as Path<Foo>;
    type _t = Expect<Equal<typeof actual, 'foo' | 'bar' | 'bar.baz'>>;
  }

  /** it should support paths up to 10 segments deep */ {
    type D10 = {
      a: { a: { a: { a: { a: { a: { a: { a: { a: { a: string } } } } } } } } };
    };
    // 'a.a.a.a.a.a.a.a.a.a' = 10 segments — must be assignable
    type _t = Expect<
      Equal<'a.a.a.a.a.a.a.a.a.a' extends Path<D10> ? true : false, true>
    >;
  }

  /** it should not generate paths beyond 10 segments */ {
    type D11 = {
      a: {
        a: {
          a: { a: { a: { a: { a: { a: { a: { a: string } } } } } } };
        };
      };
    };
    // 'a.a.a.a.a.a.a.a.a.a.a' = 11 segments — must NOT be in Path<D11>
    type _t = Expect<
      Equal<'a.a.a.a.a.a.a.a.a.a.a' extends Path<D11> ? true : false, false>
    >;
  }
}

/** {@link ArrayPath} */ {
  /** it should evaluate to all paths pointing to a non-primitive array */ {
    const actual = _ as ArrayPath<{
      foo: Array<{ bar: string[]; baz: string[] }>;
    }>;
    type _t = Expect<
      Equal<typeof actual, 'foo' | `foo.${number}.bar` | `foo.${number}.baz`>
    >;
  }

  /** it should include paths through tuples */ {
    const actual = _ as ArrayPath<{ foo: [object[], object[]] }>;
    type _t = Expect<Equal<typeof actual, 'foo' | 'foo.0' | 'foo.1'>>;
  }

  /** it should include paths through arrays */ {
    const actual = _ as ArrayPath<{ foo: string[][][] }>;
    type _t = Expect<
      Equal<typeof actual, 'foo' | `foo.${number}` | `foo.${number}.${number}`>
    >;
  }

  /** it should be able to avoid self-referencing/recursion, not crashing on self-referencing types. */ {
    type Foo = { foo: Foo[] };
    const actual = _ as ArrayPath<Foo>;
    type _t = Expect<Equal<typeof actual, 'foo'>>;
  }

  /** it should not erroneously match subtypes as traversed */ {
    type Foo =
      | {
          bar?: {
            baz?: 1;
            fooArr?: Foo[];
          };
        }
      | Record<string, never>;
    const actual = _ as ArrayPath<Foo>;
    type _t = Expect<Equal<typeof actual, 'bar.fooArr'>>;
  }
}

/** {@link PathValue} */ {
  /** it should traverse an object */ {
    const actual = _ as PathValue<Depth3Type<number>, 'foo.foo.value'>;
    type _t = Expect<Equal<typeof actual, number>>;
  }

  /** it should traverse a tuple */ {
    const actual = _ as PathValue<Depth3Type<boolean>, 'bar.0.value'>;
    type _t = Expect<Equal<typeof actual, boolean>>;
  }

  /** it should traverse an array */ {
    const actual = _ as PathValue<Depth3Type<boolean>, 'baz.42.value'>;
    type _t = Expect<Equal<typeof actual, boolean>>;
  }

  /** it should preserve undefined when traversing array elements */ {
    void (_ as Expect<
      Equal<
        PathValue<{ rows: ({ name: string } | undefined)[] }, 'rows.0.name'>,
        string | undefined
      >
    >);
  }

  /** it should preserve undefined through nested array element paths */ {
    void (_ as Expect<
      Equal<
        PathValue<
          { rows: readonly ({ details: { name: string } } | undefined)[] },
          'rows.0.details.name'
        >,
        string | undefined
      >
    >);
  }

  /** it should preserve leaf unions when array elements may be undefined */ {
    void (_ as Expect<
      Equal<
        PathValue<
          { rows: ({ name: string | null } | { name: number } | undefined)[] },
          'rows.0.name'
        >,
        string | number | null | undefined
      >
    >);
  }

  /** it should preserve optional tuple elements */ {
    void (_ as Expect<
      Equal<
        PathValue<{ rows: [{ name: string }?] }, 'rows.0.name'>,
        string | undefined
      >
    >);
  }

  /** it should not widen defined rest elements from a variadic tuple prefix */ {
    void (_ as Expect<
      Equal<
        PathValue<{ rows: [undefined, ...{ name: string }[]] }, 'rows.1.name'>,
        string
      >
    >);
    void (_ as Expect<
      Equal<
        PathValue<
          { rows: [{ unrelated: number }?, ...{ name: string }[]] },
          'rows.1.name'
        >,
        string
      >
    >);
  }

  /** it should apply optional type for optional arrays */ {
    const actual = _ as PathValue<Depth3Type<string[] | undefined>, 'value.1'>;
    type _t = Expect<Equal<typeof actual, string | undefined>>;
  }

  /** it should traverse an object and apply optional type for optional arrays */ {
    const actual = _ as PathValue<
      Depth3Type<string[] | undefined>,
      'foo.foo.value.3'
    >;
    type _t = Expect<Equal<typeof actual, string | undefined>>;
  }

  /** it should traverse a tuple and apply optional type for optional arrays */ {
    const actual = _ as PathValue<
      Depth3Type<string[] | undefined>,
      'bar.0.value.3'
    >;
    type _t = Expect<Equal<typeof actual, string | undefined>>;
  }

  /** it should traverse an array and apply optional type for optional arrays */ {
    const actual = _ as PathValue<
      Depth3Type<string[] | undefined>,
      'baz.0.value.3'
    >;
    type _t = Expect<Equal<typeof actual, string | undefined>>;
  }

  /** it should apply undefined for a nullable object parent */ {
    const actual = _ as PathValue<{ a: { b: number } | null }, 'a.b'>;
    type _t = Expect<Equal<typeof actual, number | undefined>>;
  }

  /** it should apply undefined for a nullish object parent */ {
    const actual = _ as PathValue<{ a?: { b: number } | null }, 'a.b'>;
    type _t = Expect<Equal<typeof actual, number | undefined>>;
  }

  /** it should keep a nullable leaf value as is */ {
    const actual = _ as PathValue<{ a: { b: number | null } }, 'a.b'>;
    type _t = Expect<Equal<typeof actual, number | null>>;
  }

  /** it should apply undefined from a nullable parent anywhere in a chain */ {
    const actual = _ as PathValue<{ a: { b: { c: number } } | null }, 'a.b.c'>;
    type _t = Expect<Equal<typeof actual, number | undefined>>;
  }

  /** it should apply undefined for a nullable object parent inside an array element */ {
    const actual = _ as PathValue<
      { rows: { a: { b: number } | null }[] },
      'rows.0.a.b'
    >;
    type _t = Expect<Equal<typeof actual, number | undefined>>;
  }

  /** it should apply undefined for a nullable array element */ {
    const actual = _ as PathValue<
      { rows: ({ name: string } | null)[] },
      'rows.0.name'
    >;
    type _t = Expect<Equal<typeof actual, string | undefined>>;
  }

  /** it should apply undefined for a nullable array parent */ {
    const actual = _ as PathValue<{ rows: string[] | null }, 'rows.0'>;
    type _t = Expect<Equal<typeof actual, string | undefined>>;
  }

  /** it should not apply undefined for non-nullable parents */ {
    const actual = _ as PathValue<{ a: { b: { c: number } } }, 'a.b.c'>;
    type _t = Expect<Equal<typeof actual, number>>;
  }
}

/** {@link FieldPathValues} */ {
  /** it should resolve all paths */ {
    const actual = _ as FieldPathValues<
      Depth3Type<string>,
      ['foo.foo.value', 'bar.0.value', 'baz.42.value']
    >;
    type _t = Expect<Equal<typeof actual, [string, string, string]>>;
  }
}
