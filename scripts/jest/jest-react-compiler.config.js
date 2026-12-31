/* eslint-disable @typescript-eslint/no-require-imports */
const config = require('./jest.config');

// Tests that still fail with React Compiler. Remove an entry once it passes.
const knownFailures = [
  'FormProvider update a memoized consumer that only uses watch with the form prop',
  'FormProvider update a memoized consumer that only uses watch with the spread prop',
  'getFieldState with field name supplied when input is nested data type display error state',
  'getFieldState with field name supplied when input is primitive data type display error state',
  'React Compiler compatibility should refresh read methods called on the useForm return value',
  'React Compiler compatibility should refresh formState read from a spread copy of the useForm return value',
  'React Compiler compatibility should refresh formState read from a form passed as a prop',
];

const escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
  ...config,
  // Jest can't exclude tests by name, so skip them with a negative lookahead.
  testNamePattern: `^(?!(${knownFailures.map(escape).join('|')})$)`,
  projects: config.projects.map((project) => ({
    ...project,
    transform: {
      ...project.transform,
      '^.+\\.tsx?$': 'babel-jest',
    },
  })),
};
