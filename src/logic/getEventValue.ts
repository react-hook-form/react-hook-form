import isCheckBoxInput from '../utils/isCheckBoxInput';
import isFileInput from '../utils/isFileInput';
import isMultipleSelect from '../utils/isMultipleSelect';
import isObject from '../utils/isObject';

import getMultipleSelectValue from './getMultipleSelectValue';

type Event = {
  target: HTMLInputElement;
};

export default (event: unknown) =>
  isObject(event) && isObject((event as Event).target)
    ? isCheckBoxInput((event as Event).target)
      ? (event as Event).target.checked
      : isFileInput((event as Event).target)
        ? (event as Event).target.files
        : isMultipleSelect((event as Event).target) &&
            (event as { target: HTMLSelectElement }).target.selectedOptions
          ? getMultipleSelectValue(
              (event as { target: HTMLSelectElement }).target,
            )
          : (event as Event).target.value
    : event;
