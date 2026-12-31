import React from 'react';

import type { UseFieldArrayReturn } from '../index';
import {
  FieldArray,
  type FieldArrayWithKey,
  useFieldArray,
  useForm,
} from '../index';
import type { FieldArray as FieldArrayRow, FieldValues } from '../types';

import type { Equal, Expect, NotEqual } from './__fixtures__';

/**
 * regression test for https://github.com/react-hook-form/react-hook-form/issues/13618
 *
 * `FieldArray` is exported both as a type (the element type of a field array)
 * and as a component. Importing both from the package root must not let one
 * shadow the other.
 */
/** {@link FieldArray} */ {
  type FormValues = { items: { name: string }[] };

  /* eslint-disable react-hooks/rules-of-hooks */
  const { update } = useFieldArray<FormValues, 'items'>({
    name: 'items',
  });

  type ArrayItem = FieldArray<FormValues, 'items'>;
  type _t1 = Expect<NotEqual<ArrayItem, never>>;

  const save = (value: unknown) => update(0, value as ArrayItem);

  const Component: typeof FieldArray = FieldArray;
}

/** {@link FieldArrayWithKey} row shapes */ {
  type Row = string | number | boolean;
  type FormValues = {
    items: (Row | { a: string })[];
    objects: { a: string; key?: string; value?: number }[];
  };

  type _mixed = Expect<
    Equal<
      FieldArrayWithKey<FormValues, 'items'>,
      { key: string; value: Row | { a: string } }
    >
  >;
  type _nullable = Expect<
    Equal<
      FieldArrayWithKey<{ items: (string | null)[] }>,
      { key: string; value: string | null }
    >
  >;
  type _unknown = Expect<
    Equal<
      FieldArrayWithKey<{ items: unknown[] }>,
      { key: string; value: unknown }
    >
  >;
  type _any = Expect<
    Equal<FieldArrayWithKey<{ items: any[] }>, { key: string; value: any }>
  >;
  type _default = Expect<
    Equal<
      FieldArrayWithKey,
      { key: string; value: FieldArrayRow<FieldValues, string> }
    >
  >;
  type _object = Expect<
    Equal<
      FieldArrayWithKey<FormValues, 'objects'>,
      { key: string; value: { a: string; key?: string; value?: number } }
    >
  >;
}

/** {@link FieldArray} */ {
  /** it should accept the control of a form whose resolver transforms the values */ {
    type FormValues = { items: { quantity: string }[] };
    type TransformedValues = { items: { quantity: number }[] };

    /* eslint-disable react-hooks/rules-of-hooks */
    const { control } = useForm<FormValues, unknown, TransformedValues>();

    FieldArray({
      control,
      name: 'items',
      render: (fieldArray) => {
        type _t1 = Expect<
          Equal<typeof fieldArray, UseFieldArrayReturn<FormValues, 'items'>>
        >;
        return React.createElement('div');
      },
    });
  }
}
