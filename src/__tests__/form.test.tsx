import 'whatwg-fetch';

import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { Form } from '../form';
import { useForm } from '../useForm';
import { FormProvider } from '../useFormContext';

describe('Form', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('support render with both form tag and headless', () => {
    const WithContext = () => (
      <>
        <Form />
        <Form render={() => null} />
      </>
    );

    const App = () => {
      const methods = useForm();
      return (
        <div>
          <Form control={methods.control}>
            <input />
          </Form>
          <Form
            control={methods.control}
            render={() => {
              return null;
            }}
          />

          <FormProvider {...methods}>
            <WithContext />
          </FormProvider>
        </div>
      );
    };

    render(<App />);
  });

  it('handle success request callback', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const onSubmit = jest.fn();
    const onError = jest.fn();

    const App = () => {
      const [message, setMessage] = React.useState('');
      const {
        control,
        formState: { isSubmitSuccessful },
      } = useForm();

      return (
        <Form
          encType={'application/json'}
          action={'/success'}
          onSubmit={({ data, formData, formDataJson }) => {
            data;
            formData;
            formDataJson;
            onSubmit();
          }}
          control={control}
          onError={onError}
          onSuccess={async ({ response }) => {
            if (response) {
              const data: { message: string } = await response.json();
              setMessage(data.message);
            }
          }}
        >
          <button>Submit</button>
          <p>{isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}</p>
          <p>{message}</p>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      screen.getByText('submitSuccessful');
      screen.getByText('ok');
    });
  });

  it('handle error request callback', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 500 }));

    const onSubmit = jest.fn();
    const onSuccess = jest.fn();

    const App = () => {
      const {
        control,
        formState: { isSubmitSuccessful, errors },
      } = useForm();

      return (
        <Form
          encType={'application/json'}
          action={'/error'}
          onSubmit={onSubmit}
          control={control}
        >
          <button>Submit</button>
          <p>{isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}</p>
          {errors.root?.server && 'This is a server error'}
          <p>{errors.root?.server?.type}</p>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
      expect(onSuccess).not.toHaveBeenCalled();
      screen.getByText('This is a server error');
      screen.getByText('500');
      screen.getByText('submitFailed');
    });
  });

  it('does not apply a server error from before a reset', async () => {
    let finishFirst!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finishFirst = resolve;
    });
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    const onError = jest.fn();

    const App = () => {
      const {
        control,
        reset,
        formState: { isSubmitSuccessful, errors },
      } = useForm();

      return (
        <Form action="/submit" control={control} onError={onError}>
          <button>Submit</button>
          <button type="button" onClick={() => reset()}>
            Reset
          </button>
          <output>
            {errors.root?.server?.type ||
              (isSubmitSuccessful ? 'success' : 'idle')}
          </output>
        </Form>
      );
    };

    render(<App />);
    fireEvent.click(screen.getByText('Submit'));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByText('Reset'));
    fireEvent.click(screen.getByText('Submit'));
    await screen.findByText('success');

    const response = new Response(null, { status: 500 });
    await act(async () => {
      finishFirst(response);
    });

    expect(onError).toHaveBeenCalledWith({ response });
    expect(screen.getByRole('status')).toHaveTextContent(/^success$/);
  });

  it('validate custom status code', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 201 }));

    const App = () => {
      const {
        control,
        formState: { isSubmitSuccessful },
      } = useForm();

      return (
        <Form
          encType={'application/json'}
          action={'/status'}
          control={control}
          validateStatus={(status) => status === 200}
        >
          <button>Submit</button>
          <p>{isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}</p>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      screen.getByText('submitFailed');
    });
  });

  it('support other request type', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const App = () => {
      const {
        control,
        formState: { isSubmitSuccessful },
      } = useForm();

      return (
        <Form encType={'application/json'} action={'/get'} control={control}>
          <button>Submit</button>
          <p>{isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}</p>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      screen.getByText('submitSuccessful');
    });
  });

  it('support render props for react native', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const App = () => {
      const {
        control,
        formState: { isSubmitSuccessful },
      } = useForm();

      return (
        <Form
          control={control}
          render={({ submit }) => {
            return (
              <>
                <button onClick={() => submit()}>Submit</button>
                <p>
                  {isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}
                </p>
              </>
            );
          }}
        />
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      screen.getByText('submitSuccessful');
    });
  });

  it('support fetcher prop with external request', async () => {
    const fetcher = jest.fn().mockResolvedValue({});
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const App = () => {
      const {
        control,
        formState: { isSubmitSuccessful },
      } = useForm();

      return (
        <Form
          control={control}
          onSubmit={async () => {
            await fetcher();
          }}
        >
          <button>Submit</button>
          <p>{isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}</p>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      screen.getByText('submitSuccessful');

      expect(fetcher).toHaveBeenCalled();
    });
  });

  it('include application/json header with encType supplied', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const onSuccess = jest.fn();

    const App = () => {
      const {
        control,
        formState: { isSubmitSuccessful },
      } = useForm();

      return (
        <Form
          encType={'application/json'}
          action={'/json'}
          control={control}
          onSuccess={onSuccess}
        >
          <button>Submit</button>
          <p>{isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}</p>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it.each([
    ['Content-Type', 'application/json', true],
    ['Content-Type', 'application/JSON', true],
    ['content-type', 'application/json', true],
    ['CoNtEnT-TyPe', 'application/json', true],
    ['content-type', 'text/csv', false],
    ['content-type', 'text/plainfoo', false],
    ['content-type', 'application/x-www-form-urlencodedfoo', false],
    ['X-Response-Format', 'application/json', false],
  ] as const)(
    'choose the submission body for header %s: %s',
    async (headerName, headerValue, isJSON) => {
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 200 }));
      const headers = { [headerName]: headerValue };

      const App = () => {
        const { register, control } = useForm({
          defaultValues: { name: 'bill' },
        });

        return (
          <Form action="/json" control={control} headers={headers}>
            <input {...register('name')} />
            <button>Submit</button>
          </Form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          '/json',
          expect.objectContaining({
            headers,
            body: isJSON
              ? JSON.stringify({ name: 'bill' })
              : expect.any(FormData),
          }),
        );
      });
    },
  );

  it.each([
    [
      'encType',
      'application/x-www-form-urlencoded',
      { encType: 'application/x-www-form-urlencoded' },
    ],
    [
      'headers',
      'application/x-www-form-urlencoded',
      { headers: { 'content-type': 'application/x-www-form-urlencoded' } },
    ],
    [
      'headers',
      'application/x-www-form-urlencoded; charset=UTF-8',
      {
        headers: {
          'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
        },
      },
    ],
  ] as const)(
    'send a url-encoded body when %s sets %s',
    async (_, contentType, props) => {
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 200 }));
      const resume = new Blob(['content'], { type: 'text/plain' });

      const App = () => {
        const { register, control } = useForm({
          defaultValues: { name: 'bill', city: 'New York', resume },
        });

        return (
          <Form action="/api" control={control} {...props}>
            <input {...register('name')} />
            <input {...register('city')} />
            <button>Submit</button>
          </Form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());

      const init = fetchSpy.mock.calls[0][1];

      expect(new Headers(init?.headers).get('content-type')).toBe(contentType);
      expect(String(init?.body)).toBe('name=bill&city=New+York&resume=blob');
    },
  );

  it.each([
    ['encType', 'text/plain', { encType: 'text/plain' }],
    ['headers', 'text/plain', { headers: { 'content-type': 'text/plain' } }],
    ['headers', 'Text/Plain', { headers: { 'Content-Type': 'Text/Plain' } }],
    [
      'headers',
      'text/plain; charset=UTF-8',
      { headers: { 'content-type': 'text/plain; charset=UTF-8' } },
    ],
  ] as const)(
    'send a text/plain body when %s sets %s',
    async (_, contentType, props) => {
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 200 }));
      const resume = new Blob(['content'], { type: 'text/plain' });

      const App = () => {
        const { register, control } = useForm({
          defaultValues: { name: 'bill', city: 'New York', resume },
        });

        return (
          <Form action="/api" control={control} {...props}>
            <input {...register('name')} />
            <input {...register('city')} />
            <button>Submit</button>
          </Form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());

      const init = fetchSpy.mock.calls[0][1];

      expect(new Headers(init?.headers).get('content-type')).toBe(contentType);
      expect(init?.body).toBe('name=bill\r\ncity=New York\r\nresume=blob\r\n');
    },
  );

  it.each([
    ['Content-Type', 'multipart/form-data', true],
    ['content-type', 'multipart/form-data', true],
    ['CoNtEnT-TyPe', 'multipart/form-data', true],
    ['Content-Type', 'Multipart/Form-Data; charset=UTF-8', true],
    ['Content-Type', 'multipart/form-data; boundary=custom', true],
    ['Content-Type', 'multipart/form-datafoo', false],
    ['X-Response-Format', 'multipart/form-data', false],
  ] as const)(
    'leave the multipart boundary to fetch for header %s: %s',
    async (headerName, headerValue, isDropped) => {
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 200 }));
      const headers = { [headerName]: headerValue, Authorization: 'token' };

      const App = () => {
        const { register, control } = useForm({
          defaultValues: { name: 'bill' },
        });

        return (
          <Form action="/api" control={control} headers={headers}>
            <input {...register('name')} />
            <button>Submit</button>
          </Form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());

      const init = fetchSpy.mock.calls[0][1];

      expect(init?.body).toBeInstanceOf(FormData);
      expect(init?.headers).toEqual(
        isDropped ? { Authorization: 'token' } : headers,
      );
    },
  );

  it.each([
    ['application/json', 'Content-Type', 'application/json', '{"name":"bill"}'],
    ['application/json', 'content-type', 'application/json', '{"name":"bill"}'],
    ['application/json', 'CoNtEnT-TyPe', 'application/json', '{"name":"bill"}'],
    [
      'application/x-www-form-urlencoded',
      'content-type',
      'application/x-www-form-urlencoded',
      'name=bill',
    ],
    ['text/plain', 'CoNtEnT-TyPe', 'text/plain', 'name=bill\r\n'],
    [
      'application/x-www-form-urlencoded',
      'Content-Type',
      'application/json',
      'name=bill',
    ],
    [
      'application/json',
      'content-type',
      'application/x-www-form-urlencoded',
      '{"name":"bill"}',
    ],
    ['text/plain', 'Content-Type', 'application/json', 'name=bill\r\n'],
    ['application/json', 'CoNtEnT-TyPe', 'text/plain', '{"name":"bill"}'],
    [
      'text/plain',
      'Content-Type',
      'application/x-www-form-urlencoded',
      'name=bill\r\n',
    ],
    [
      'application/x-www-form-urlencoded',
      'content-type',
      'text/plain',
      'name=bill',
    ],
    [
      'application/json',
      'content-type',
      'multipart/form-data; boundary=custom',
      '{"name":"bill"}',
    ],
    [
      'application/x-www-form-urlencoded',
      'Content-Type',
      'multipart/form-data',
      'name=bill',
    ],
    ['text/plain', 'CoNtEnT-TyPe', 'multipart/form-data', 'name=bill\r\n'],
  ])(
    'use encType %s instead of header %s: %s for both the body and content type',
    async (encType, headerName, headerValue, expectedBody) => {
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 200 }));
      const headers = { [headerName]: headerValue, Authorization: 'token' };

      const App = () => {
        const { control } = useForm({ defaultValues: { name: 'bill' } });

        return (
          <Form
            action="/api"
            control={control}
            headers={headers}
            encType={encType}
          >
            <button>Submit</button>
          </Form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

      const init = fetchSpy.mock.calls[0][1];
      const requestHeaders = new Headers(init?.headers);

      expect(requestHeaders.get('content-type')).toBe(encType);
      expect(requestHeaders.get('authorization')).toBe('token');
      expect(headers).toEqual({
        [headerName]: headerValue,
        Authorization: 'token',
      });

      if (encType === 'application/x-www-form-urlencoded') {
        expect(init?.body).toBeInstanceOf(URLSearchParams);
        expect(String(init?.body)).toBe(expectedBody);
      } else {
        expect(init?.body).toBe(expectedBody);
      }
    },
  );

  it.each([
    ['application/json', '{"name":"bill"}'],
    ['application/x-www-form-urlencoded', 'name=bill'],
    ['text/plain', 'name=bill\r\n'],
  ])(
    'preserve an explicit %s header when encType is multipart/form-data',
    async (contentType, expectedBody) => {
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 200 }));

      const App = () => {
        const { control } = useForm({ defaultValues: { name: 'bill' } });

        return (
          <Form
            action="/api"
            control={control}
            headers={{ 'content-type': contentType }}
            encType="multipart/form-data"
          >
            <button>Submit</button>
          </Form>
        );
      };

      render(<App />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

      const init = fetchSpy.mock.calls[0][1];

      expect(new Headers(init?.headers).get('content-type')).toBe(contentType);
      expect(String(init?.body)).toBe(expectedBody);
    },
  );

  it('leave the multipart boundary to fetch when both encType and headers specify multipart', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const App = () => {
      const { control } = useForm({ defaultValues: { name: 'bill' } });

      return (
        <Form
          action="/api"
          control={control}
          headers={{ 'Content-Type': 'multipart/form-data; boundary=custom' }}
          encType="multipart/form-data"
        >
          <button>Submit</button>
        </Form>
      );
    };

    render(<App />);
    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

    const init = fetchSpy.mock.calls[0][1];

    expect(new Headers(init?.headers).has('content-type')).toBe(false);
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get('name')).toBe('bill');
  });

  it('call a function action with FormData instead of fetching', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const actionFn = jest.fn<(formData: FormData) => Promise<void>>(
      async () => {},
    );

    const App = () => {
      const { register, control } = useForm({
        defaultValues: { name: 'bill' },
      });

      return (
        <Form control={control} action={actionFn}>
          <input {...register('name')} />
          <button>Submit</button>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(actionFn).toHaveBeenCalledTimes(1);
    });

    const formData = actionFn.mock.calls[0][0];
    expect(formData.get('name')).toBe('bill');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('include file values in the submitted FormData', async () => {
    const actionFn = jest.fn<(formData: FormData) => Promise<void>>(
      async () => {},
    );
    const resume = new Blob(['content'], { type: 'text/plain' });

    const App = () => {
      const { register, control } = useForm({
        defaultValues: { name: 'bill', resume },
      });

      return (
        <Form control={control} action={actionFn}>
          <input {...register('name')} />
          <button>Submit</button>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(actionFn).toHaveBeenCalledTimes(1);
    });

    const formData = actionFn.mock.calls[0][0];
    expect(formData.get('name')).toBe('bill');
    expect(formData.get('resume')).toBeInstanceOf(Blob);
  });

  it('invoke onError when a function action throws', async () => {
    const onError = jest.fn();
    const actionFn = jest.fn(async () => {
      throw new Error('boom');
    });

    const App = () => {
      const { control } = useForm();

      return (
        <Form control={control} action={actionFn} onError={onError}>
          <button>Submit</button>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledTimes(1);
    });
    expect((onError.mock.calls[0][0] as { error: Error }).error.message).toBe(
      'boom',
    );
  });

  it('not render method/encType on the form element when action is a function', () => {
    const App = () => {
      const { control } = useForm();

      return (
        <Form control={control} action={async () => {}} encType="text/plain">
          <button>Submit</button>
        </Form>
      );
    };

    const { container } = render(<App />);
    const form = container.querySelector('form') as HTMLFormElement;

    expect(form.hasAttribute('method')).toBe(false);
    expect(form.hasAttribute('enctype')).toBe(false);
  });

  it('still render method/encType on the form element when action is a URL string', () => {
    const App = () => {
      const { control } = useForm();

      return (
        <Form control={control} action="/api" encType="text/plain">
          <button>Submit</button>
        </Form>
      );
    };

    const { container } = render(<App />);
    const form = container.querySelector('form') as HTMLFormElement;

    expect(form.getAttribute('method')).toBe('post');
    expect(form.getAttribute('enctype')).toBe('text/plain');
  });

  it('support explicit "multipart/form-data" encType', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const onSuccess = jest.fn();

    const App = () => {
      const {
        control,
        formState: { isSubmitSuccessful },
      } = useForm();

      return (
        <Form
          encType={'multipart/form-data'}
          action={'/formData'}
          control={control}
          onSuccess={onSuccess}
        >
          <button>Submit</button>
          <p>{isSubmitSuccessful ? 'submitSuccessful' : 'submitFailed'}</p>
        </Form>
      );
    };

    render(<App />);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
    });

    expect(
      new Headers(fetchSpy.mock.calls[0][1]?.headers).has('content-type'),
    ).toBe(false);
  });

  it.each(['Multipart/Form-Data', 'multipart/form-data; charset=UTF-8'])(
    'omit Content-Type header when encType is %s',
    async (encType) => {
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 200 }));

      const onSuccess = jest.fn();

      const App = () => {
        const { control } = useForm();

        return (
          <Form
            encType={encType}
            action={'/formData'}
            control={control}
            onSuccess={onSuccess}
          >
            <button>Submit</button>
          </Form>
        );
      };

      render(<App />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        expect(onSuccess).toHaveBeenCalled();
      });

      expect(
        new Headers(fetchSpy.mock.calls[0][1]?.headers).has('content-type'),
      ).toBe(false);
    },
  );
  it('not re-render Form when unrelated formState updates in FormProvider', () => {
    let formRenderCount = 0;

    const FormConsumer = React.memo(() => {
      formRenderCount++;
      return (
        <Form>
          <input data-testid="inside-form" />
        </Form>
      );
    });

    const App = () => {
      const methods = useForm<{ test: string }>();
      methods.formState.isDirty;

      return (
        <FormProvider {...methods}>
          <FormConsumer />
          <input data-testid="outside-input" {...methods.register('test')} />
        </FormProvider>
      );
    };

    render(<App />);
    const initialRenderCount = formRenderCount;

    fireEvent.change(screen.getByTestId('outside-input'), {
      target: { value: 'updated' },
    });

    expect(formRenderCount).toBe(initialRenderCount);
  });
});
