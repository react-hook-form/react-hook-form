import getEventValue from '../../logic/getEventValue';

test('getEventValue return correct value', () => {
  expect(
    getEventValue({
      target: { checked: true, type: 'checkbox' },
    }),
  ).toEqual(true);
  expect(
    getEventValue({
      target: { checked: true, type: 'checkbox', value: 'test' },
    }),
  ).toEqual(true);
  expect(getEventValue({ target: { value: 'test' }, type: 'test' })).toEqual(
    'test',
  );
  expect(getEventValue({ data: 'test' })).toEqual({ data: 'test' });
  expect(getEventValue({ href: '/', target: '_blank' })).toEqual({
    href: '/',
    target: '_blank',
  });
  expect(getEventValue({ target: 10 })).toEqual({ target: 10 });
  expect(getEventValue({ target: ['a'] })).toEqual({ target: ['a'] });
  expect(getEventValue('test')).toEqual('test');
  expect(getEventValue(undefined)).toEqual(undefined);
  expect(getEventValue(null)).toEqual(null);
});

test('getEventValue return files for a file input target', () => {
  const files = [new File(['hello'], 'hello.png', { type: 'image/png' })];

  expect(
    getEventValue({
      target: { type: 'file', files, value: 'C:\\fakepath\\hello.png' },
    }),
  ).toEqual(files);

  expect(getEventValue({ target: { type: 'file', files: [] } })).toEqual([]);
});

test('getEventValue return the enabled selected options of a multiple select', () => {
  const select = document.createElement('select');
  select.multiple = true;
  select.innerHTML = `
    <option value="a" selected>a</option>
    <option value="b">b</option>
    <option value="c" selected disabled>c</option>
    <optgroup label="group" disabled>
      <option value="d" selected>d</option>
    </optgroup>
    <option value="e" selected>e</option>
  `;

  expect(getEventValue({ target: select })).toEqual(['a', 'e']);
});

test('getEventValue return the value of a multiple select target without selectedOptions', () => {
  expect(
    getEventValue({ target: { type: 'select-multiple', value: ['a', 'b'] } }),
  ).toEqual(['a', 'b']);
});
