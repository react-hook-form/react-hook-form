import { ErrorMessage } from '../errorMessage';
import type { Resolver } from '../types';
import { useForm } from '../useForm';

type InputValues = {
  quantity: string;
  nested: { amount: string };
};

type OutputValues = {
  quantity: number;
  nested: { amount: number };
};

/** {@link ErrorMessage} */ {
  /** it should accept control when TTransformedValues differs from TFieldValues */ {
    /* eslint-disable react-hooks/rules-of-hooks */
    const { control } = useForm<InputValues, unknown, OutputValues>();

    void ErrorMessage({
      control,
      name: 'quantity',
      as: 'p',
    });

    void ErrorMessage({
      control,
      name: 'nested.amount',
      render: ({ message }) => message,
    });

    void ErrorMessage({
      control,
      name: 'root.server',
    });

    void ErrorMessage({
      control,
      // @ts-expect-error invalid field path should still be rejected
      name: 'doesNotExist',
    });
  }

  /** it should accept control inferred from a transforming resolver (TContext = any) */ {
    /* eslint-disable react-hooks/rules-of-hooks */
    const resolver = {} as Resolver<InputValues, any, OutputValues>;
    const { control } = useForm({ resolver });

    void ErrorMessage({
      control,
      name: 'quantity',
      as: 'p',
    });
  }

  /** it should accept control with an explicitly typed custom context */ {
    /* eslint-disable react-hooks/rules-of-hooks */
    type CustomContext = { role: 'admin' | 'user' };

    const { control } = useForm<InputValues, CustomContext, OutputValues>();

    void ErrorMessage({
      control,
      name: 'quantity',
      as: 'p',
    });

    const resolver = {} as Resolver<InputValues, CustomContext, OutputValues>;
    const formWithResolver = useForm({ resolver });

    void ErrorMessage({
      control: formWithResolver.control,
      name: 'nested.amount',
      render: ({ message }) => message,
    });
  }

  /** it should keep working without a control prop (FormProvider context) */ {
    void ErrorMessage({
      name: 'quantity',
    });
  }
}

/** {@link ErrorMessage} */ {
  /** it should accept built-in form-level and field-array error paths */ {
    type Values = {
      email: string;
      items: { value: string }[];
    };

    /* eslint-disable react-hooks/rules-of-hooks */
    const { control } = useForm<Values>();

    void ErrorMessage({ control, name: 'form' });
    void ErrorMessage({ control, name: 'form.email' });
    void ErrorMessage({ control, name: 'items.root' });
    void ErrorMessage({
      control,
      // @ts-expect-error scalar fields do not have array root errors
      name: 'email.root',
    });
    void ErrorMessage({
      control,
      // @ts-expect-error non-existent field paths should remain invalid
      name: 'items.invalid',
    });
  }
}
