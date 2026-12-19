import { renderHook } from '@testing-library/react';

import { useController } from '../useController';
import { useFieldArray } from '../useFieldArray';
import { useFormState } from '../useFormState';
import { useWatch } from '../useWatch';

describe('missing control', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['useController', () => useController({ name: 'test' })],
    ['useFieldArray', () => useFieldArray({ name: 'test' })],
    ['useFormState', () => useFormState()],
    ['useWatch', () => useWatch({ name: 'test' })],
  ])('throw when %s has no control or FormProvider', (_, hook) => {
    expect(() => renderHook(hook)).toThrow('Missing control');
  });
});
