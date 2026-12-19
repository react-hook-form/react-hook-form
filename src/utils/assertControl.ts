export default (control: unknown) => {
  if (!control) {
    throw new Error('Missing control');
  }
};
