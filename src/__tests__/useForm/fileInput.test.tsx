import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import type { UseFormReturn } from '../../types';
import { useForm } from '../../useForm';

type FormValues = { files: unknown };

const createFileList = (...files: File[]) => {
  const fileList = Object.create(FileList.prototype) as FileList;

  files.forEach((file, index) => {
    Object.defineProperty(fileList, index, { value: file, enumerable: true });
  });
  Object.defineProperty(fileList, 'length', { value: files.length });

  return fileList;
};

const file = new File(['a'], 'a.txt');

describe('file input with files from setValue', () => {
  let methods: UseFormReturn<FormValues>;
  const onValid = jest.fn();
  const onInvalid = jest.fn();

  const App = ({ defaultValue }: { defaultValue?: unknown }) => {
    methods = useForm<FormValues>({ defaultValues: { files: defaultValue } });
    methods.formState.isValid;

    return (
      <form
        onSubmit={methods.handleSubmit(
          (data) => onValid(data),
          (errors) => onInvalid(errors),
        )}
      >
        <input
          type="file"
          aria-label="files"
          {...methods.register('files', { required: true })}
        />
        <button>submit</button>
      </form>
    );
  };

  const submit = () =>
    act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

  beforeEach(() => {
    onValid.mockClear();
    onInvalid.mockClear();
  });

  it.each([
    ['a FileList', createFileList(file)],
    ['an array of files', [file]],
    ['a File', file],
  ])('should pass the required rule with %s', async (_, value) => {
    render(<App />);

    act(() => methods.setValue('files', value));
    await submit();

    expect(onInvalid).not.toHaveBeenCalled();
    expect(onValid.mock.calls[0][0].files).toEqual(value);
  });

  it.each([
    ['a FileList', createFileList(file)],
    ['an array of files', [file]],
    ['a File', file],
  ])('should keep %s when the input is blurred', async (_, value) => {
    render(<App />);

    act(() => methods.setValue('files', value));
    await act(async () => {
      fireEvent.blur(screen.getByLabelText('files'));
    });

    expect(methods.getValues('files')).toEqual(value);
    expect(methods.getFieldState('files').isTouched).toBe(true);
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an empty FileList', createFileList()],
    ['an empty array', []],
    ['an object without files', {}],
    ['an array with null', [null]],
    ['an array with an object', [{}]],
    ['an array with a file name', ['a.txt']],
    ['an array with a file and null', [file, null]],
  ])('should fail the required rule with %s', async (_, value) => {
    render(<App defaultValue={value} />);

    await submit();

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid.mock.calls[0][0].files.type).toBe('required');
  });

  it.each([
    ['an array of files', [file], true],
    ['an array with null', [null], false],
    ['an array with an object', [{}], false],
    ['an array with a file and null', [file, null], false],
  ])('should set isValid for %s from setValue', async (_, value, expected) => {
    render(<App />);

    await act(async () =>
      methods.setValue('files', value, { shouldValidate: true }),
    );

    expect(methods.formState.isValid).toBe(expected);
  });

  it.each([
    ['an object', {}],
    ['a number', 1],
    ['an array with an object', [{}]],
    ['an array with a file and an object', [file, {}]],
  ])('should not keep %s when the input is blurred', async (_, value) => {
    render(<App />);

    act(() => methods.setValue('files', value));
    await act(async () => {
      fireEvent.blur(screen.getByLabelText('files'));
    });

    expect(methods.getValues('files')).not.toEqual(value);
  });

  it('should fail the required rule after the files are removed', async () => {
    render(<App />);

    act(() => methods.setValue('files', createFileList(file)));
    fireEvent.change(screen.getByLabelText('files'), {
      target: { files: createFileList() },
    });
    await submit();

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid.mock.calls[0][0].files.type).toBe('required');
  });

  it('should use the files picked in the input after setValue', async () => {
    const picked = createFileList(new File(['b'], 'b.txt'));
    render(<App />);

    act(() => methods.setValue('files', createFileList(file)));
    fireEvent.change(screen.getByLabelText('files'), {
      target: { files: picked },
    });
    fireEvent.blur(screen.getByLabelText('files'));

    expect(methods.getValues('files')).toBe(picked);
  });
});
