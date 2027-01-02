import type React from 'react';

import {
  EVENTS,
  FORM_ERROR_TYPE,
  INPUT_VALIDATION_RULES,
  REGISTER_VALIDATION_RULES,
  ROOT_ERROR_TYPE,
  VALIDATION_MODE,
} from '../constants';
import type {
  BatchFieldArrayUpdate,
  ChangeHandler,
  Control,
  DeepPartial,
  DelayCallback,
  EventType,
  Field,
  FieldError,
  FieldErrors,
  FieldNamesMarkedBoolean,
  FieldPath,
  FieldPathError,
  FieldPathValue,
  FieldRefs,
  FieldValues,
  FormState,
  FormStateProxy,
  FromSubscribe,
  GetIsDirty,
  GetValuesConfig,
  InternalFieldName,
  Names,
  Path,
  ReadFormState,
  Ref,
  SetFieldValue,
  SetValueConfig,
  Subjects,
  SubmitErrorHandler,
  SubmitHandler,
  TriggerConfig,
  UseFormClearErrors,
  UseFormGetErrors,
  UseFormGetFieldState,
  UseFormGetValues,
  UseFormHandleSubmit,
  UseFormProps,
  UseFormRegister,
  UseFormReset,
  UseFormResetDefaultValues,
  UseFormResetField,
  UseFormReturn,
  UseFormSetError,
  UseFormSetFocus,
  UseFormSetValue,
  UseFormSetValues,
  UseFormSubscribe,
  UseFormTrigger,
  UseFormUnregister,
  UseFormWatch,
  ValidateFormEventType,
  WatchInternal,
  WatchObserver,
} from '../types';
import cloneObject from '../utils/cloneObject';
import compact from '../utils/compact';
import convertToArrayPayload from '../utils/convertToArrayPayload';
import createSubject from '../utils/createSubject';
import deepEqual from '../utils/deepEqual';
import extractFormValues from '../utils/extractFormValues';
import get from '../utils/get';
import has from '../utils/has';
import isBoolean from '../utils/isBoolean';
import isCheckBoxInput from '../utils/isCheckBoxInput';
import isDateObject from '../utils/isDateObject';
import isEdited from '../utils/isEdited';
import isEmptyObject from '../utils/isEmptyObject';
import isFileInput from '../utils/isFileInput';
import isFocusable from '../utils/isFocusable';
import isFunction from '../utils/isFunction';
import isHTMLElement from '../utils/isHTMLElement';
import isKey from '../utils/isKey';
import isMultipleSelect from '../utils/isMultipleSelect';
import isNullOrUndefined from '../utils/isNullOrUndefined';
import isObject from '../utils/isObject';
import isRadioInput from '../utils/isRadioInput';
import isRadioOrCheckbox from '../utils/isRadioOrCheckbox';
import isString from '../utils/isString';
import isTraversable from '../utils/isTraversable';
import isUndefined from '../utils/isUndefined';
import isWeb from '../utils/isWeb';
import live from '../utils/live';
import noop from '../utils/noop';
import set from '../utils/set';
import stringToPath from '../utils/stringToPath';
import unset from '../utils/unset';

import collectDirtyFieldNames from './collectDirtyFieldNames';
import createSelect from './createSelect';
import generateWatchOutput from './generateWatchOutput';
import getDirtyFields from './getDirtyFields';
import getEventValue from './getEventValue';
import getFieldArrayItemNames from './getFieldArrayItemNames';
import getFieldValue from './getFieldValue';
import getFieldValueAs from './getFieldValueAs';
import getResolverOptions from './getResolverOptions';
import getRuleValue from './getRuleValue';
import getValidationModes from './getValidationModes';
import hasPromiseValidation from './hasPromiseValidation';
import hasValidation from './hasValidation';
import isNameInFieldArray from './isNameInFieldArray';
import isWatched from './isWatched';
import iterateFieldsByAction from './iterateFieldsByAction';
import schemaErrorLookup from './schemaErrorLookup';
import shouldRenderFormState from './shouldRenderFormState';
import shouldSubscribeByName from './shouldSubscribeByName';
import skipValidation from './skipValidation';
import unsetEmptyArray from './unsetEmptyArray';
import updateFieldArrayRootError from './updateFieldArrayRootError';
import validateField from './validateField';

export const defaultOptions = {
  mode: VALIDATION_MODE.onSubmit,
  reValidateMode: VALIDATION_MODE.onChange,
  shouldFocusError: true,
} as const;

const withDefaultOptions = <T extends UseFormProps<any, any, any>>(
  options: T,
) => ({
  ...options,
  mode: options.mode ?? defaultOptions.mode,
  reValidateMode: options.reValidateMode ?? defaultOptions.reValidateMode,
  shouldFocusError: options.shouldFocusError ?? defaultOptions.shouldFocusError,
});

const replaceDirtyFieldsInPlace = (
  dirtyFields: Record<string, unknown>,
  nextDirtyFields: Record<string, unknown>,
) => {
  for (const key in dirtyFields) {
    delete dirtyFields[key];
  }

  Object.assign(dirtyFields, nextDirtyFields);
};

const getFocusableRef = (fieldReference?: Field['_f']) =>
  fieldReference?.refs
    ? fieldReference.refs.find(isFocusable)
    : fieldReference?.ref;

export const DEFAULT_FORM_STATE = {
  submitCount: 0,
  isDirty: false,
  isReady: false,
  isValidating: false,
  isSubmitted: false,
  isSubmitting: false,
  isSubmitSuccessful: false,
  isValid: false,
  touchedFields: {},
  dirtyFields: {},
  validatingFields: {},
};

export function createFormControl<
  TFieldValues extends FieldValues = FieldValues,
  TContext = any,
  TTransformedValues = TFieldValues,
>(
  props: UseFormProps<TFieldValues, TContext, TTransformedValues> = {},
): Omit<
  UseFormReturn<TFieldValues, TContext, TTransformedValues>,
  'formState'
