import React from 'react';
import type * as Babel from '@babel/core';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import fieldPlugin from '../../babel';
import { useForm } from '../../useForm';

const nativeRequire = process
  .getBuiltinModule('module')
  .createRequire(__filename);
const { transformSync }: typeof Babel = nativeRequire('@babel/core');

const compile = (source: string) =>
  transformSync(source, {
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: ['jsx', 'typescript'] },
    plugins: [fieldPlugin],
  })!.code;

const macroImport = `import { field } from 'react-hook-form/macro';`;

describe('field Babel plugin', () => {
  it('transforms field bindings before the React Compiler enters the program', () => {
    expect(() => {
      const code = transformSync(
        `${macroImport}
         export function App({ form }) {
           return <input {...field(form, 'username')} required min="1" />;
         }`,
        {
          filename: 'App.jsx',
          configFile: false,
          babelrc: false,
          parserOpts: { plugins: ['jsx'] },
          plugins: [
            fieldPlugin,
            nativeRequire('babel-plugin-react-compiler').default,
          ],
        },
      )!.code!;
      expect(code).toContain('.register(');
      expect(code).not.toContain('react-hook-form/macro');
      expect(code).toContain('react/compiler-runtime');
    }).not.toThrow();
  });

  it.each([
    'getValue()',
    'value?.()',
    'new Value()',
    'index++',
    'value = other',
    'await value',
    'yield value',
    'tag`value`',
  ])('rejects side effects in either repeated argument: %s', (expression) => {
    for (const args of [`forms[${expression}], name`, `form, ${expression}`]) {
      expect(() =>
        compile(
          `${macroImport}function* example() { <input {...field(${args})} />; }`.replace(
            'function* example()',
            expression.includes('await')
              ? 'async function example()'
              : 'function* example()',
          ),
        ),
      ).toThrow('put the value in a constant first');
    }
  });

  it.each(['form!', 'form as Form', 'form satisfies Form', '(form)'])(
    'accepts wrapped forms: %s',
    (form) => {
      expect(
        compile(
          `${macroImport}<input {...field(${form}, \`items.\${index}.name\`)} />;`,
        ),
      ).toContain('.register(`items.${index}.name`)');
    },
  );

  it('rejects multiple field spreads including aliases from separate imports', () => {
    expect(() =>
      compile(`${macroImport}import { field as bind } from 'react-hook-form/macro';
      <input {...field(form, 'a')} required {...bind(form, 'b')} />;`),
    ).toThrow('One element can have one field call only');
  });

  it('places generated aria-invalid before later attributes and spreads', () => {
    expect(
      compile(
        `${macroImport}<input {...field(form, 'a')} title="after" {...props} />;`,
      ),
    ).toMatchInlineSnapshot(
      `"<input {...form.register('a')} aria-invalid={form.formState.errors.a ? "true" : "false"} title="after" {...props} />;"`,
    );
  });

  it.each([
    "import macro from 'react-hook-form/macro';",
    "import * as macro from 'react-hook-form/macro';",
  ])('rejects unsupported imports: %s', (source) => {
    expect(() => compile(source)).toThrow('Use the named import { field }');
  });

  it('compiles simple static path', () => {
    expect(
      compile(macroImport + "<input {...field(form, 'username')} required />;"),
    ).toMatchInlineSnapshot(`
      "<input {...form.register('username', {
        required: true
      })} aria-invalid={form.formState.errors.username ? "true" : "false"} />;"
    `);
  });

  it('compiles nested static path', () => {
    expect(
      compile(
        macroImport + "<input {...field(form, 'user.name')} required />;",
      ),
    ).toMatchInlineSnapshot(`
      "<input {...form.register('user.name', {
        required: true
      })} aria-invalid={form.formState.errors.user?.name ? "true" : "false"} />;"
    `);
  });

  it('compiles numeric static segment', () => {
    expect(
      compile(
        macroImport + "<input {...field(form, 'items.0.name')} required />;",
      ),
    ).toMatchInlineSnapshot(`
      "<input {...form.register('items.0.name', {
        required: true
      })} aria-invalid={form.formState.errors.items?.[0]?.name ? "true" : "false"} />;"
    `);
  });

  it('compiles expression path segment', () => {
    expect(
      compile(
        macroImport +
          '<input {...field(form, `items.${index}.name`)} required />;',
      ),
    ).toMatchInlineSnapshot(`
      "<input {...form.register(\`items.\${index}.name\`, {
        required: true
      })} aria-invalid={form.formState.errors.items?.[index]?.name ? "true" : "false"} />;"
    `);
  });

  it('compiles computed text segment', () => {
    expect(
      compile(
        macroImport + "<input {...field(form, 'first-name')} required />;",
      ),
    ).toMatchInlineSnapshot(`
      "<input {...form.register('first-name', {
        required: true
      })} aria-invalid={form.formState.errors["first-name"] ? "true" : "false"} />;"
    `);
  });

  it('compiles dynamic identifier', () => {
    expect(compile(macroImport + '<input {...field(form, name)} required />;'))
      .toMatchInlineSnapshot(`
      "<input {...form.register(name, {
        required: true
      })} aria-invalid={form.getFieldState(name, form.formState).invalid ? "true" : "false"} />;"
    `);
  });

  it('compiles partial expression segment', () => {
    expect(
      compile(
        macroImport + '<input {...field(form, `item${index}`)} required />;',
      ),
    ).toMatchInlineSnapshot(`
      "<input {...form.register(\`item\${index}\`, {
        required: true
      })} aria-invalid={form.getFieldState(\`item\${index}\`, form.formState).invalid ? "true" : "false"} />;"
    `);
  });

  it('compiles component props', () => {
    expect(
      compile(macroImport + "<TextField {...field(form, 'a')} required />;"),
    ).toMatchInlineSnapshot(
      `"<TextField {...form.register('a')} aria-invalid={form.formState.errors.a ? "true" : "false"} required />;"`,
    );
  });

  it('compiles member component props', () => {
    expect(
      compile(macroImport + "<Form.Input {...field(form, 'a')} required />;"),
    ).toMatchInlineSnapshot(
      `"<Form.Input {...form.register('a')} aria-invalid={form.formState.errors.a ? "true" : "false"} required />;"`,
    );
  });

  it('compiles empty path segment', () => {
    expect(
      compile(
        macroImport + "<input {...field(form, 'user..name')} required />;",
      ),
    ).toMatchInlineSnapshot(`
      "<input {...form.register('user..name', {
        required: true
      })} aria-invalid={form.getFieldState('user..name', form.formState).invalid ? "true" : "false"} />;"
    `);
  });

  it('moves validation attributes and adds the field state', () => {
    expect(
      compile(`${macroImport}
        <input {...field(form, 'username')} required min="1" max={10}
          minLength="3" maxLength={8} pattern="[a-z]+" disabled />;`),
    ).toMatchInlineSnapshot(`
      "<input {...form.register('username', {
        required: true,
        min: "1",
        max: 10,
        minLength: 3,
        maxLength: 8
      })} aria-invalid={form.formState.errors.username ? "true" : "false"} pattern="[a-z]+" disabled />;"
    `);
  });

  it('resolves aliases, preserves other imports, and merges options first', () => {
    expect(
      compile(`import { field as bind, other } from 'react-hook-form/macro';
        <input {...bind(forms.current, names[index], options)} required={false}
          minLength="many" maxLength="5" aria-invalid={custom} />;`),
    ).toMatchInlineSnapshot(`
      "import { other } from 'react-hook-form/macro';
      <input {...forms.current.register(names[index], {
        ...options,
        required: false,
        minLength: "many",
        maxLength: 5
      })} aria-invalid={custom} />;"
    `);
  });

  it('passes only the name when no options exist', () => {
    expect(
      compile(`${macroImport}<input {...field(form, name)} />;`),
    ).toMatchInlineSnapshot(
      `"<input {...form.register(name)} aria-invalid={form.getFieldState(name, form.formState).invalid ? "true" : "false"} />;"`,
    );
  });

  it('spreads explicit options even without moved attributes', () => {
    expect(compile(`${macroImport}<input {...field(form, name, options)} />;`))
      .toMatchInlineSnapshot(`
      "<input {...form.register(name, {
        ...options
      })} aria-invalid={form.getFieldState(name, form.formState).invalid ? "true" : "false"} />;"
    `);
  });

  it('handles boolean attributes and preserves non-length strings', () => {
    expect(
      compile(`${macroImport}<input {...field(form, name)} min max minLength
        maxLength required="yes" />;`),
    ).toMatchInlineSnapshot(`
      "<input {...form.register(name, {
        min: true,
        max: true,
        minLength: true,
        maxLength: true,
        required: "yes"
      })} aria-invalid={form.getFieldState(name, form.formState).invalid ? "true" : "false"} />;"
    `);
  });

  it('leaves files without the import unchanged', () => {
    expect(
      compile(`<input {...field(form, name)} required />;`),
    ).toMatchInlineSnapshot(`"<input {...field(form, name)} required />;"`);
  });

  it('preserves side effect imports without a field binding', () => {
    expect(compile(`import 'react-hook-form/macro';`)).toBe(
      `import 'react-hook-form/macro';`,
    );
  });

  it('leaves shadowed bindings alone', () => {
    expect(
      compile(`${macroImport}
        function example(field) { return <input {...field(form, name)} required />; }
        <input {...field(form, name)} />;`),
    ).toMatchInlineSnapshot(`
      "function example(field) {
        return <input {...field(form, name)} required />;
      }
      <input {...form.register(name)} aria-invalid={form.getFieldState(name, form.formState).invalid ? "true" : "false"} />;"
    `);
  });

  it.each([
    'field(form, name);',
    'const alias = field;',
    '<input value={field(form, name)} />;',
    'const props = { ...field(form, name) };',
    '<input {...wrap(field(form, name))} />;',
    'field = replacement;',
  ])('rejects unsupported use: %s', (source) => {
    expect(() => compile(macroImport + source)).toThrow(
      'field must only be called in a JSX spread attribute.',
    );
  });

  it.each(['getForm()', 'getForm().current', 'forms[getIndex()]'])(
    'rejects calls in the form expression: %s',
    (form) => {
      expect(() =>
        compile(`${macroImport}<input {...field(${form}, name)} />;`),
      ).toThrow('put the value in a constant first');
    },
  );

  it.each(['{}', 'null'])('rejects invalid form expression: %s', (form) => {
    expect(() =>
      compile(`${macroImport}<input {...field(${form}, name)} />;`),
    ).toThrow('argument 1 must be an identifier or member expression');
  });

  it.each([
    'form',
    'form, ...names',
    'form, name, ...options',
    'form, name, {}, 1',
  ])('rejects invalid arguments: %s', (args) => {
    expect(() =>
      compile(`${macroImport}<input {...field(${args})} />;`),
    ).toThrow('field expects a form, a field name expression');
  });

  it('compiles a component whose empty required field blocks submission', async () => {
    const onSubmit = jest.fn();
    const code = transformSync(
      `${macroImport}
       function App() {
         const form = useForm();
         return <form onSubmit={form.handleSubmit(onSubmit)}>
           <input {...field(form, 'username')} required minLength={3} />
           <button>Submit</button>
         </form>;
       }`,
      {
        configFile: false,
        babelrc: false,
        plugins: [fieldPlugin],
        presets: [
          [
            nativeRequire('@babel/preset-react').default,
            { runtime: 'classic' },
          ],
        ],
      },
    )!.code!;
    const App = new Function(
      'React',
      'useForm',
      'onSubmit',
      `${code}; return App;`,
    )(React, useForm, onSubmit);

    render(<App />);
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'aria-invalid',
      'false',
    );
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() =>
      expect(screen.getByRole('textbox')).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ab' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });
    await waitFor(() =>
      expect(screen.getByRole('textbox')).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'abcd' },
    });
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ username: 'abcd' });
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'aria-invalid',
      'false',
    );
  });
});
