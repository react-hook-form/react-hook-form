import 'whatwg-fetch';

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { Form } from '../form';
import { useForm } from '../useForm';

it.each([
  [
    'application/x-www-form-urlencoded',
    'note=a%0D%0Ab%0D%0Ac%0D%0Ad&line%0D%0Abreak=ok',
  ],
  ['text/plain', 'note=a\r\nb\r\nc\r\nd\r\nline\r\nbreak=ok\r\n'],
] as const)(
  'normalize line breaks in %s form entries',
  async (encType, body) => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const App = () => {
      const { control } = useForm({
        defaultValues: { note: 'a\nb\rc\r\nd', 'line\nbreak': 'ok' },
      });

      return (
        <Form control={control} action="/api" encType={encType}>
          <button>Submit</button>
        </Form>
      );
    };

    render(<App />);
    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(String(fetchSpy.mock.calls[0][1]?.body)).toBe(body);
  },
);
