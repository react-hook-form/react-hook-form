import live from '../utils/live';

type RadioFieldResult = {
  isValid: boolean;
  value: number | string | null;
};

const defaultReturn: RadioFieldResult = {
  isValid: false,
  value: null,
};

export default (options?: HTMLInputElement[]): RadioFieldResult => {
  if (!Array.isArray(options)) {
    return defaultReturn;
  }

  const checked = options.filter(
    (option) => option && option.checked && !option.disabled,
  );
  // A removed radio stays checked, so prefer one that is still on the page
  const option = checked.filter(live).pop() || checked.pop();

  return option ? { isValid: true, value: option.value } : defaultReturn;
};