> & {
  formControl: Omit<
    UseFormReturn<TFieldValues, TContext, TTransformedValues>,
    'formState'
  >;
} {
  let _options = withDefaultOptions(props);
  let _formState: FormState<TFieldValues> & {
    values?: TFieldValues;
    name?: string;
    type?: EventType;
  } = {
    ...cloneObject(DEFAULT_FORM_STATE),
    isLoading: isFunction(_options.defaultValues),
    errors: cloneObject(_options.errors) || {},
    disabled: _options.disabled || false,
  };
  let _fields: FieldRefs = {};
  let _defaultValues =
    cloneObject([_options.defaultValues, _options.values].find(isObject)) || {};
  let _formValues = _options.shouldUnregister
    ? ({} as TFieldValues)
    : (cloneObject(_defaultValues) as TFieldValues);
  let _state = {
    action: false,
    actionArrayLengths: new Map<InternalFieldName, number>(),
    fieldArrayOwners: new Map<InternalFieldName, object>(),
    fieldArrayTriggers: new Map<InternalFieldName, () => void>(),
    fieldArrayVersion: 0,
    mount: false,
    watch: false,
    keepIsValid: false,
  };
  let _dirtyFieldsStale = false;
  let _names: Names = {
    mount: new Set(),
    disabled: new Set(),
    unMount: new Set(),
    array: new Set(),
    watch: new Set(),
    registerName: new Set(),
  };
  const delayErrorCallbacks: Partial<Record<InternalFieldName, DelayCallback>> =
    {};
  const timers: Partial<Record<InternalFieldName, number>> = {};
  const _valuesSubscribers = new Set<{
    name?: InternalFieldName | readonly InternalFieldName[];
    exact?: boolean;
  }>();
  let _validationModeBeforeSubmit = getValidationModes(_options.mode);
  let _validationModeAfterSubmit = getValidationModes(_options.reValidateMode);
  const defaultProxyFormState: ReadFormState = {
    isDirty: false,
    dirtyFields: false,
    validatingFields: false,
    touchedFields: false,
    isValidating: false,
    isValid: false,
    errors: false,
  };
  const _proxyFormState: ReadFormState = {
    ...defaultProxyFormState,
  };
  const _proxySubscribeFormState: Partial<Record<keyof ReadFormState, number>> =
    {};
  const _isTracked = (...keys: (keyof FormStateProxy)[]) =>
    keys.some((key) => _proxyFormState[key] || _proxySubscribeFormState[key]);
  const _hasValuesSubscriber = (name?: InternalFieldName) => {
    for (const subscriber of _valuesSubscribers) {
      if (shouldSubscribeByName(subscriber.name, name, subscriber.exact)) {
        return true;
      }
    }

    return false;
  };
  const _subjects: Subjects<TFieldValues> = {
    array: createSubject(),
    state: createSubject(),
  };

  const _versions = {
    isValid: 0,
    form: 0,
    fullForm: 0,
    reset: 0,
    fields: 0,
  };
  let _activeSubmitCount = 0;
  let _submitEpoch = 0;
  let _errorsClearedVersion = 0;
  type FieldVersion = {
    id: number;
    native?: number;
    message?: string;
  };
  let _fieldVersions: Record<InternalFieldName, FieldVersion> = {};
  let _pendingDefaultValues: { cancelled: boolean } | undefined;

  let shouldDisplayAllAssociatedErrors =
    _options.criteriaMode === VALIDATION_MODE.all;

  const debounce =
    <T extends Function>(name: InternalFieldName, callback: T) =>
    (wait: number) => {
      clearTimeout(timers[name]);
      timers[name] = setTimeout(callback, wait);
    };

  const cancelDelayedError = (name: InternalFieldName) => {
    clearTimeout(timers[name]);
    delete timers[name];
    delete delayErrorCallbacks[name];
  };

  const cancelDelayedErrorTree = (name: InternalFieldName) => {
    cancelDelayedError(name);

    const prefix = `${name}.`;

    for (const key of Object.keys(delayErrorCallbacks)) {
      key.startsWith(prefix) && cancelDelayedError(key);
    }
  };

  const _setValid = async (shouldUpdateValid?: boolean) => {
    if (_state.keepIsValid) {
      return;
    }
    if (!_options.disabled && (_isTracked('isValid') || shouldUpdateValid)) {
      const callId = ++_versions.isValid;
      const resetVersion = _versions.reset;
      let isValid: boolean;
      if (_options.resolver) {
        isValid = isEmptyObject((await _runSchema(undefined, true)).errors);
        callId === _versions.isValid && _updateIsValidating();
      } else {
        isValid = await executeBuiltInValidation({
          fields: _fields,
          onlyCheckValid: true,
          eventType: EVENTS.VALID,
        });
      }
      if (callId !== _versions.isValid) {
        return;
      }
      if (resetVersion !== _versions.reset) {
        return _setValid(shouldUpdateValid);
      }
      if (isValid !== _formState.isValid) {
        _subjects.state.next({
          isValid,
        });
      }
    }
  };

  const _updateValidatingFields = (
    names: Iterable<string>,
    isValidating?: boolean,
  ) => {
    const fieldNames = [...names];

    if (
      !fieldNames.some(
        (name) =>
          name &&
          (isValidating
            ? get(_formState.validatingFields, name) !== true
            : has(_formState.validatingFields, name)),
      )
    ) {
      return;
    }

    const validatingFields = cloneObject(_formState.validatingFields);

    for (const name of fieldNames) {
      if (name) {
        isValidating
          ? set(validatingFields, name, true)
          : unset(validatingFields, name);
      }
    }

    if (!deepEqual(_formState.validatingFields, validatingFields)) {
      _formState.validatingFields = validatingFields;
    }
  };

  const _isStale = (name: string, callId: number) =>
    _fieldVersions[name]?.id > callId;

  // A newer check supersedes earlier native writes, not an in-flight submit.
  const versionOf = (name: InternalFieldName) =>
    (_fieldVersions[name] ||= { id: 0 });

  const beginValidation = (names: InternalFieldName[]) => {
    if (_options.shouldUseNativeValidation && !_options.resolver) {
      ++_versions.fields;
      for (const name of names) {
        if (_names.mount.has(name)) {
          const entry = versionOf(name);
          entry.native = _versions.fields;
          entry.message = undefined;
        }
      }
    }
    return _versions.fields;
  };

  const nativeGuard = (name: InternalFieldName, version: number) => {
    if (!_options.shouldUseNativeValidation) return;
    const entry = versionOf(name);
    if ((entry.native || entry.id) > version) return () => false;

    entry.native = version;
    entry.message = get(_formState.errors, `${name}.message`, '');
    return () => {
      if (entry.native !== version) return false;
      entry.message = undefined;
      return (
        _fieldVersions[name] === entry && !!get(_fields, `${name}._f.mount`)
      );
    };
  };

  const _namesNotStale = (names: string[], callId: number) =>
    names.filter((name) => !_isStale(name, callId));

  const _notifyIsValidating = () =>
    _subjects.state.next({
      validatingFields: _formState.validatingFields,
      isValidating: !isEmptyObject(_formState.validatingFields),
    });

  const _updateIsValidating = (names?: string[], isValidating?: boolean) => {
    if (
      (!_options.disabled || !isValidating) &&
      _isTracked('isValidating', 'validatingFields')
    ) {
      _updateValidatingFields(names || _names.mount, isValidating);

      _notifyIsValidating();
    }
  };

  const _getNextDirtyFields = () => {
    const nextDirtyFields = getDirtyFields(
      _defaultValues,
      _formValues,
      undefined,
      _fields,
      _names.array,
    );

    for (const name of _options.shouldUnregister
      ? collectDirtyFieldNames(nextDirtyFields, nextDirtyFields)
      : _names.mount) {
      isUndefined(
        get(get(_fields, name) ? _defaultValues : _formValues, name),
      ) &&
        !_names.array.has(name) &&
        !isNameInFieldArray(_names.array, name) &&
        !get(_formState.dirtyFields, name) &&
        unset(nextDirtyFields, name);
    }

    return nextDirtyFields as typeof _formState.dirtyFields;
  };

  const _updateDirtyFields = () => {
    _formState.dirtyFields = _getNextDirtyFields();
  };

  const _bumpFieldArrayVersion = (name: InternalFieldName) => {
    for (const arrayName of _names.array) {
      if (name.startsWith(`${arrayName}.`)) {
        _state.fieldArrayVersion++;
        return;
      }
    }
  };

  const _isPendingRow = (name: InternalFieldName) =>
    [..._state.fieldArrayTriggers.keys()].some((arrayName) =>
      name.startsWith(`${arrayName}.`),
    );

  const _validatePendingRows = (name: InternalFieldName) => {
    for (const [arrayName, validate] of _state.fieldArrayTriggers) {
      if (name === arrayName || name.startsWith(`${arrayName}.`)) {
        _state.fieldArrayTriggers.set(arrayName, noop);
        validate();
      }
    }
  };

  const _setFieldArray: BatchFieldArrayUpdate = (
    name,
    values = [],
    method,
    args,
    shouldSetValues = true,
    shouldUpdateFieldsAndState = true,
  ) => {
    _validatePendingRows(name);

    if (args && method && !_options.disabled) {
      _state.action = true;
      _state.keepIsValid = false;
      const field: FieldRefs | undefined = get(_fields, name);
      const rootField = field && field._f;
      const fields = rootField ? Object.assign([], field) : field;
      if (!_state.actionArrayLengths.has(name)) {
        _state.actionArrayLengths.set(
          name,
          Array.isArray(fields) ? fields.length : 0,
        );
      }
      if (shouldUpdateFieldsAndState && Array.isArray(fields)) {
        const fieldValues = method(fields, args.argA, args.argB) || fields;
        rootField
          ? set(_fields, name, { ...fieldValues, _f: rootField })
          : shouldSetValues && set(_fields, name, fieldValues);
      }

      const fieldArrayErrors:
        | (FieldError[] & { root?: FieldError })
        | undefined = get(_formState.errors, name);
      if (shouldUpdateFieldsAndState && Array.isArray(fieldArrayErrors)) {
        const rootError = fieldArrayErrors.root;
        const errors =
          method(fieldArrayErrors, args.argA, args.argB) || fieldArrayErrors;

        if (rootError) {
          errors.root = rootError;
        }

        shouldSetValues && set(_formState.errors, name, errors);
        unsetEmptyArray(_formState.errors, name);
        _formState.errors = { ..._formState.errors };
      }

      const touchedFieldsArray = get(_formState.touchedFields, name);
      const shouldUpdateTouchedFields =
        shouldUpdateFieldsAndState && Array.isArray(touchedFieldsArray);
      if (shouldUpdateTouchedFields) {
        const touchedFields = method(touchedFieldsArray, args.argA, args.argB);
        shouldSetValues && set(_formState.touchedFields, name, touchedFields);
      }

      const dirtyFieldsArray = get(_formState.dirtyFields, name);
      if (shouldUpdateFieldsAndState && Array.isArray(dirtyFieldsArray)) {
        const dirtyFields =
          method(dirtyFieldsArray, args.argA, args.argB) || dirtyFieldsArray;

        shouldSetValues && set(_formState.dirtyFields, name, dirtyFields);
      }

      if (_isTracked('dirtyFields')) {
        _updateDirtyFields();
      } else {
        _dirtyFieldsStale = true;
      }

      _subjects.state.next({
        name,
        isDirty: _getDirty(name, values),
        dirtyFields: _formState.dirtyFields,
        ...(shouldUpdateTouchedFields && {
          touchedFields: _formState.touchedFields,
        }),
        errors: _formState.errors,
        isValid: _formState.isValid,
      });
    } else {
      set(_formValues, name, values);
    }
  };

  const updateErrors = (name: InternalFieldName, error: FieldError) => {
    cancelDelayedError(name);
    set(_formState.errors, name, error);
    _formState.errors = { ..._formState.errors };
    _subjects.state.next({
      errors: _formState.errors,
    });
  };

  const _setErrors = (errors: FieldErrors<TFieldValues>) => {
    Object.keys(delayErrorCallbacks).forEach(cancelDelayedError);
    const hasErrors = !isEmptyObject(errors);
    _formState.errors = cloneObject(errors);
    _subjects.state.next({
      errors: _formState.errors,
      ...(hasErrors ? { isValid: false } : {}),
    });
    !hasErrors && _state.mount && _setValid();
  };

  const toPath = (name: InternalFieldName) =>
    isKey(name) ? [name] : stringToPath(name);

  const hasExplicitNullIntermediate = (name: InternalFieldName) => {
    const segments = toPath(name);
    let formValues = _formValues;
    let defaultValues = _defaultValues;

    for (let i = 0; i < segments.length - 1; i++) {
      const key = segments[i];

      formValues = isNullOrUndefined(formValues) ? formValues : formValues[key];

      defaultValues = isNullOrUndefined(defaultValues)
        ? defaultValues
        : defaultValues[key as keyof typeof defaultValues];

      if (formValues === null && defaultValues !== null) {
        return true;
      }
    }

    return false;
  };

  const isStaleArrayField = (name: InternalFieldName): boolean => {
    if (!_state.actionArrayLengths.size) {
      return false;
    }

    const segments = toPath(name);
    let node: unknown = _formValues;
    let path = '';
    let ownerDepth = -1;
    let ownerPreActionLength = 0;

    for (let i = 0; i < segments.length; i++) {
      if (isNullOrUndefined(node)) {
        return false;
      }

      const key = segments[i];
      path = path ? `${path}.${key}` : key;

      if (Array.isArray(node) && +key >= node.length) {
        return ownerDepth === -1
          ? false
          : i === ownerDepth
            ? +key < ownerPreActionLength
            : true;
      }

      if (_state.actionArrayLengths.has(path)) {
        ownerDepth = i + 1;
        ownerPreActionLength = _state.actionArrayLengths.get(path)!;
      }

      node = (node as Record<string, unknown>)[key];

      if (
        isUndefined(node) &&
        ownerDepth !== -1 &&
        i > ownerDepth &&
        +segments[ownerDepth] < ownerPreActionLength
      ) {
        return true;
      }
    }

    return false;
  };

  const isPastArrayEnd = (name: InternalFieldName): boolean => {
    let node: unknown = _formValues;

    for (const key of toPath(name)) {
      if (Array.isArray(node) && +key >= node.length) {
        return true;
      }
      node = node && (node as Record<string, unknown>)[key];
    }

    return false;
  };

  const updateValidAndValue = (
    name: InternalFieldName,
    shouldSkipSetValueAs: boolean,
    value?: unknown,
    ref?: Ref,
  ) => {
    const field: Field = get(_fields, name);

    if (field) {
      if (hasExplicitNullIntermediate(name) || isStaleArrayField(name)) {
        return;
      }

      const wasUnsetInFormValues = isUndefined(get(_formValues, name));
      const defaultValue: SetFieldValue<TFieldValues> = get(
        _formValues,
        name,
        wasUnsetInFormValues && isUndefined(value)
          ? cloneObject(get(_defaultValues, name))
          : value,
      );

      const isEditedBeforeReady = !!ref && !_formState.isReady && isEdited(ref);

      if (
        isUndefined(defaultValue) ||
        (ref && (ref as HTMLInputElement).defaultChecked) ||
        isEditedBeforeReady ||
        shouldSkipSetValueAs
      ) {
        const fieldValue = shouldSkipSetValueAs
          ? defaultValue
          : getFieldValue(field._f, defaultValue);

        if (!isUndefined(fieldValue) || !isPastArrayEnd(name)) {
          if (
            _isTracked('dirtyFields') &&
            !deepEqual(get(_formValues, name), fieldValue)
          ) {
            _dirtyFieldsStale = true;
          }

          set(_formValues, name, fieldValue);

          if (isEditedBeforeReady) {
            updateTouchAndDirty(name, fieldValue);
          }
        }
      } else {
        setFieldValue(
          name,
          defaultValue,
          {},
          false,
          false,
          false,
          defaultValue,
        );
      }

      if (_state.mount && !_state.action) {
        if (
          _options.resolver &&
          _isTracked('isValidating', 'validatingFields')
        ) {
          Promise.resolve().then(() => _setValid());
        } else {
          _setValid();
        }

        if (
          wasUnsetInFormValues &&
          _formState.isDirty &&
          _isTracked('isDirty')
        ) {
          const isDirty = _getDirty();
          if (!isDirty) {
            _formState.isDirty = false;
            Promise.resolve().then(() =>
              _subjects.state.next({ ..._formState }),
            );
          }
        }

        if (
          _options.shouldUnregister &&
          wasUnsetInFormValues &&
          !isUndefined(get(_formValues, name)) &&
          (isWatched(name, _names) || _hasValuesSubscriber(name))
        ) {
          _state.watch = true;
        }
      }
    }
  };

  const updateTouchAndDirty = (
    name: InternalFieldName,
    fieldValue: unknown,
    isBlurEvent?: boolean,
    shouldDirty?: boolean,
    shouldRender?: boolean,
  ): Partial<
    Pick<FormState<TFieldValues>, 'dirtyFields' | 'isDirty' | 'touchedFields'>
  > => {
    let shouldUpdateField = false;
    const output: Partial<FormState<TFieldValues>> & { name: string } = {
      name,
    };

    if (!_options.disabled || shouldDirty === true) {
      if (!isBlurEvent || shouldDirty) {
        const isCurrentFieldPristine = deepEqual(
          get(_defaultValues, name),
          fieldValue,
          { loose: true },
        );

        if (_isTracked('isDirty')) {
          const isPreviousDirty = _formState.isDirty;

          _formState.isDirty = output.isDirty =
            !isCurrentFieldPristine || _getDirty();
          shouldUpdateField = isPreviousDirty !== output.isDirty;
        }

        const previousDirty = get(_formState.dirtyFields, name);
        let dirtyFieldsChanged = !!previousDirty;

        if (isCurrentFieldPristine) {
          unset(_formState.dirtyFields, name);
        } else {
          const defaultFieldValue = get(_defaultValues, name);
          const field: FieldRefs | undefined = get(_fields, name);
          const dirtyValue =
            (!(field && field._f) || _names.array.has(name)) &&
            isTraversable(defaultFieldValue)
              ? getDirtyFields(
                  defaultFieldValue,
                  fieldValue,
                  undefined,
                  field,
                  _names.array,
                )
              : true;

          dirtyFieldsChanged = !deepEqual(previousDirty, dirtyValue, {
            loose: true,
          });
          set(_formState.dirtyFields, name, dirtyValue);
        }

        if (
          _dirtyFieldsStale ||
          (isCurrentFieldPristine &&
            (_isTracked('isDirty') ? _formState.isDirty : _getDirty()))
        ) {
          _dirtyFieldsStale = false;

          const nextDirtyFields = _getNextDirtyFields();

          if (
            !deepEqual(_formState.dirtyFields, nextDirtyFields, {
              loose: true,
            })
          ) {
            dirtyFieldsChanged = true;
            output.name = stringToPath(name)[0];
            replaceDirtyFieldsInPlace(_formState.dirtyFields, nextDirtyFields);
          }
        }

        output.dirtyFields = _formState.dirtyFields;
        shouldUpdateField =
          shouldUpdateField ||
          (_isTracked('dirtyFields') && dirtyFieldsChanged);
      }

      if (isBlurEvent) {
        const isPreviousFieldTouched = has(_formState.touchedFields, name)
          ? get(_formState.touchedFields, name)
          : undefined;

        if (!isPreviousFieldTouched) {
          set(_formState.touchedFields, name, isBlurEvent);
          output.touchedFields = _formState.touchedFields;
          shouldUpdateField =
            shouldUpdateField ||
            (_isTracked('touchedFields') &&
              isPreviousFieldTouched !== isBlurEvent);
        }
      }

      shouldUpdateField && shouldRender && _subjects.state.next(output);
    }

    return shouldUpdateField ? output : {};
  };

  const shouldRenderByError = (
    name: InternalFieldName,
    isValid?: boolean,
    error?: FieldError,
    fieldState?: {
      dirty?: FieldNamesMarkedBoolean<TFieldValues>;
      isDirty?: boolean;
      touched?: FieldNamesMarkedBoolean<TFieldValues>;
    },
  ) => {
    const previousFieldError = get(_formState.errors, name);
    const shouldUpdateValid =
      _isTracked('isValid') &&
      isBoolean(isValid) &&
      _formState.isValid !== isValid;

    if (_options.delayError && error) {
      delayErrorCallbacks[name] = debounce(name, () =>
        updateErrors(name, error),
      );
      delayErrorCallbacks[name](_options.delayError);
    } else {
      cancelDelayedError(name);
      error
        ? set(_formState.errors, name, error)
        : unset(_formState.errors, name);
      _formState.errors = { ..._formState.errors };
    }

    if (
      (error
        ? !deepEqual(previousFieldError, error, { noRef: true })
        : previousFieldError) ||
      !isEmptyObject(fieldState) ||
      shouldUpdateValid
    ) {
      const updatedFormState = {
        ...fieldState,
        ...(shouldUpdateValid && isBoolean(isValid) ? { isValid } : {}),
        errors: _formState.errors,
        name,
      };

      _subjects.state.next(updatedFormState);
    }
  };

  const _runSchema = async (
    name?: InternalFieldName[],
    onlyCheckValid?: boolean,
  ) => {
    _updateIsValidating(name, true);
    const names =
      name && name.some((fieldName) => _names.array.has(fieldName))
        ? new Set(
            [
              ...name,
              ...[..._names.mount].filter(
                (fieldName) =>
                  get(_fields, fieldName) &&
                  name.some(
                    (arrayName) =>
                      _names.array.has(arrayName) &&
                      fieldName.startsWith(`${arrayName}.`),
                  ),
              ),
            ].sort(),
          )
        : name || _names.mount;

    return await _options.resolver!(
      _formValues,
      _options.context,
      getResolverOptions(
        names,
        _fields,
        _options.criteriaMode,
        _options.shouldUseNativeValidation && !onlyCheckValid,
      ),
    );
  };

  const executeSchemaAndUpdateState = async (names?: InternalFieldName[]) => {
    const resetVersion = _versions.reset;
    const fieldVersion = _versions.fields;
    const registeredNames = new Set(
      (names || []).filter((name) => get(_fields, name)),
    );
    const { errors } = await _runSchema(names);

    if (resetVersion !== _versions.reset) {
      return errors;
    }

    _updateIsValidating(
      _namesNotStale(names || [..._names.mount], fieldVersion),
    );

    if (names) {
      for (const name of names) {
        const field = get(_fields, name);
        if (
          (!field && registeredNames.has(name)) ||
          _isStale(name, fieldVersion)
        ) {
          unset(errors, name);
          continue;
        }

        const error: FieldError | undefined = get(errors, name);
        cancelDelayedErrorTree(name);
        const isFieldArrayRootError =
          _names.array.has(name) &&
          isObject(error) &&
          !Object.keys(error).some((key) => !Number.isNaN(Number(key)));
        const hasNestedFields =
          isObject(field) && Object.keys(field).some((key) => key !== '_f');

        isFieldArrayRootError && set(_formState.errors, name, []);
        isFieldArrayRootError
          ? updateFieldArrayRootError(
              _formState.errors,
              { [name]: error } as Partial<Record<string, FieldError>>,
              name,
            )
          : (error && (error.type || error.message)) ||
              Array.isArray(error) ||
              (isObject(error) &&
                (hasNestedFields ||
                  _names.array.has(name) ||
                  isObject(get(_formValues, name))))
            ? set(_formState.errors, name, error)
            : unset(_formState.errors, name);
      }
      _formState.errors = { ..._formState.errors };
    } else {
      Object.keys(delayErrorCallbacks).forEach(cancelDelayedError);
      for (const name of _names.mount) {
        if (_isStale(name, fieldVersion)) {
          const error = get(_formState.errors, name);
          error ? set(errors, name, error) : unset(errors, name);
        }
      }
      _formState.errors = errors;
    }

    return errors;
  };

  const validateForm = async ({
    name,
    eventType,
    onlyCheckValid,
  }: {
    name: FieldPath<TFieldValues> | FieldPath<TFieldValues>[] | undefined;
    eventType: ValidateFormEventType;
    onlyCheckValid?: boolean;
  }) => {
    if (_options.validate) {
      const resetVersion = _versions.reset;
      const version = ++_versions.form;
      if (!onlyCheckValid) {
        _versions.fullForm = version;
      }
      const result = await _options.validate({
        formValues: _formValues,
        formState: _formState,
        name,
        eventType,
      });

      if (
        resetVersion !== _versions.reset ||
        (eventType !== EVENTS.SUBMIT &&
          version !== (onlyCheckValid ? _versions.form : _versions.fullForm))
      ) {
        return true;
      }

      if (
        onlyCheckValid &&
        (isObject(result)
          ? Object.values(result).some(Boolean)
          : isString(result) || !result)
      ) {
        return false;
      }

      if (isObject(result)) {
        let isValid = true;

        clearErrors(FORM_ERROR_TYPE);

        for (const key in result) {
          const error = result[key];

          if (error) {
            isValid = false;
            setError(`${FORM_ERROR_TYPE}.${key}`, {
              message: isString(error.message) ? error.message : '',
              type: error.type || INPUT_VALIDATION_RULES.validate,
            });
          }
        }

        return isValid;
      } else if (isString(result) || !result) {
        clearErrors(FORM_ERROR_TYPE);
        setError(FORM_ERROR_TYPE, {
          message: result || '',
          type: INPUT_VALIDATION_RULES.validate,
        });

        return false;
      } else {
        clearErrors(FORM_ERROR_TYPE);

        return true;
      }
    }

    return true;
  };

  const executeBuiltInValidation = async ({
    fields,
    onlyCheckValid,
    name,
    eventType,
    context = {
      valid: true,
      runRootValidation: false,
      fieldVersion: _versions.fields,
    },
  }: {
    fields: FieldRefs;
    onlyCheckValid?: boolean;
    name?: FieldPath<TFieldValues> | FieldPath<TFieldValues>[];
    eventType: ValidateFormEventType;
    context?: {
      valid: boolean;
      runRootValidation?: boolean;
      fieldVersion: number;
      hasNativeError?: boolean;
    };
  }) => {
    const resetVersion = _versions.reset;
    const validVersion = _versions.isValid;
    if (_options.validate && !context.runRootValidation) {
      context.runRootValidation = true;
      const result = await validateForm({
        name,
        eventType,
        onlyCheckValid,
      });

      if (!result) {
        context.valid = false;

        if (onlyCheckValid) {
          return context.valid;
        }
      }

      if (resetVersion !== _versions.reset) {
        return context.valid;
      }
    }

    for (const name in fields) {
      if (onlyCheckValid && validVersion !== _versions.isValid) {
        break;
      }

      const field = fields[name];

      if (field) {
        const { _f, ...fieldValue } = field as Field;

        const fieldVersion =
          eventType === EVENTS.TRIGGER
            ? context.fieldVersion
            : _versions.fields;

        if (_f && !_isStale(_f.name, fieldVersion)) {
          const isFieldArrayRoot = _names.array.has(_f.name);
          const isPromiseFunction = hasPromiseValidation(_f);
          const shouldTrackIsValidatingState = _isTracked(
            'isValidating',
            'validatingFields',
          );

          if (isPromiseFunction && shouldTrackIsValidatingState) {
            _updateIsValidating([_f.name], true);
          }

          const current =
            eventType === EVENTS.TRIGGER && nativeGuard(_f.name, fieldVersion);
          if (eventType === EVENTS.SUBMIT) {
            beginValidation([_f.name]);
          }
          const fieldError = await validateField(
            _isPendingRow(_f.name)
              ? { _f: { ..._f, _c: true } }
              : (field as Field),
            _names.disabled,
            _formValues,
            shouldDisplayAllAssociatedErrors,
            current || (_options.shouldUseNativeValidation && !onlyCheckValid),
            isFieldArrayRoot,
          );

          if (resetVersion !== _versions.reset) {
            return context.valid;
          }

          if (isPromiseFunction && shouldTrackIsValidatingState) {
            _updateIsValidating(_namesNotStale([_f.name], fieldVersion));
          }

          if (!get(_fields, _f.name) || _isStale(_f.name, fieldVersion)) {
            continue;
          }

          if (fieldError[_f.name]) {
            context.valid = false;

            if (onlyCheckValid) {
              break;
            }
          }

          if (!onlyCheckValid && (!current || current())) {
            cancelDelayedError(_f.name);
            get(fieldError, _f.name)
              ? isFieldArrayRoot
                ? updateFieldArrayRootError(
                    _formState.errors,
                    fieldError,
                    _f.name,
                  )
                : set(_formState.errors, _f.name, fieldError[_f.name])
              : unset(_formState.errors, _f.name);

            if (_options.shouldUseNativeValidation && fieldError[_f.name]) {
              context.hasNativeError = true;
              break;
            }
          }
        }

        !isEmptyObject(fieldValue) &&
          (await executeBuiltInValidation({
            context,
            onlyCheckValid,
            fields: fieldValue,
            name: name as FieldPath<TFieldValues>,
            eventType,
          }));

        if (context.hasNativeError || (onlyCheckValid && !context.valid)) {
          break;
        }
      }
    }

    return context.valid;
  };

  const _removeUnmounted = () => {
    const names: FieldPath<TFieldValues>[] = [];

    for (const name of _names.unMount) {
      const field: Field = get(_fields, name);

      field &&
        (field._f.refs
          ? field._f.refs.every((ref) => !live(ref))
          : !live(field._f.ref)) &&
        names.push(name as FieldPath<TFieldValues>);
    }

    names.length && unregister(names);

    _names.unMount = new Set();
  };

  const _getDirty: GetIsDirty = (name, data) => (
    name && !isUndefined(data) && set(_formValues, name, data),
    !deepEqual(_state.mount ? _formValues : _defaultValues, _defaultValues, {
      loose: true,
    })
  );

  const _getWatch: WatchInternal<TFieldValues> = (
    names,
    defaultValue,
    isGlobal,
  ) => {
    const values = _state.mount
      ? _formValues
      : isUndefined(defaultValue) || !isUndefined(names)
        ? _defaultValues
        : defaultValue;

    return generateWatchOutput(
      names,
      _names,
      isUndefined(names) ? { ...values } : values,
      isGlobal,
      defaultValue,
    );
  };

  const _getFieldArray = <TFieldArrayValues>(
    name: InternalFieldName,
  ): Partial<TFieldArrayValues>[] =>
    compact(
      get(
        _state.mount || has(_formValues, name) ? _formValues : _defaultValues,
        name,
        _options.shouldUnregister ? get(_defaultValues, name, []) : [],
      ),
    );

  const clearStaleValidity = (name: InternalFieldName) => {
    if (!_options.shouldUseNativeValidation) {
      return;
    }
    const message = _fieldVersions[name]?.message;
    if (!isUndefined(message)) {
      // Changing the value back must not revive a pending validation.
      beginValidation([name]);
    }
    if (
      get(_formState.errors, name) ||
      Object.prototype.hasOwnProperty.call(delayErrorCallbacks, name)
    ) {
      clearCustomValidity(_fields, [name], message);
    }
  };

  const setFieldValue = (
    name: InternalFieldName,
    value: SetFieldValue<TFieldValues>,
    options: SetValueConfig = {},
    skipClone = false,
    skipRender = false,
    skipValueRender = false,
    previousValue?: unknown,
  ) => {
    const field: Field = get(_fields, name);
    let fieldValue: unknown = value;
    let storedValue: unknown = value;

    if (field) {
      const fieldReference = field._f;

      if (fieldReference) {
        if (!fieldReference.disabled) {
          storedValue = getFieldValueAs(value, fieldReference);
          set(_formValues, name, storedValue);
        }

        _options.shouldUseNativeValidation &&
          !options.shouldValidate &&
          !deepEqual(previousValue, get(_formValues, name)) &&
          clearStaleValidity(name);

        fieldValue =
          isHTMLElement(fieldReference.ref) && isNullOrUndefined(value)
            ? ''
            : value;

        if (isMultipleSelect(fieldReference.ref)) {
          const selectedValues = new Set<unknown>(
            isNullOrUndefined(value) ? [] : convertToArrayPayload(value),
          );

          for (const optionRef of fieldReference.ref.options) {
            optionRef.selected = selectedValues.has(optionRef.value);
          }
        } else if (fieldReference.refs) {
          if (isCheckBoxInput(fieldReference.ref)) {
            const selectedValues = Array.isArray(fieldValue)
              ? new Set(fieldValue)
              : undefined;

            fieldReference.refs.forEach((checkboxRef) => {
              if (!checkboxRef.defaultChecked || !checkboxRef.disabled) {
                if (selectedValues) {
                  checkboxRef.checked =
                    !isUndefined(checkboxRef.value) &&
                    selectedValues.has(checkboxRef.value);
                } else {
                  checkboxRef.checked =
                    fieldValue === checkboxRef.value || !!fieldValue;
                }
              }
            });
          } else {
            fieldReference.refs.forEach(
              (radioRef: HTMLInputElement) =>
                (radioRef.checked = radioRef.value === fieldValue),
            );
          }
        } else if (isFileInput(fieldReference.ref)) {
          fieldReference.ref.value = '';
        } else {
          fieldReference.ref.value = fieldValue;

          if (!fieldReference.ref.type && !skipRender && !skipValueRender) {
            _subjects.state.next({
              name,
              values: skipClone
                ? _formValues
                : _hasValuesSubscriber(name)
                  ? cloneObject(_formValues)
                  : undefined,
            });
          }
        }
      }
    }

    (options.shouldDirty || options.shouldTouch) &&
      updateTouchAndDirty(
        name,
        storedValue,
        options.shouldTouch,
        options.shouldDirty,
        !skipRender,
      );

    options.shouldValidate &&
      trigger(
        name as Path<TFieldValues>,
        {
          delayError: options.delayError,
        } as TriggerConfig & { delayError?: boolean },
      );

    if (
      options.shouldValidate &&
      field &&
      field._f &&
      field._f.deps &&
      (!Array.isArray(field._f.deps) || field._f.deps.length > 0)
    ) {
      trigger(
        field._f.deps as FieldPath<TFieldValues> | FieldPath<TFieldValues>[],
      );
    }
  };

  const setFieldValues = <
    T extends InternalFieldName,
    K extends SetFieldValue<TFieldValues>,
    U extends SetValueConfig,
  >(
    name: T,
    value: K,
    options: U,
    skipClone = false,
    skipRender = false,
    skipValueRender = false,
    previousValue?: unknown,
  ) => {
    for (const fieldKey in value) {
      if (!Object.prototype.hasOwnProperty.call(value, fieldKey)) {
        continue;
      }
      const fieldValue = value[fieldKey];
      const fieldName = name + '.' + fieldKey;
      const previousFieldValue = (previousValue as FieldValues | undefined)?.[
        fieldKey
      ];
      const field: FieldRefs | undefined = get(_fields, fieldName);

      if (_names.array.has(fieldName) && Array.isArray(fieldValue)) {
        _subjects.array.next({
          name: fieldName,
          values: skipClone ? _formValues : cloneObject(_formValues),
        });
      }

      if (field && field._f && isObject(fieldValue)) {
        setFieldValues(
          fieldName,
          fieldValue,
          {},
          skipClone,
          skipRender,
          skipValueRender,
          previousFieldValue,
        );
        setFieldValue(
          fieldName,
          fieldValue,
          options,
          skipClone,
          skipRender,
          skipValueRender,
          previousFieldValue,
        );
        continue;
      }

      (_names.array.has(name) ||
        isObject(fieldValue) ||
        (field && !field._f)) &&
      !isDateObject(fieldValue)
        ? setFieldValues(
            fieldName,
            fieldValue,
            options,
            skipClone,
            skipRender,
            skipValueRender,
            previousFieldValue,
          )
        : setFieldValue(
            fieldName,
            fieldValue,
            options,
            skipClone,
            skipRender,
            skipValueRender,
            previousFieldValue,
          );
    }
  };

  const _clearRemovedFieldArray = (
    name: InternalFieldName,
    previousValue: unknown,
  ) =>
    Array.isArray(previousValue) &&
    !Array.isArray(get(_formValues, name)) &&
    _subjects.array.next({ name, values: _formValues });

  const _setValue = <
    TFieldName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  >(
    name: TFieldName,
    value: FieldPathValue<TFieldValues, TFieldName>,
    options: SetValueConfig,
    skipClone: boolean,
    skipStateEmit = false,
    previousFormValues?: TFieldValues,
  ) => {
    const field: FieldRefs | undefined = get(_fields, name);
    const isFieldArray = _names.array.has(name);
    const cloneValue = skipClone ? value : cloneObject(value);
    const previousValue = get(_formValues, name);
    const isValueUnchanged = deepEqual(previousValue, cloneValue);
    let dirtyState: ReturnType<typeof updateTouchAndDirty> | undefined;

    if (!isFieldArray && !previousFormValues) {
      _validatePendingRows(name);
    }

    if (!isValueUnchanged) {
      _bumpFieldArrayVersion(name);
      set(_formValues, name, cloneValue);
    }

    const previous = previousFormValues
      ? get(previousFormValues, name)
      : previousValue;

    if (isTraversable(previous)) {
      const removedNames: InternalFieldName[] = [];

      for (const arrayName of _names.array) {
        const isCurrent = arrayName === name;

        if (!isCurrent && !arrayName.startsWith(`${name}.`)) {
          continue;
        }

        const previousRows = isCurrent
          ? previous
          : get({ previous }, `previous${arrayName.slice(name.length)}`);

        if (!Array.isArray(previousRows)) {
          continue;
        }

        const rows = get(_formValues, arrayName);
        const rowCount = Array.isArray(rows) ? rows.length : 0;

        for (let index = rowCount; index < previousRows.length; index++) {
          removedNames.push(`${arrayName}.${index}`);
        }

        if (!isValueUnchanged && !isCurrent) {
          _state.fieldArrayTriggers.delete(arrayName);
          _clearRemovedFieldArray(arrayName, previousRows);
        }
      }

      removedNames.length &&
        unregister(removedNames as FieldPath<TFieldValues>[], {
          keepValue: true,
          keepDefaultValue: true,
          keepDirty: true,
        });
    }

    if (isFieldArray) {
      const shouldRenderRows =
        !previousFormValues || !deepEqual(previous, cloneValue);
      const validate = options.shouldValidate
        ? () =>
            trigger(name, {
              delayError: options.delayError,
            } as TriggerConfig & { delayError?: boolean })
        : noop;
      const isPending = shouldRenderRows && _state.fieldArrayOwners.has(name);

      if (isPending) {
        _state.fieldArrayTriggers.set(name, validate);
      }

      if (shouldRenderRows) {
        _subjects.array.next({
          name,
          values: skipClone ? _formValues : cloneObject(_formValues),
        });
      }

      if (_isTracked('isDirty', 'dirtyFields') && options.shouldDirty) {
        _updateDirtyFields();
        _formState.isDirty = _getDirty(name, cloneValue);

        if (!skipStateEmit) {
          _subjects.state.next({
            name,
            dirtyFields: _formState.dirtyFields,
            isDirty: _formState.isDirty,
          });
        }
      }

      if (!isPending) {
        validate();
      }
    } else {
      const isEmpty =
        (Array.isArray(cloneValue) && !cloneValue.length) ||
        isEmptyObject(cloneValue);

      const skipValueRender = !isValueUnchanged && !skipStateEmit;
      if (!field || field._f || isNullOrUndefined(cloneValue) || isEmpty) {
        setFieldValue(
          name,
          cloneValue,
          options,
          skipClone,
          skipStateEmit,
          skipValueRender,
          previous,
        );
      } else {
        setFieldValues(
          name,
          cloneValue,
          options,
          skipClone,
          skipStateEmit,
          skipValueRender,
          previous,
        );

        if (
          options.shouldDirty &&
          !isValueUnchanged &&
          isTraversable(get(_defaultValues, name)) &&
          _isTracked('isDirty', 'dirtyFields')
        ) {
          dirtyState = updateTouchAndDirty(
            name,
            get(_formValues, name),
            false,
            true,
          );
        }
      }
    }

    if (!isValueUnchanged && !skipStateEmit) {
      const watched = isWatched(name, _names);
      const emittedName = _state.mount || watched ? name : undefined;
      const fieldArrayItemNames = isFieldArray
        ? []
        : getFieldArrayItemNames(_names.array, name);
      const values = skipClone
        ? _formValues
        : _hasValuesSubscriber(emittedName) ||
            fieldArrayItemNames.some(_hasValuesSubscriber)
          ? cloneObject(_formValues)
          : undefined;

      _subjects.state.next({
        ...(watched && _formState),
        ...dirtyState,
        name: emittedName,
        values,
      });

      for (const itemName of fieldArrayItemNames) {
        _subjects.state.next({
          name: itemName,
          values: values && cloneObject(_formValues),
        });
      }
    }
  };

  const setValue: UseFormSetValue<TFieldValues> = (name, value, options = {}) =>
    _setValue(name, value, options, false);

  const setValues: UseFormSetValues<TFieldValues> = (
    formValues,
    options = {},
  ) => {
    const nextFormValues = isFunction(formValues)
      ? formValues(_formValues)
      : formValues;

    if (
      !deepEqual(_formValues, nextFormValues) ||
      options.shouldValidate ||
      options.shouldDirty ||
      options.shouldTouch
    ) {
      const updatedFormValues = cloneObject(nextFormValues);
      const previousFormValues = _formValues;

      _formValues = {
        ..._formValues,
        ...updatedFormValues,
      };

      for (const fieldName of new Set([..._names.mount, ..._names.array])) {
        if (has(updatedFormValues, fieldName)) {
          _setValue(
            fieldName as FieldPath<TFieldValues>,
            get(updatedFormValues, fieldName),
            options,
            true,
            true,
            previousFormValues,
          );
        } else if (_names.array.has(fieldName)) {
          _clearRemovedFieldArray(
            fieldName,
            get(previousFormValues, fieldName),
          );
        }
      }

      if (options.shouldDirty && _isTracked('isDirty', 'dirtyFields')) {
        for (const name of Object.keys(updatedFormValues)) {
          updateTouchAndDirty(name, _formValues[name], false, true);
        }
      }

      _subjects.state.next({
        ..._formState,
        name: undefined,
        type: undefined,
        ...(_valuesSubscribers.size
          ? { values: cloneObject(_formValues) }
          : {}),
      });

      if (options.shouldValidate) {
        _setValid();
      }
    }
  };

  const onChange: ChangeHandler = async (event) => {
    _state.mount = true;
    const target = event.target;
    let name: string = target.name;
    let isFieldValueUpdated = true;
    const field: Field = get(_fields, name);
    const fieldVersion = _versions.fields;
    let current: (() => boolean) | undefined;
    const changeResetVersion = _versions.reset;
    const _updateIsFieldValueUpdated = (fieldValue: unknown) => {
      isFieldValueUpdated =
        (current
          ? current()
          : !!get(_fields, name) && !_isStale(name, fieldVersion)) &&
        deepEqual(fieldValue, get(_formValues, name, fieldValue));
    };

    if (field) {
      _state.keepIsValid = false;
      let error;
      let isValid;
      let shouldFlushError = false;
      const isBlurEvent =
        event.type === EVENTS.BLUR || event.type === EVENTS.FOCUS_OUT;
      const currentValue =
        target.type && (isBlurEvent || isCheckBoxInput(field._f.ref))
          ? get(_formValues, name)
          : undefined;
      let fieldValue = target.type
        ? getFieldValue(field._f, currentValue)
        : getEventValue(event);

      if (isBlurEvent && target.type) {
        const { ref, refs, setValueAs } = field._f;

        if (
          !refs &&
          !setValueAs &&
          !isString(currentValue) &&
          !isMultipleSelect(ref) &&
          ref.value === String(currentValue ?? '')
        ) {
          fieldValue = currentValue;
        }
      }

      const hasNoValidationEffect =
        !hasValidation(field._f) &&
        !_options.validate &&
        !_options.resolver &&
        !get(_formState.errors, name) &&
        !field._f.deps;
      const shouldSkipValidation =
        hasNoValidationEffect ||
        skipValidation(
          isBlurEvent,
          get(_formState.touchedFields, name),
          _formState.isSubmitted,
          _validationModeAfterSubmit,
          _validationModeBeforeSubmit,
        );
      const watched = isWatched(name, _names, isBlurEvent);

      !isBlurEvent && _bumpFieldArrayVersion(name);
      set(_formValues, name, cloneObject(fieldValue));

      shouldSkipValidation && !isBlurEvent && clearStaleValidity(name);

      if (isBlurEvent) {
        if (!target || !target.readOnly) {
          field._f.onBlur && field._f.onBlur(event);
          if (Object.prototype.hasOwnProperty.call(delayErrorCallbacks, name)) {
            shouldFlushError = true;
            delayErrorCallbacks[name]!(0);
          }
        }
      } else if (field._f.onChange) {
        field._f.onChange(event);
      }

      if (changeResetVersion === _versions.reset) {
        fieldValue = get(_formValues, name);
      }

      const fieldState = updateTouchAndDirty(name, fieldValue, isBlurEvent);

      const shouldRender = !isEmptyObject(fieldState) || watched;

      const notifyOutdatedChange = () =>
        !isEmptyObject(fieldState) &&
        _subjects.state.next({
          ...fieldState,
          isDirty: _formState.isDirty,
          dirtyFields: _formState.dirtyFields,
          touchedFields: _formState.touchedFields,
        });

      !isBlurEvent &&
        _subjects.state.next({
          name,
          type: event.type,
          ...(_hasValuesSubscriber(name)
            ? { values: cloneObject(_formValues) }
            : {}),
        });

      if (shouldSkipValidation) {
        if (
          (!hasNoValidationEffect || !_formState.isValid) &&
          _isTracked('isValid')
        ) {
          if (_options.mode === 'onBlur') {
            if (isBlurEvent) {
              _setValid();
            }
          } else if (!isBlurEvent) {
            _setValid();
          }
        }

        return (
          shouldRender &&
          _subjects.state.next({ name, ...(watched ? {} : fieldState) })
        );
      }

      const nativeVersion = beginValidation([name]);
      if (!_options.resolver && _options.validate) {
        await validateForm({
          name: name as FieldPath<TFieldValues>,
          eventType: event.type,
        });
        if (changeResetVersion !== _versions.reset) {
          return;
        }
      }

      !isBlurEvent && watched && _subjects.state.next({ ..._formState });

      if (_options.resolver) {
        const resetVersion = _versions.reset;
        const { errors } = await _runSchema([name]);

        if (resetVersion !== _versions.reset) {
          return;
        }

        _updateIsValidating(_namesNotStale([name], fieldVersion));

        _updateIsFieldValueUpdated(fieldValue);

        if (!isFieldValueUpdated) {
          notifyOutdatedChange();
          return;
        }

        const previousErrorLookupResult = schemaErrorLookup(
          _formState.errors,
          _fields,
          name,
          _formValues,
        );
        const errorLookupResult = schemaErrorLookup(
          errors,
          _fields,
          previousErrorLookupResult.name || name,
          _formValues,
        );

        error = errorLookupResult.error;
        name = errorLookupResult.name;

        isValid = isEmptyObject(errors);
      } else {
        const resetVersion = _versions.reset;
        const validVersion = ++_versions.isValid;
        _updateIsValidating([name], true);
        current = nativeGuard(name, nativeVersion);
        error = (
          await validateField(
            field,
            _names.disabled,
            _formValues,
            shouldDisplayAllAssociatedErrors,
            current,
          )
        )[name];

        if (resetVersion !== _versions.reset) {
          return;
        }

        _updateIsValidating(_namesNotStale([name], fieldVersion));

        _updateIsFieldValueUpdated(fieldValue);

        if (isFieldValueUpdated) {
          if (error) {
            isValid = false;
          } else if (_isTracked('isValid')) {
            isValid = await executeBuiltInValidation({
              fields: _fields,
              onlyCheckValid: true,
              name: name as FieldPath<TFieldValues>,
              eventType: event.type,
            });

            if (resetVersion !== _versions.reset) {
              return;
            }

            _updateIsFieldValueUpdated(fieldValue);

            if (validVersion !== _versions.isValid) {
              isValid = undefined;
            }
          }
        }
      }

      if (isFieldValueUpdated) {
        field._f.deps &&
          (!Array.isArray(field._f.deps) || field._f.deps.length > 0) &&
          trigger(
            field._f.deps as
              | FieldPath<TFieldValues>
              | FieldPath<TFieldValues>[],
          );

        if (!isUndefined(fieldState.isDirty)) {
          fieldState.isDirty = _formState.isDirty;
        }
        if (!isUndefined(fieldState.dirtyFields)) {
          fieldState.dirtyFields = _formState.dirtyFields;
        }

        shouldRenderByError(name, isValid, error, fieldState);
        shouldFlushError &&
          Object.prototype.hasOwnProperty.call(delayErrorCallbacks, name) &&
          delayErrorCallbacks[name]!(0);
      } else {
        notifyOutdatedChange();
      }
    }
  };

  const _focusInput = (ref: Ref, key: string) => {
    if (
      get(_formState.errors, key) &&
      !_names.disabled.has(key) &&
      isFocusable(ref)
    ) {
      ref.focus();
      return 1;
    }
    return;
  };

  const trigger: UseFormTrigger<TFieldValues> = async (
    name,
    options: TriggerConfig & { delayError?: boolean } = {},
  ) => {
    _state.keepIsValid = false;
    let isValid;
    let validationResult;
    const fieldNames = convertToArrayPayload(name) as InternalFieldName[];
    const fieldVersion = beginValidation(fieldNames);

    const resetVersion = _versions.reset;

    if (_options.resolver) {
      const errors = await executeSchemaAndUpdateState(
        isUndefined(name) ? name : fieldNames,
      );
      isValid = isEmptyObject(errors);
      validationResult = name
        ? !fieldNames.some((name) => get(errors, name))
        : isValid;
    } else if (name) {
      const fields = fieldNames.map((fieldName) => {
        const field: FieldRefs = get(_fields, fieldName);
        return field && field._f ? { [fieldName]: field } : field;
      });
      const formValid =
        !_options.validate ||
        (await validateForm({
          name: name as FieldPath<TFieldValues>,
          eventType: EVENTS.TRIGGER,
        }));

      if (resetVersion !== _versions.reset) {
        return formValid;
      }

      validationResult =
        (
          await Promise.all(
            fields.map((field) =>
              executeBuiltInValidation({
                fields: field,
                context: { valid: true, runRootValidation: true, fieldVersion },
                eventType: EVENTS.TRIGGER,
              }),
            ),
          )
        ).every(Boolean) && formValid;
      !(!validationResult && !_formState.isValid) && _setValid();
    } else {
      validationResult = isValid = await executeBuiltInValidation({
        fields: _fields,
        name,
        eventType: EVENTS.TRIGGER,
      });
    }

    if (resetVersion !== _versions.reset) {
      return validationResult;
    }

    if (
      options.delayError &&
      _options.delayError &&
      isString(name) &&
      (_fieldVersions[name]?.native || 0) <= fieldVersion
    ) {
      const error: FieldError | undefined = get(_formState.errors, name);
      if (error) {
        unset(_formState.errors, name);
        delayErrorCallbacks[name] = debounce(name, () =>
          updateErrors(name, error),
        );
        delayErrorCallbacks[name](_options.delayError);
      } else {
        cancelDelayedError(name);
      }
    }

    if (options.shouldTouch) {
      const touchField = (fieldName: InternalFieldName) => {
        !_names.array.has(fieldName) &&
          !_isStale(fieldName, fieldVersion) &&
          set(_formState.touchedFields, fieldName, true);
      };

      for (const fieldName of name ? fieldNames : _names.mount) {
        const field = get(_fields, fieldName);

        isObject(field) || Array.isArray(field)
          ? iterateFieldsByAction(_fields, (_, key) => touchField(key), [
              fieldName,
            ])
          : touchField(fieldName);
      }
    }

    _formState.errors = { ..._formState.errors };

    _subjects.state.next({
      ...(!isString(name) ||
      (_isTracked('isValid') && isValid !== _formState.isValid)
        ? {}
        : { name }),
      ...(_options.resolver ||
      (!name &&
        (!_options.shouldUseNativeValidation ||
          fieldVersion === _versions.fields ||
          (!isValid && !isEmptyObject(_formState.errors))))
        ? { isValid }
        : {}),
      ...(options.shouldTouch && _isTracked('touchedFields')
        ? { touchedFields: _formState.touchedFields }
        : {}),
      errors: _formState.errors,
    });

    options.shouldFocus &&
      !validationResult &&
      iterateFieldsByAction(
        _fields,
        _focusInput,
        name ? fieldNames : _names.mount,
      );

    return validationResult;
  };

  const getValues = ((
    fieldNames?:
      | FieldPath<TFieldValues>
      | ReadonlyArray<FieldPath<TFieldValues>>,
    config?: GetValuesConfig,
  ) => {
    const fieldsState = config?.dirtyFields
      ? _formState.dirtyFields
      : config?.touchedFields
        ? _formState.touchedFields
        : undefined;
    let values =
      isUndefined(fieldNames) && !fieldsState
        ? { ...(_state.mount ? _formValues : _defaultValues) }
        : _state.mount
          ? _formValues
          : _defaultValues;

    if (fieldsState) {
      values = extractFormValues(fieldsState, values);
    }

    return isUndefined(fieldNames)
      ? values
      : isString(fieldNames)
        ? get(values, fieldNames)
        : fieldNames.map((name) => get(values, name));
  }) as UseFormGetValues<TFieldValues>;

  const getErrors = ((
    fieldNames?: InternalFieldName | ReadonlyArray<InternalFieldName>,
  ) =>
    isUndefined(fieldNames)
      ? { ..._formState.errors }
      : isString(fieldNames)
        ? get(_formState.errors, fieldNames)
        : fieldNames.map((name) =>
            get(_formState.errors, name),
          )) as UseFormGetErrors<TFieldValues>;

  const getFieldState: UseFormGetFieldState<TFieldValues> = (
    name,
    formState,
  ) => {
    const targetFormState = formState || _formState;
    const error: FieldPathError<TFieldValues, typeof name> = get(
      targetFormState.errors,
      name,
    );

    return {
      invalid: !!error,
      isDirty: !!get(targetFormState.dirtyFields, name),
      error,
      isValidating: !!get(targetFormState.validatingFields, name),
      isTouched: !!get(targetFormState.touchedFields, name),
    };
  };

  const clearCustomValidity = (
    fields: FieldRefs,
    names?: InternalFieldName[],
    previous?: string,
  ) =>
    _options.shouldUseNativeValidation &&
    iterateFieldsByAction(
      fields,
      (ref, _, _f) =>
        (_f.refs || [ref as HTMLInputElement]).forEach(
          (ref) =>
            // Keep any newer message supplied by the application.
            (isUndefined(previous) || ref.validationMessage === previous) &&
            isFunction(ref.setCustomValidity) &&
            ref.setCustomValidity(''),
        ),
      names,
    );

  const clearErrors: UseFormClearErrors<TFieldValues> = (name) => {
    const names = name ? convertToArrayPayload(name) : undefined;

    if (names) {
      names.forEach((inputName) => {
        cancelDelayedErrorTree(inputName);
        clearCustomValidity(_fields, [inputName]);
        unset(_formState.errors, inputName);
        _formState.errors = { ..._formState.errors };
        _subjects.state.next({
          name: inputName,
          errors: _formState.errors,
        });
      });
    } else {
      Object.keys(delayErrorCallbacks).forEach(cancelDelayedError);
      clearCustomValidity(_fields);
      _formState.errors = {};
      _subjects.state.next({
        errors: _formState.errors,
      });
    }
  };

  const setError: UseFormSetError<TFieldValues> = (name, error, options) => {
    cancelDelayedErrorTree(name);

    if (name.endsWith(`.${ROOT_ERROR_TYPE}`)) {
      const arrayName = name.slice(0, name.lastIndexOf('.'));

      if (
        _names.array.has(arrayName) &&
        isUndefined(get(_formState.errors, arrayName))
      ) {
        set(_formState.errors, arrayName, []);
      }
    }

    const field: Partial<Field> = get(_fields, name, { _f: {} });
    const ref = field._f && field._f.ref;
    const currentError: Partial<FieldError> =
      get(_formState.errors, name) || {};

    const {
      ref: currentRef,
      message,
      type,
      types,
      ...restOfErrorTree
    } = currentError;

    set(_formState.errors, name, {
      ...restOfErrorTree,
      ...error,
      ref,
    });
    _formState.errors = { ..._formState.errors };

    _subjects.state.next({
      name,
      errors: _formState.errors,
      isValid: false,
    });

    if (options && options.shouldFocus) {
      const fieldRef = getFocusableRef(field._f);

      fieldRef && fieldRef.focus && fieldRef.focus();
    }
  };

  const watch: UseFormWatch<TFieldValues> = (
    name?:
      | FieldPath<TFieldValues>
      | ReadonlyArray<FieldPath<TFieldValues>>
      | WatchObserver<TFieldValues>,
    defaultValue?: DeepPartial<TFieldValues>,
  ) => {
    if (isFunction(name)) {
      const valuesSubscriber = {};
      _valuesSubscribers.add(valuesSubscriber);
      const { unsubscribe } = _subjects.state.subscribe({
        next: (payload) =>
          'values' in payload &&
          name(
            payload.values || _getWatch(undefined, defaultValue),
            payload as {
              name?: FieldPath<TFieldValues>;
              type?: EventType;
              value?: unknown;
            },
          ),
      });

      return {
        unsubscribe: () => {
          _valuesSubscribers.delete(valuesSubscriber);
          unsubscribe();
        },
      };
    }
    return _getWatch(
      name as InternalFieldName | InternalFieldName[],
      defaultValue,
      true,
    );
  };

  const _subscribe: FromSubscribe<TFieldValues> = (props) => {
    const valuesSubscriber = { name: props.name, exact: props.exact };
    props.formState &&
      props.formState.values &&
      _valuesSubscribers.add(valuesSubscriber);
    const { unsubscribe } = _subjects.state.subscribe({
      next: (
        formState: Partial<FormState<TFieldValues>> & {
          name?: InternalFieldName;
          values?: TFieldValues | undefined;
          type?: EventType;
        },
      ) => {
        if (
          shouldSubscribeByName(props.name, formState.name, props.exact) &&
          shouldRenderFormState(
            formState,
            (props.formState as ReadFormState) || _proxyFormState,
          )
        ) {
          const values = formState.values || { ..._formValues };

          props.callback({
            ..._formState,
            ...formState,
            validatingFields: _formState.validatingFields,
            isValidating: _formState.isValidating,
            values,
            defaultValues:
              _defaultValues as FormState<TFieldValues>['defaultValues'],
          });
        }
      },
    });
    return () => {
      _valuesSubscribers.delete(valuesSubscriber);
      unsubscribe();
    };
  };

  const subscribe: UseFormSubscribe<TFieldValues> = (props) => {
    _state.mount = true;

    const trackedKeys = (
      Object.keys(props.formState || {}) as (keyof ReadFormState)[]
    ).filter((key) => props.formState && props.formState[key]);

    for (const key of trackedKeys) {
      _proxySubscribeFormState[key] = (_proxySubscribeFormState[key] || 0) + 1;
    }

    const unsubscribe = _subscribe({
      ...props,
      formState: {
        ...defaultProxyFormState,
        ...props.formState,
      },
    });

    return () => {
      // splice(0) empties the list, so a repeated unsubscribe releases nothing
      for (const key of trackedKeys.splice(0)) {
        (_proxySubscribeFormState[key] as number)--;
      }

      unsubscribe();
    };
  };

  const unregister: UseFormUnregister<TFieldValues> = (name, options = {}) => {
    const requestedNames = name
      ? (convertToArrayPayload(name) as InternalFieldName[])
      : [..._names.mount];
    const fieldNames = new Set(requestedNames);
    if (name) {
      for (const fieldName of _names.mount) {
        if (
          requestedNames.some((parent) => fieldName.startsWith(`${parent}.`))
        ) {
          fieldNames.add(fieldName);
        }
      }
    }

    if (!options.keepError) {
      clearCustomValidity(_fields, requestedNames);
    }

    if (!options.keepIsValidating) {
      _updateValidatingFields(fieldNames);
    }

    if (fieldNames.size) {
      const callId = ++_versions.fields;

      for (const fieldName of fieldNames) {
        _fieldVersions[fieldName] = { id: callId };
      }
    }

    for (const fieldName of fieldNames) {
      _names.mount.delete(fieldName);
      _names.array.delete(fieldName);
      _names.disabled.delete(fieldName);

      unset(_fields, fieldName);
      !options.keepValue && unset(_formValues, fieldName);

      if (!options.keepError) {
        cancelDelayedErrorTree(fieldName);
        unset(_formState.errors, fieldName);
      }
      !options.keepDirty && unset(_formState.dirtyFields, fieldName);
      !options.keepTouched && unset(_formState.touchedFields, fieldName);
      !_options.shouldUnregister &&
        !options.keepDefaultValue &&
        unset(_defaultValues, fieldName);
    }

    if (!options.keepError) {
      _formState.errors = { ..._formState.errors };
    }

    _subjects.state.next({
      ..._formState,
      ...(options.keepDirty ? {} : { isDirty: _getDirty() }),
      ...(options.keepIsValidating
        ? {}
        : { isValidating: !isEmptyObject(_formState.validatingFields) }),
      ...(!(options.keepValue && options.keepDefaultValue) &&
      _valuesSubscribers.size
        ? { values: cloneObject(_formValues) }
        : {}),
    });

    !options.keepIsValid && _setValid();
  };

  const _updateDisabledField = (name: InternalFieldName, disabled = false) => {
    if (_names.disabled.has(name) === disabled) {
      return false;
    }

    if (disabled) {
      _names.disabled.add(name);
      _fieldVersions[name] = { id: ++_versions.fields };
      cancelDelayedError(name);
      if (has(_formState.validatingFields, name)) {
        _updateValidatingFields([name]);
        if (_proxyFormState.isValidating || _proxyFormState.validatingFields) {
          Promise.resolve().then(_notifyIsValidating);
        } else {
          _notifyIsValidating();
        }
      }
    } else {
      _names.disabled.delete(name);
    }
    return true;
  };

  const _setDisabledField: Control<TFieldValues>['_setDisabledField'] = ({
    disabled,
    name,
  }) => {
    if (
      _updateDisabledField(name, disabled || _options.disabled) &&
      _state.mount &&
      !_state.action
    ) {
      _setValid();
    }
  };

  const register: UseFormRegister<TFieldValues> = (name, options = {}) => {
    let field: Field | undefined = get(_fields, name);
    const disabledIsDefined =
      isBoolean(options.disabled) || isBoolean(_options.disabled);
    const shouldRevalidateRemount =
      !_names.registerName.has(name) && field && field._f && !field._f.mount;

    set(_fields, name, {
      ...(field || {}),
      _f: {
        ...(field && field._f ? field._f : { ref: { name } }),
        name,
        mount: true,
        ...options,
      },
    });
    _names.mount.add(name);

    if (field && field._f) {
      const nextField = get(_fields, name) as Field;

      for (const rule of REGISTER_VALIDATION_RULES) {
        if (!(rule in options)) {
          delete nextField._f[rule];
        }
      }

      if (shouldRevalidateRemount) {
        nextField._f.ref = { name };
        delete nextField._f.refs;
      }
    }

    _setDisabledField({
      disabled: options.disabled,
      name,
    });

    if (!field || shouldRevalidateRemount) {
      updateValidAndValue(name, true, options.value);
    }

    return {
      ...(disabledIsDefined
        ? { disabled: options.disabled || _options.disabled }
        : {}),
      ...(_options.progressive
        ? {
            required: !!getRuleValue(options.required),
            min: getRuleValue(options.min),
            max: getRuleValue(options.max),
            minLength: getRuleValue<number>(options.minLength) as number,
            maxLength: getRuleValue(options.maxLength) as number,
            pattern: getRuleValue(options.pattern) as string,
          }
        : {}),
      name,
      onChange,
      onBlur: onChange,
      ref: (ref: HTMLInputElement | null): void => {
        if (ref) {
          _names.registerName.add(name);
          register(name, options);
          _names.registerName.delete(name);
          field = get<FieldRefs, Field>(_fields, name);

          const fieldRef = isUndefined(ref.value)
            ? ref.querySelectorAll
              ? (ref.querySelectorAll('input,select,textarea')[0] as Ref) || ref
              : ref
            : ref;
          const radioOrCheckbox = isRadioOrCheckbox(fieldRef);
          const refs = field._f.refs || [];

          if (
            radioOrCheckbox
              ? refs.find((option: Ref) => option === fieldRef)
              : fieldRef === field._f.ref
          ) {
            if (
              _state.action &&
              isRadioInput(fieldRef) &&
              fieldRef.value === get(_formValues, name)
            ) {
              fieldRef.checked = true;
            }
            return;
          }

          const newField = {
            ...field._f,
          };
          if (radioOrCheckbox) {
            newField.refs = [
              ...refs.filter(live),
              fieldRef,
              ...(Array.isArray(get(_defaultValues, name))
                ? [{} as HTMLInputElement]
                : []),
            ];
            newField.ref = { type: fieldRef.type, name };
          } else {
            newField.ref = fieldRef;
            delete newField.refs;
          }

          set(_fields, name, {
            _f: newField,
          });

          updateValidAndValue(name, false, undefined, fieldRef);
        } else {
          field = get<FieldRefs, Field>(_fields, name, {});

          if (field._f) {
            field._f.mount &&
              isRadioOrCheckbox(field._f.ref) &&
              Promise.resolve().then(() => {
                const { _f } = get<FieldRefs, Field>(_fields, name, {});

                if (_f && _f.refs && _f.refs.some(live)) {
                  const hasRemovedRadio =
                    isRadioInput(_f.ref) && !_f.refs.every(live);

                  if (hasRemovedRadio) {
                    _f.refs = _f.refs.filter(live);
                  }

                  if (hasRemovedRadio || !_f.mount) {
                    _f.mount = true;
                    _setValid();
                  }
                }
              });
            field._f.mount = false;
          }

          (_options.shouldUnregister || options.shouldUnregister) &&
            !(isNameInFieldArray(_names.array, name) && _state.action) &&
            _names.unMount.add(name);
        }
      },
    };
  };

  const _focusError = () =>
    _options.shouldFocusError &&
    !_options.shouldUseNativeValidation &&
    iterateFieldsByAction(_fields, _focusInput, _names.mount);

  const _disableForm = (disabled?: boolean) => {
    if (isBoolean(disabled)) {
      let changed = false;
      _subjects.state.next({ disabled });
      iterateFieldsByAction(_fields, (ref, name, _f) => {
        const isDisabled = _f.disabled || disabled;
        ref.disabled = isDisabled;
        _f.refs?.forEach((input) => {
          input.disabled = isDisabled;
        });

        if (_updateDisabledField(name, isDisabled)) {
          changed = true;
        }
      });

      changed && _state.mount && !_state.action && _setValid();
    }
  };

  const handleSubmit: UseFormHandleSubmit<TFieldValues, TTransformedValues> =
    <TResult>(
      onValid: SubmitHandler<TTransformedValues, TResult>,
      onInvalid?: SubmitErrorHandler<TFieldValues>,
    ) =>
    async (
      e?: React.BaseSyntheticEvent,
    ): Promise<Awaited<TResult> | undefined> => {
      let result: Awaited<TResult> | undefined = undefined;
      let onValidError = undefined;
      let onValidFailed = false;
      if (e) {
        e.preventDefault && e.preventDefault();
        e.persist && e.persist();
      }
      let fieldValues:
        | TFieldValues
        | TTransformedValues
        | Record<string, never> = cloneObject(_formValues);

      const resetVersion = _versions.reset;
      const submitEpoch = _submitEpoch;
      _activeSubmitCount++;

      try {
        _subjects.state.next({
          isSubmitting: true,
        });

        if (_options.resolver) {
          const { errors, values } = await _runSchema();

          if (resetVersion !== _versions.reset) {
            return;
          }

          _updateIsValidating();
          Object.keys(delayErrorCallbacks).forEach(cancelDelayedError);
          _formState.errors = errors;
          fieldValues = cloneObject(values);
        } else {
          await executeBuiltInValidation({
            fields: _fields,
            eventType: EVENTS.SUBMIT,
          });

          if (resetVersion !== _versions.reset) {
            return;
          }

          unset(_formState.errors, ROOT_ERROR_TYPE);
          _formState.errors = { ..._formState.errors };
        }

        if (
          _names.disabled.size &&
          (isObject(fieldValues) || Array.isArray(fieldValues))
        ) {
          for (const name of _names.disabled) {
            if (get(_fields, `${name}._f`)) {
              unset(fieldValues, name);
            } else {
              _names.disabled.delete(name);
            }
          }
        }

        const isValidSubmission = isEmptyObject(_formState.errors);

        if (isValidSubmission) {
          _subjects.state.next({
            errors: {},
          });
          try {
            result = await onValid(fieldValues as TTransformedValues, e);
          } catch (error) {
            onValidFailed = true;
            onValidError = error;
          }
        } else {
          if (onInvalid) {
            await onInvalid({ ..._formState.errors }, e);
          }

          if (resetVersion === _versions.reset) {
            _focusError();
            setTimeout(_focusError);
          }
        }

        if (submitEpoch === _submitEpoch) {
          _subjects.state.next({
            isSubmitted: true,
            isSubmitting: _activeSubmitCount > 1 && _formState.isSubmitting,
            isSubmitSuccessful:
              isValidSubmission &&
              isEmptyObject(_formState.errors) &&
              resetVersion >= _errorsClearedVersion &&
              !onValidFailed,
            submitCount: _formState.submitCount + 1,
            errors: _formState.errors,
          });
        }
        if (onValidFailed) {
          throw onValidError;
        }
        return result;
      } finally {
        if (submitEpoch === _submitEpoch) {
          _activeSubmitCount = Math.max(0, _activeSubmitCount - 1);
          if (!_activeSubmitCount && _formState.isSubmitting) {
            _subjects.state.next({ isSubmitting: false });
          }
        }
      }
    };

  const resetField: UseFormResetField<TFieldValues> = (name, options = {}) => {
    if (get(_fields, name) || _names.array.has(name)) {
      const callId = ++_versions.fields;
      _fieldVersions[name] = { id: callId };

      for (const fieldName of _names.mount) {
        if (fieldName.startsWith(`${name}.`)) {
          _fieldVersions[fieldName] = { id: callId };
        }
      }

      _updateValidatingFields([name]);

      if (isUndefined(options.defaultValue)) {
        setValue(name, cloneObject(get(_defaultValues, name)));
      } else {
        setValue(name, options.defaultValue);
        _defaultValues = cloneObject(_defaultValues);
        set(_defaultValues, name, cloneObject(options.defaultValue));
      }

      if (!options.keepTouched) {
        unset(_formState.touchedFields, name);
      }

      if (!options.keepDirty) {
        unset(_formState.dirtyFields, name);
        _formState.isDirty = !isUndefined(options.defaultValue)
          ? _getDirty(name, cloneObject(get(_defaultValues, name)))
          : _getDirty();
      }

      if (!options.keepError) {
        cancelDelayedErrorTree(name);
        clearCustomValidity(_fields, [name]);
        unset(_formState.errors, name);
        _formState.errors = { ..._formState.errors };
        _setValid();
      }

      _subjects.state.next({
        ..._formState,
        ...(!isUndefined(options.defaultValue) && {
          defaultValues:
            _defaultValues as FormState<TFieldValues>['defaultValues'],
        }),
        isValidating: !isEmptyObject(_formState.validatingFields),
      });
    }
  };

  const _reset: UseFormReset<TFieldValues> = (
    formValues,
    keepStateOptions = {},
  ) => {
    if (
      _pendingDefaultValues &&
      formValues &&
      !keepStateOptions.keepValues &&
      !keepStateOptions.keepDefaultValues
    ) {
      _pendingDefaultValues.cancelled = true;
    }

    _versions.reset++;
    _fieldVersions = {};
    const updatedValues = formValues ? cloneObject(formValues) : _defaultValues;
    const cloneUpdatedValues = cloneObject(updatedValues);
    const values = cloneUpdatedValues;
    const fieldRefs = _fields;
    const fieldArrayNames = _names.array;
    const retainedArrays = new Set<InternalFieldName>();

    Object.keys(delayErrorCallbacks).forEach(cancelDelayedError);

    if (keepStateOptions.keepDirtyValues && !keepStateOptions.keepValues) {
      for (const name of fieldArrayNames) {
        if (!get(_formState.dirtyFields, name)) {
          continue;
        }

        const previous = get(_defaultValues, name);
        const current = get(_formValues, name);
        const incoming = get(values, name);

        if (
          Array.isArray(previous) &&
          Array.isArray(current) &&
          Array.isArray(incoming) &&
          (incoming.length === previous.length ||
            (!keepStateOptions.keepDefaultValues &&
              current.length < previous.length)) &&
          deepEqual(previous, incoming.slice(0, previous.length))
        ) {
          set(values, name, current.concat(incoming.slice(previous.length)));
          retainedArrays.add(name);
        }
      }
    }

    if (!keepStateOptions.keepDefaultValues) {
      _defaultValues = updatedValues;
    }

    if (!keepStateOptions.keepValues) {
      if (keepStateOptions.keepDirtyValues) {
        const fieldsToCheck = new Set([
          ...fieldArrayNames,
          ..._names.mount,
          ...collectDirtyFieldNames(
            getDirtyFields(
              _defaultValues,
              _formValues,
              undefined,
              fieldRefs,
              fieldArrayNames,
            ),
            _formState.dirtyFields,
          ),
        ]);
        for (const fieldName of fieldsToCheck) {
          const isDirty = get(_formState.dirtyFields, fieldName);
          const existingValue = get(_formValues, fieldName);
          const isFieldArray = fieldArrayNames.has(fieldName);
          if (
            isFieldArray &&
            (!isDirty ||
              retainedArrays.has(fieldName) ||
              (Array.isArray(existingValue) && existingValue.length))
          ) {
            continue;
          }
          const newValue: FieldPathValue<
            TFieldValues,
            FieldPath<TFieldValues>
          > = get(values, fieldName);

          if (
            isDirty &&
            (!isUndefined(existingValue) || has(_formValues, fieldName))
          ) {
            set(values, fieldName, existingValue);
            isFieldArray && retainedArrays.add(fieldName);
          } else if (
            !isDirty &&
            (!isUndefined(newValue) || has(values, fieldName))
          ) {
            setValue(fieldName as FieldPath<TFieldValues>, newValue);
          }
        }
      } else {
        if (isWeb && isUndefined(formValues)) {
          for (const name of _names.mount) {
            const field: Field | undefined = get(_fields, name);
            if (field && field._f) {
              const fieldReference = Array.isArray(field._f.refs)
                ? field._f.refs[0]
                : field._f.ref;

              if (isHTMLElement(fieldReference)) {
                const form = fieldReference.closest('form');
                if (form) {
                  if (isFunction(form.reset)) {
                    form.reset();
                  } else {
                    HTMLFormElement.prototype.reset.call(form);
                  }
                  break;
                }
              }
            }
          }
        }

        if (keepStateOptions.keepFieldsRef) {
          for (const fieldName of _names.mount) {
            setValue(
              fieldName as FieldPath<TFieldValues>,
              get(values, fieldName),
            );
          }
        } else {
          _fields = {};
        }
      }

      if (_options.shouldUnregister) {
        _formValues = keepStateOptions.keepDefaultValues
          ? (cloneObject(values) as TFieldValues)
          : ({} as TFieldValues);

        if (
          keepStateOptions.keepFieldsRef ||
          keepStateOptions.keepDirtyValues
        ) {
          for (const name of _names.array) {
            if (
              (retainedArrays.has(name) ||
                isNameInFieldArray(_names.array, name)) &&
              has(values, name)
            ) {
              set(_formValues, name, get(values, name));
            }
          }

          for (const fieldName of _names.mount) {
            const value = get(values, fieldName);

            if (
              !isUndefined(value) ||
              !(
                _names.array.has(fieldName) ||
                isNameInFieldArray(_names.array, fieldName)
              )
            ) {
              set(_formValues, fieldName, value);
            }
          }
        }

        for (const name of _names.array) {
          const value = get(values, name);

          if (Array.isArray(value) && !value.length) {
            set(_formValues, name, []);
          }
        }
      } else {
        _formValues = cloneObject(values) as TFieldValues;
      }

      _subjects.array.next({
        values: { ...values },
      });

      _subjects.state.next({
        name: undefined,
        type: undefined,
        values: { ...values } as TFieldValues,
      });
    }

    const keepFieldRegistrations =
      keepStateOptions.keepValues ||
      keepStateOptions.keepDirtyValues ||
      keepStateOptions.keepFieldsRef;

    _names = {
      mount: keepFieldRegistrations ? _names.mount : new Set(),
      unMount: new Set(),
      array: keepFieldRegistrations ? _names.array : new Set(),
      registerName: new Set(),
      disabled: keepFieldRegistrations
        ? new Set([..._names.disabled].filter((name) => get(_fields, name)))
        : new Set(),
      watch: new Set(),
      watchAll: false,
      focus: '',
    };

    _state.mount =
      !_proxyFormState.isValid ||
      !!keepStateOptions.keepIsValid ||
      !!keepStateOptions.keepValues ||
      !!keepStateOptions.keepDirtyValues ||
      (!_options.shouldUnregister && !isEmptyObject(values));

    _state.watch = !!_options.shouldUnregister;
    _state.keepIsValid = !!keepStateOptions.keepIsValid;
    _state.action = false;
    _state.actionArrayLengths.clear();
    _state.fieldArrayTriggers.clear();
    _dirtyFieldsStale = false;

    if (!keepStateOptions.keepErrors) {
      if (!isEmptyObject(_formState.errors)) {
        _errorsClearedVersion = _versions.reset;
      }
      clearCustomValidity(fieldRefs);
      _formState.errors = {};
    }

    _subjects.state.next({
      submitCount: keepStateOptions.keepSubmitCount
        ? _formState.submitCount
        : 0,
      isDirty: keepStateOptions.keepDirty
        ? _formState.isDirty
        : keepStateOptions.keepValues ||
            (keepStateOptions.keepDirtyValues &&
              !isEmptyObject(_formState.dirtyFields))
          ? _getDirty()
          : !!(
              keepStateOptions.keepDefaultValues &&
              formValues &&
              !deepEqual(formValues, _defaultValues, {
                loose: true,
              })
            ),
      isSubmitted: keepStateOptions.keepIsSubmitted
        ? _formState.isSubmitted
        : false,
      dirtyFields: (keepStateOptions.keepDirtyValues
        ? keepStateOptions.keepDefaultValues && _formValues
          ? getDirtyFields(
              _defaultValues,
              _formValues,
              undefined,
              fieldRefs,
              fieldArrayNames,
            )
          : _formState.dirtyFields
        : !keepStateOptions.keepValues &&
            keepStateOptions.keepDefaultValues &&
            formValues
          ? getDirtyFields(
              _defaultValues,
              formValues,
              undefined,
              fieldRefs,
              fieldArrayNames,
            )
          : keepStateOptions.keepDirty
            ? _formState.dirtyFields
            : keepStateOptions.keepValues
              ? getDirtyFields(
                  _defaultValues,
                  _formValues,
                  undefined,
                  fieldRefs,
                  fieldArrayNames,
                )
              : {}) as typeof _formState.dirtyFields,
      touchedFields: keepStateOptions.keepTouched
        ? _formState.touchedFields
        : {},
      ...(!keepStateOptions.keepIsValidating &&
      (_formState.isValidating || !isEmptyObject(_formState.validatingFields))
        ? { validatingFields: {}, isValidating: false }
        : null),
      errors: keepStateOptions.keepErrors ? _formState.errors : {},
      isSubmitSuccessful: keepStateOptions.keepIsSubmitSuccessful
        ? _formState.isSubmitSuccessful
        : false,
      isSubmitting: _formState.isSubmitting,
      defaultValues: _defaultValues as FormState<TFieldValues>['defaultValues'],
    });
  };

  const reset: UseFormReset<TFieldValues> = (formValues, keepStateOptions) => {
    const values = isFunction(formValues)
      ? formValues(_formValues)
      : formValues;
    const resetOptions = {
      ..._options.resetOptions,
      ...keepStateOptions,
    };
    _activeSubmitCount = 0;
    _submitEpoch++;
    _formState.isSubmitting = false;
    _reset(values, resetOptions);

    if (
      _state.mount &&
      !resetOptions.keepValues &&
      (resetOptions.keepFieldsRef || resetOptions.keepDirtyValues)
    ) {
      _setValid();
    }
  };

  const setFocus: UseFormSetFocus<TFieldValues> = (name, options = {}) => {
    const getFieldRef = () => {
      const field: Field | undefined = get(_fields, name);
      const ref = getFocusableRef(field && field._f);
      return ref && ref.focus ? (ref as HTMLInputElement) : undefined;
    };

    if (getFieldRef()) {
      setTimeout(() => {
        const fieldRef = getFieldRef();
        if (!fieldRef) {
          return;
        }

        fieldRef.focus();
        options.shouldSelect &&
          isFunction(fieldRef.select) &&
          fieldRef.select();
      });
    }
  };

  const _setFormState = (
    updatedFormState: Partial<FormState<TFieldValues>> & {
      name?: InternalFieldName;
      type?: EventType;
      values?: TFieldValues;
    },
  ) => {
    // `name`, `type`, and `values` describe the event that produced this
    // update, not the form's persisted state (they aren't part of
    // `FormState`). Merging them in would leak a stale `name`/`type` from
    // one event into a later, unrelated notification that doesn't specify
    // its own.
    const { name, type, values, ...formState } = updatedFormState;

    if (Object.keys(formState).length) {
      _formState = {
        ..._formState,
        ...formState,
      };
    }
  };

  _subjects.state.subscribe({ next: _setFormState });

  const _resetDefaultValues = () => {
    if (!isFunction(_options.defaultValues)) {
      return false;
    }

    const request = { cancelled: false };
    _pendingDefaultValues = request;

    return _options.defaultValues().then((values: TFieldValues) => {
      if (_pendingDefaultValues !== request) {
        return;
      }

      _pendingDefaultValues = undefined;

      if (!request.cancelled) {
        reset(values, _options.resetOptions);
      }

      _subjects.state.next({ isLoading: false });
    });
  };

  const resetDefaultValues: UseFormResetDefaultValues<TFieldValues> = (
    values,
    options = {},
  ) => {
    if (_pendingDefaultValues) {
      _pendingDefaultValues.cancelled = true;
    }
    _defaultValues = cloneObject(values);

    if (!options.keepDirty) {
      const newDirtyFields = getDirtyFields(
        _defaultValues,
        _formValues,
        undefined,
        _fields,
        _names.array,
      );
      _formState.dirtyFields = newDirtyFields as typeof _formState.dirtyFields;
      _formState.isDirty = !isEmptyObject(newDirtyFields);
    }

    if (!options.keepIsValid) {
      _setValid();
    }

    _subjects.state.next({
      ..._formState,
      defaultValues: _defaultValues as FormState<TFieldValues>['defaultValues'],
    });
  };

  const methods = {
    control: {
      register,
      unregister,
      getFieldState,
      handleSubmit,
      setError,
      _subscribe,
      _runSchema,
      _updateIsValidating,
      _focusError,
      _getWatch,
      _getDirty,
      _setValid,
      _setFieldArray,
      _setDisabledField,
      _setErrors,
      _getFieldArray,
      _reset,
      _resetDefaultValues,
      _removeUnmounted,
      _disableForm,
      _subjects,
      _proxyFormState,
      get _fields() {
        return _fields;
      },
      get _formValues() {
        return _formValues;
      },
      get _state() {
        return _state;
      },
      set _state(value) {
        _state = value;
      },
      get _defaultValues() {
        return _defaultValues;
      },
      get _names() {
        return _names;
      },
      set _names(value) {
        _names = value;
      },
      get _formState() {
        return _formState;
      },
      get _options() {
        return _options;
      },
      set _options(value) {
        _options = withDefaultOptions({
          ..._options,
          ...value,
        });
        _validationModeBeforeSubmit = getValidationModes(_options.mode);
        _validationModeAfterSubmit = getValidationModes(
          _options.reValidateMode,
        );
        shouldDisplayAllAssociatedErrors =
          _options.criteriaMode === VALIDATION_MODE.all;
      },
    },
    subscribe,
    trigger,
    register,
    handleSubmit,
    watch,
    setValue,
    setValues,
    getValues,
    getErrors,
    reset,
    resetField,
    resetDefaultValues,
    clearErrors,
    unregister,
    setError,
    setFocus,
    getFieldState,
  };

  const formControl = Object.assign(methods, {
    select: createSelect<TFieldValues, TContext, TTransformedValues>(methods),
  });

  return {
    ...formControl,
    formControl,
  };
}
