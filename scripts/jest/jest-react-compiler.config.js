/* eslint-disable @typescript-eslint/no-require-imports */
const config = require('./jest.config');

// Tests that still fail with React Compiler. Remove an entry once it passes.
const knownFailures = [
  'DevTool should list fields registered and unregistered after mount',
  'FormProvider expose resetDefaultValues from useFormContext',
  'FormProvider expose setValues from useFormContext',
  'FormProvider not do unnecessary rerenders by useFormContext',
  'FormProvider report errors correctly',
  'FormProvider report errors correctly with useFieldArray Controller',
  'update error state in FormProvider when setError is called in useEffect',
  'React Compiler compatibility should refresh read methods called on the useForm return value',
  'React Compiler compatibility should refresh formState read from a spread copy of the useForm return value',
  'remove drop dirty state for removed rows so a re-added row matching defaults is pristine',
  'useWatch fieldArray return shallow merged watch values',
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
