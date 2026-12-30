import React from 'react';

import cloneObject from './utils/cloneObject';
import deepEqual from './utils/deepEqual';

export const cloneFormState = <T extends { defaultValues?: unknown }>({
  defaultValues,
  ...formState
}: T) => ({ ...cloneObject(formState), defaultValues }) as T;

export function useResyncOnReconnect<T>(
  getInitialValue?: () => T,
  clone: (value: T) => T = cloneObject,
) {
  const _connected = React.useRef(false);
  const _initialized = React.useRef(false);
  const _prevValue = React.useRef<T | undefined>(undefined);
  const _renderCount = React.useRef(0);

  _renderCount.current++;

  if (!_initialized.current && getInitialValue) {
    _initialized.current = true;
    _prevValue.current = clone(getInitialValue());
  }

  const resyncIfNeeded = React.useCallback(
    (
      enabled: boolean,
      getCurrentValue: () => T,
      setValue: (value: T) => void,
      distinguishArrays = false,
    ) => {
      if (
        enabled &&
        (_connected.current ||
          (_initialized.current && _renderCount.current > 1))
      ) {
        const currentValue = getCurrentValue();

        if (
          !deepEqual(_prevValue.current, currentValue, false, distinguishArrays)
        ) {
          setValue(currentValue);
        }
      }

      _connected.current = true;
    },
    [],
  );

  const snapshot = React.useCallback(
    (enabled: boolean, getCurrentValue: () => T) => {
      if (enabled) {
        _prevValue.current = clone(getCurrentValue());
      }
    },
    [clone],
  );

  return { resyncIfNeeded, snapshot };
}
