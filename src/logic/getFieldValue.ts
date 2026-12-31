import type { Field, NativeFieldValue } from '../types';
import isCheckBox from '../utils/isCheckBoxInput';
import isFileInput from '../utils/isFileInput';
import isMultipleSelect from '../utils/isMultipleSelect';
import isRadioInput from '../utils/isRadioInput';

import getCheckboxValue from './getCheckboxValue';
import getFieldValueAs from './getFieldValueAs';
import getMultipleSelectValue from './getMultipleSelectValue';
import getRadioValue from './getRadioValue';

export default function getFieldValue(_f: Field['_f'], currentValue?: unknown) {
  const ref = _f.ref;

  if (isFileInput(ref)) {
    return ref.files;
  }

  if (isRadioInput(ref)) {
    return getRadioValue(_f.refs).value;
  }

  if (isMultipleSelect(ref)) {
    return getMultipleSelectValue(ref);
  }

  if (isCheckBox(ref)) {
    return getCheckboxValue(_f.refs, Array.isArray(currentValue)).value;
  }

  return getFieldValueAs(ref.value as NativeFieldValue, _f);
}
