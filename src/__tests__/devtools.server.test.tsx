import React from 'react';
import { renderToString } from 'react-dom/server';

import { DevTool } from '../devtools';
import { useForm } from '../useForm';

describe('DevTool', () => {
  it('render on the server without accessing window', () => {
    const App = () => {
      const { control, register } = useForm<{ test: string }>();

      return (
        <form>
          <input {...register('test')} />
          <DevTool control={control} />
        </form>
      );
    };

    expect(renderToString(<App />)).toContain('rhf-dt');
  });
});
