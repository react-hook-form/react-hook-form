export default <T>(data: T[], indexA: number, indexB: number): void => {
  if (indexA === indexB) {
    return;
  }

  [data[indexA], data[indexB]] = [data[indexB], data[indexA]];
};
