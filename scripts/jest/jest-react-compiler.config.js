/* eslint-disable @typescript-eslint/no-require-imports */
const config = require('./jest.config');

// Tests that still fail with React Compiler. Remove an entry once it passes.
const knownFailures = [
  'not corrupt parent state when remove is called with values prop',
  'FormProvider update a memoized consumer that only uses watch with the form prop',
  'FormProvider update a memoized consumer that only uses watch with the spread prop',
  'FormStateSubscribe return the latest values with async values',
  'formState isValid update valid when toggle Controller',
  'getFieldState with field name supplied when input is nested data type display error state',
  'getFieldState with field name supplied when input is primitive data type display error state',
  'register not programmatically set input file value with FileList',
  'remove not leave empty objects in watched values when removing from field array with values prop',
  'reset keep dirty array value after reset with keepDirtyValues',
  'reset keep mounted value after reset with keep dirty values',
  'reset reset to empty values in useWatch and watch when calling reset with empty object',
  'reset resets when a form control shadows the native reset method (iframe: false)',
  'reset resets when a form control shadows the native reset method (iframe: true)',
  'setValue only be able to update value of array which is not registered',
  'setValue only be able to update value of object which is not registered',
  'useController prevent value leakage and preserve previous field value when name changes',
  'useFieldArray with Activity should not bring back a removed row when hidden controlled rows reconnect after reset',
  'useForm update form values when values updates even with the same values',
  'useForm when shouldUnregister set to true keep validation during unmount',
  'useFormState return the latest values with async values',
  'useWatch fieldArray watch correct input update with single field array input',
  'watch flush additional render for shouldUnregister: true',
  'watch flush additional render when shouldUnregister is set on useForm with a formControl',
  'watch not be able to overwrite global watch state',
  'watch re-render a watched nested field when its parent object is set',
  'watch return undefined when input gets unregister',
  'DevTool should list fields registered and unregistered after mount',
  'React Compiler compatibility should refresh watch called in render',
  'React Compiler compatibility should refresh read methods called on the useForm return value',
  'React Compiler compatibility should refresh formState read from a spread copy of the useForm return value',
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
