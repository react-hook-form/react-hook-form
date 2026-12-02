import updateUnmountedFieldNames from '../../logic/updateUnmountedFieldNames';
import type { FieldRefs } from '../../types';

const field = (name: string, mount: boolean) => ({
  _f: { name, mount, ref: {} },
});

describe('updateUnmountedFieldNames', () => {
  it('should name an unmounted field after its position', () => {
    const fields: FieldRefs[] = [
      {},
      { title: field('items.0.title', false) },
      { nested: [{ value: field('items.1.nested.0.value', false) }] },
    ];

    updateUnmountedFieldNames(fields as unknown as FieldRefs, 'items');

    expect(fields).toEqual([
      {},
      { title: field('items.1.title', false) },
      { nested: [{ value: field('items.2.nested.0.value', false) }] },
    ]);
  });

  it('should leave a mounted field for its next register call', () => {
    const fields: FieldRefs[] = [{}, { title: field('items.0.title', true) }];

    updateUnmountedFieldNames(fields as unknown as FieldRefs, 'items');

    expect(fields).toEqual([{}, { title: field('items.0.title', true) }]);
  });
});
