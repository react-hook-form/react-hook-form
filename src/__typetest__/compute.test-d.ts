import { useForm } from '../useForm';
import { useFormState } from '../useFormState';

import type { Equal, Expect } from './__fixtures__';

/** {@link useFormState} and `subscribe` with `compute` */ {
  /* eslint-disable react-hooks/rules-of-hooks */
  const { control, subscribe, select } = useForm<{
    first: string;
    user: { age: number };
  }>();

  const computed = useFormState({
    control,
    compute: ({ errors, isDirty }) => (isDirty ? errors.first?.type : 1),
  });
  type _t1 = Expect<
    Equal<
      typeof computed extends string | number | undefined ? true : false,
      true
    >
  >;

  const state = useFormState({ control });
  type _t2 = Expect<Equal<typeof state.isDirty, boolean>>;

  const age = useFormState({
    control: select('user.age').control,
    compute: (state) => state.isDirty,
  });
  type _t3 = Expect<Equal<typeof age, boolean>>;

  subscribe({
    compute: ({ values }) => values.user.age,
    callback: (value) => {
      type _t = Expect<Equal<typeof value, number>>;
    },
  });

  subscribe({
    name: ['first'],
    formState: { values: true },
    callback: ({ values, name }) => {
      type _t = Expect<Equal<typeof values.user.age, number>>;
      type _n = Expect<Equal<typeof name, string | undefined>>;
    },
  });

  select('user').subscribe({
    compute: ({ values }) => values.age,
    callback: (value) => {
      type _t = Expect<Equal<typeof value, number>>;
    },
  });
}
