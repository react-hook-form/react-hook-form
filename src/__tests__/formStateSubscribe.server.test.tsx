import React from 'react';
import { renderToString } from 'react-dom/server';

import { FormState } from '../formState';
import { useForm } from '../useForm';

describe('FormState with SSR', () => {
  it('render correctly', () => {
    const Component = () => {
      const { control } = useForm<{
        test: string;
      }>();

      return (
        <FormState
          control={control}
          name="test"
          render={(state) => <span>{state.errors.test?.message}</span>}
        />
      );
    };

    renderToString(<Component />);
  });
});
