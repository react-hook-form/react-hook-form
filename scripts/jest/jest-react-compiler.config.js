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
  'useController defaultValue without useForm defaultValues conditional Controller mounting should notify formState.defaultValues subscribers when a Controller mounts after the form is ready',
  'useFieldArray dirtyFields isolation revalidate dirty fields when dirty flag is not match field level dirty',
  'remove drop dirty state for removed rows so a re-added row matching defaults is pristine',
  'trigger only trigger render on targeted input',
  'useWatch fieldArray return shallow merged watch values',
  'useWatch fieldArray with shouldUnregister true watch correct input update with single field array input',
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
