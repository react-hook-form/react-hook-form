import { field } from '../macro';
import type { UseFormReturn } from '../types';

describe('field', () => {
  it('throws when the Babel plugin has not compiled the call', () => {
    expect(() => field({} as UseFormReturn, 'username')).toThrow(
      'Add the react-hook-form/babel plugin',
    );
  });
});
