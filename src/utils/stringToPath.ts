export default (input: string): string[] => {
  const result: string[] = [];
  const length = input.length;
  let start = 0;

  for (let i = 0; i < length; i++) {
    const code = input.charCodeAt(i);

    if (
      code === 46 ||
      code === 91 ||
      code === 93 ||
      code === 39 ||
      code === 34
    ) {
      if (i > start) {
        result.push(input.slice(start, i));
      }
      start = i + 1;
    }
  }

  if (length > start) {
    result.push(input.slice(start));
  }

  return result;
};
