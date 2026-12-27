export default (select: HTMLSelectElement) =>
  [...select.selectedOptions]
    .filter(
      (option) => !option.disabled && !option.closest?.('optgroup[disabled]'),
    )
    .map(({ value }) => value);
