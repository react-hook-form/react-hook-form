export default (options: HTMLInputElement[], value: unknown) =>
  options.every(
    (option) =>
      !!option.checked ===
      (option.type === 'radio'
        ? option.value === value
        : Array.isArray(value)
          ? value.includes(option.value)
          : !!value),
  );
