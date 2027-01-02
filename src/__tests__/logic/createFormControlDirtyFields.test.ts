import { createFormControl } from '../../logic/createFormControl';

describe('createFormControl dirtyFields', () => {
  it('keep isDirty when an empty group was added after submission', () => {
    const form = createFormControl<{ groups: { members: string[] }[] }>({
      defaultValues: { groups: [] },
    });
    let isDirty: boolean | undefined;
    form.subscribe({
      formState: { isDirty: true },
      callback: (state) => {
        isDirty = state.isDirty;
      },
    });

    const submitted = form.getValues();
    form.setValue('groups', [{ members: [] }], { shouldDirty: true });
    expect(isDirty).toBe(true);

    form.resetDefaultValues(submitted);
    expect(form.getValues()).toEqual({ groups: [{ members: [] }] });
    expect(isDirty).toBe(true);

    form.resetDefaultValues(form.getValues());
    expect(isDirty).toBe(false);
  });

  it.each([{ a: 'x' }, { a: 'x', b: undefined }])(
    'keep an omitted undefined field clean when resetting %o',
    (defaultValues) => {
      const form = createFormControl<{ a: string; b?: string }>({
        defaultValues,
      });
      const callback = jest.fn();
      form.subscribe({
        formState: { isDirty: true, dirtyFields: true },
        callback,
      });
      if (!('b' in defaultValues)) {
        form.register('b');
      }
      expect(form.getValues()).toStrictEqual({ a: 'x', b: undefined });

      form.resetDefaultValues({ a: 'x' });

      expect(callback).toHaveBeenLastCalledWith(
        expect.objectContaining({ isDirty: false, dirtyFields: {} }),
      );
    },
  );

  it('keep an empty array clean when it has no default', () => {
    const form = createFormControl<{ groups?: { members: string[] }[] }>({});
    const callback = jest.fn();
    form.subscribe({ formState: { isDirty: true }, callback });
    form.setValue('groups', []);

    form.resetDefaultValues({});

    expect(callback).toHaveBeenLastCalledWith(
      expect.objectContaining({ isDirty: false }),
    );
  });

  it('track a removed group even when the saved values omit an undefined field', () => {
    const submitted = { groups: [{ members: [] }] };
    const form = createFormControl<{
      groups: { members: string[] }[];
      b?: string;
    }>({
      defaultValues: submitted,
    });
    const callback = jest.fn();
    form.subscribe({ formState: { isDirty: true }, callback });
    form.register('b');
    form.setValue('groups', [], { shouldDirty: true });

    form.resetDefaultValues(submitted);
    expect(callback).toHaveBeenLastCalledWith(
      expect.objectContaining({ isDirty: true }),
    );

    form.resetDefaultValues({ groups: [] });
    expect(callback).toHaveBeenLastCalledWith(
      expect.objectContaining({ isDirty: false }),
    );
  });

  it.each([
    { dirtyFields: true },
    { dirtyFields: true, isDirty: true },
    { isDirty: true },
  ])(
    'should not retroactively mark setValue without shouldDirty as dirty (%o)',
    async (formState) => {
      const { control, register, setValue, subscribe } = createFormControl<{
        firstName: string;
        lastName: string;
      }>({
        defaultValues: {
          firstName: '',
          lastName: '',
        },
      });

      subscribe({ formState, callback: jest.fn() });

      register('firstName');
      const lastName = register('lastName');

      setValue('firstName', 'Bill');

      expect(control._formState.dirtyFields).toEqual({});

      await lastName.onChange({
        type: 'change',
        target: { name: 'lastName', value: 'Smith' },
      });

      expect(control._formState.dirtyFields).toEqual({ lastName: true });
    },
  );

  describe('parent object and nested field dirty transitions', () => {
    type FormValues = { user: { name: string; age: number } };

    const setup = ({
      registerChildren,
      formState,
    }: {
      registerChildren: boolean;
      formState: Record<string, boolean>;
    }) => {
      const form = createFormControl<FormValues>({
        defaultValues: { user: { name: 'Bill', age: 20 } },
      });

      form.subscribe({ formState, callback: jest.fn() });

      if (registerChildren) {
        form.register('user.name');
        form.register('user.age');
      }

      return form;
    };

    describe.each([
      { registerChildren: true, formState: { dirtyFields: true } },
      {
        registerChildren: true,
        formState: { dirtyFields: true, isDirty: true },
      },
      { registerChildren: false, formState: { dirtyFields: true } },
      {
        registerChildren: false,
        formState: { dirtyFields: true, isDirty: true },
      },
    ])('%o', (options) => {
      it('clear nested dirty state when a child restores a parent update', () => {
        const { control, setValue } = setup(options);

        setValue(
          'user',
          { name: 'John', age: 20 },
          {
            shouldDirty: true,
          },
        );

        expect(control._formState.dirtyFields).toEqual({
          user: { name: true },
        });

        setValue('user.name', 'Bill', { shouldDirty: true });

        expect(control._formState.dirtyFields).toEqual({});
      });

      it('clear nested dirty state when a parent restores a child update', () => {
        const { control, setValue } = setup(options);

        setValue('user.name', 'John', { shouldDirty: true });

        expect(control._formState.dirtyFields).toEqual({
          user: { name: true },
        });

        setValue(
          'user',
          { name: 'Bill', age: 20 },
          {
            shouldDirty: true,
          },
        );

        expect(control._formState.dirtyFields).toEqual({});
      });

      it('keep sibling dirty state when a child restores part of a parent update', () => {
        const { control, setValue } = setup(options);

        setValue(
          'user',
          { name: 'John', age: 21 },
          {
            shouldDirty: true,
          },
        );

        expect(control._formState.dirtyFields).toEqual({
          user: { name: true, age: true },
        });

        setValue('user.name', 'Bill', { shouldDirty: true });

        expect(control._formState.dirtyFields).toEqual({
          user: { age: true },
        });
      });

      it('settle nested dirty state across child, parent, child updates', () => {
        const { control, setValue } = setup(options);

        setValue('user.name', 'John', { shouldDirty: true });
        setValue(
          'user',
          { name: 'John', age: 20 },
          {
            shouldDirty: true,
          },
        );

        expect(control._formState.dirtyFields).toEqual({
          user: { name: true },
        });

        setValue('user.name', 'Bill', { shouldDirty: true });

        expect(control._formState.dirtyFields).toEqual({});
      });
    });

    it('clear nested dirty state when a parent update restores a user edit', async () => {
      const { control, register, setValue } = setup({
        registerChildren: true,
        formState: { dirtyFields: true },
      });

      await register('user.name').onChange({
        type: 'change',
        target: { name: 'user.name', value: 'John' },
      });

      expect(control._formState.dirtyFields).toEqual({
        user: { name: true },
      });

      setValue(
        'user',
        { name: 'Bill', age: 20 },
        {
          shouldDirty: true,
        },
      );

      expect(control._formState.dirtyFields).toEqual({});
    });

    it('clear nested dirty state when a user edit restores a parent update', async () => {
      const { control, register, setValue } = setup({
        registerChildren: true,
        formState: { dirtyFields: true },
      });

      setValue(
        'user',
        { name: 'John', age: 20 },
        {
          shouldDirty: true,
        },
      );

      await register('user.name').onChange({
        type: 'change',
        target: { name: 'user.name', value: 'Bill' },
      });

      expect(control._formState.dirtyFields).toEqual({});
    });
  });

  describe('unregistered field whose default value is not a plain object', () => {
    it.each([
      [
        'File',
        new File(['a'], 'a.txt', { lastModified: 1 }),
        new File(['bb'], 'b.txt', { lastModified: 2 }),
      ],
      ['Blob', new Blob(['a']), new Blob(['bb'])],
    ])(
      'mark the field dirty as a whole when its default is a %s',
      (_, defaultValue, nextValue) => {
        const { control, getValues, setValue, subscribe } = createFormControl<{
          value: unknown;
        }>({
          defaultValues: { value: defaultValue },
        });

        subscribe({ formState: { dirtyFields: true }, callback: jest.fn() });

        setValue('value', nextValue, { shouldDirty: true });

        expect(control._formState.dirtyFields).toEqual({ value: true });
        expect(getValues(undefined, { dirtyFields: true })).toEqual({
          value: nextValue,
        });
      },
    );
  });
});
