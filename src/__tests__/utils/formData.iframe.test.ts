/** @jest-environment jsdom */

import { flatten } from '../../utils/flatten';
import { jsonToFormData } from '../../utils/formData';

it('preserves iframe files, blobs and file lists in parent FormData', () => {
  const frame = document.body.appendChild(document.createElement('iframe'));
  try {
    const realm = frame.contentWindow as Window & typeof globalThis;
    const input = realm.document.createElement('input');
    input.type = 'file';
    const file = new realm.File(['abc'], 'a.txt');
    expect(flatten({ files: input.files }).files).toBe(input.files);
    const data = jsonToFormData({
      upload: { file, blob: new realm.Blob(['ab']), files: input.files },
    });

    expect(data.get('upload.file')).toBe(file);
    expect((data.get('upload.blob') as Blob).size).toBe(2);
    expect(data.has('upload.files')).toBe(false);
  } finally {
    frame.remove();
  }
});

it('flattens objects with file-like properties without reading their tag', () => {
  const data = jsonToFormData({
    obj: {
      size: 1,
      slice: true,
      item: true,
      length: 0,
      get [Symbol.toStringTag]() {
        throw new Error('unexpected tag access');
      },
    },
  });

  expect(data.get('obj.size')).toBe('1');
  expect(data.get('obj.length')).toBe('0');
});
