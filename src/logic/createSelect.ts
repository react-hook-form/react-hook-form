import type {
  Control,
  FieldValues,
  FormState,
  GetValuesConfig,
  RegisterOptions,
  SetValueConfig,
  TriggerConfig,
  UseFormReturn,
  UseFormSelect,
} from '../types';
import cloneObject from '../utils/cloneObject';
import convertToArrayPayload from '../utils/convertToArrayPayload';
import deepEqual from '../utils/deepEqual';
import get from '../utils/get';
import has from '../utils/has';
import isAsyncFunction from '../utils/isAsyncFunction';
import isEmptyObject from '../utils/isEmptyObject';
import isFunction from '../utils/isFunction';
import isObject from '../utils/isObject';
import isPlainObject from '../utils/isPlainObject';
import isString from '../utils/isString';
import isUndefined from '../utils/isUndefined';
import set from '../utils/set';
import stringToPath from '../utils/stringToPath';

import getFormStateSnapshot from './getFormStateSnapshot';
import getProxyFormState from './getProxyFormState';
import hasOwnError from './hasOwnError';
import shouldSubscribeByName from './shouldSubscribeByName';

type Template = string | Record<string, string> | Template[];

type Entries = [string, string][];

export type Scope = {
  control: Control<any, any, any>;
  path: string;
  template?: Template;
  entries?: Entries;
  isItem?: boolean;
  sub?: (name: Names) => unknown;
  resolve?: (name: Names) => Names;
  getValues?: (name: Names) => unknown;
};

type Names = string | readonly string[] | undefined;

type SelectMethods = Omit<UseFormReturn<any, any, any>, 'formState' | 'select'>;

type Method = (...args: any[]) => any;

const scopes = new WeakMap<object, Scope>();

const scopedFormStates = new WeakMap<object, FormState<FieldValues>>();

const isName = (value: unknown): value is string | readonly string[] =>
  isString(value) || Array.isArray(value);

const splitName = (name: string): [string, string] => {
  const index = name.indexOf('.');

  return index < 0 ? [name, ''] : [name.slice(0, index), name.slice(index + 1)];
};

const joinName = (path: string, name?: string | number) =>
  isUndefined(name) || name === ''
    ? path
    : path
      ? `${path}.${name}`
      : String(name);

const stripName = (prefix: string, name?: string) =>
  !prefix
    ? name
    : name === prefix
      ? ''
      : name && name.startsWith(prefix + '.')
        ? name.slice(prefix.length + 1)
        : undefined;

const getEntries = (template: Template): Entries =>
  isString(template) ? [['', template]] : (Object.entries(template) as Entries);

const remap = (entries: Entries, name: string, isReverse?: boolean) => {
  for (const entry of entries) {
    const rest = stripName(entry[isReverse ? 1 : 0], name);

    if (!isUndefined(rest)) {
      return joinName(entry[isReverse ? 0 : 1], rest);
    }
  }

  return isReverse ? undefined : name;
};

const move = (
  value: any,
  entries: Entries,
  isReverse?: boolean,
  base?: any,
) => {
  let result: any = base ? cloneObject(base) : {};
  const source = Array.isArray(value) ? { ...value } : value;

  for (const [key, target] of entries) {
    const [from, to] = isReverse ? [key, target] : [target, key];
    const item = from ? get(source, from) : value;

    (isUndefined(item) && !base && to) ||
      (to ? set(result, to, item) : (result = item));
  }

  return result;
};

export const mapEntries = (scope: Scope, values: unknown[]) =>
  move(
    values,
    scope.entries!.map(([key], index) => [key, String(index)]),
  );

export const mapItems = (
  scope: Scope | undefined,
  value: any,
  isReverse?: boolean,
  base?: any,
): any => {
  if (!scope || !scope.isItem || isUndefined(value)) {
    return value;
  }

  if (!Array.isArray(value)) {
    return move(value, scope.entries!, isReverse, base);
  }

  const rows = Array.isArray(base) ? base : [];
  const isMatch = (row: unknown, item: unknown) =>
    !isUndefined(row) && deepEqual(move(row, scope.entries!), item);
  const sources: number[] = value.map((item, index) =>
    isMatch(rows[index], item) ? index : -1,
  );
  const claimed = new Set(sources);

  value.forEach((item, index) => {
    if (sources[index] < 0) {
      sources[index] = rows.findIndex(
        (row, rowIndex) => !claimed.has(rowIndex) && isMatch(row, item),
      );
      claimed.add(sources[index]);
    }
  });

  if (rows.some((row, index) => !isUndefined(row) && !claimed.has(index))) {
    sources.forEach((source, index) => {
      while (source < 0 && index >= 0) {
        const holder = sources.indexOf(index);
        sources[index] = index;
        index = holder;
      }
    });
  }

  return Object.assign(
    value.map((item, index) => {
      const row = rows[sources[index]];

      return isUndefined(item) && !row
        ? item
        : move(item, scope.entries!, isReverse, row);
    }),
    'root' in value && { root: value.root },
  );
};

const resolveName = (
  { path, entries, isItem }: Scope,
  name?: string | number,
) => {
  if (isUndefined(name) || !entries) {
    return joinName(path, name);
  }

  const [index, rest] = splitName(String(name));

  return joinName(
    path,
    isItem
      ? joinName(index, remap(entries, rest))
      : remap(entries, String(name)),
  );
};

const relativeName = ({ path, entries, isItem }: Scope, name?: string) => {
  const relative = stripName(path, name);

  if (isUndefined(relative) || !entries) {
    return relative;
  }

  if (!isItem) {
    return remap(entries, relative, true);
  }

  const [index, rest] = splitName(relative);
  const itemName = rest && remap(entries, rest, true);

  return isUndefined(itemName) ? itemName : joinName(index, itemName);
};

const getScopeNames = ({ path, entries, isItem }: Scope) =>
  entries && !isItem
    ? entries.map(([, name]) => joinName(path, name))
    : path || undefined;

const matchesScope = (names: Names, name?: string, relative?: string) =>
  !isUndefined(relative) || shouldSubscribeByName(names, name, true);

const matchesNames = (names: Names, name = '') =>
  shouldSubscribeByName(names, name, true) ||
  convertToArrayPayload(names).some(
    (fieldName) => !isUndefined(stripName(fieldName as string, name)),
  );

export const scopeNames = <T extends Names>(scope: Scope, names: T): T =>
  (isUndefined(names)
    ? getScopeNames(scope)
    : Array.isArray(names)
      ? names.map((name) => resolveName(scope, name))
      : resolveName(scope, names as string)) as T;

// Child errors contain nested objects and, optionally, their own validation details.
const isErrorTree = (value: unknown) =>
  Array.isArray(value) ||
  (isObject(value) &&
    isPlainObject(value) &&
    Object.entries(value).every(
      ([key, item]) =>
        isUndefined(item) ||
        isObject(item) ||
        (Array.isArray(item) && !item.some(isString)) ||
        hasOwnError({ [key]: item }),
    ));

const moveError = (value: unknown, entries: Entries) => {
  if (!isObject(value)) {
    return value;
  }

  // Map only child errors, then let selected aliases override the row's error.
  const fields: Record<string, unknown> = Object.create(null);
  const own: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    (isErrorTree(item) ? fields : own)[key] = item;
  }

  const selected = move(fields, entries);
  return entries[0]?.[0] === '' ? selected : { ...own, ...selected };
};

export const pick = (scope: Scope, value: unknown, isError = false) => {
  const scopedValue = scope.path ? get(value, scope.path) : value;

  if (isError && scope.entries && !isUndefined(scopedValue)) {
    if (!scope.isItem) {
      return moveError(scopedValue, scope.entries);
    }

    const errors: Record<string, unknown> = Object.assign(
      Array.isArray(scopedValue) ? new Array(scopedValue.length) : {},
      scopedValue,
    );

    for (const key of Object.keys(errors)) {
      if (!isNaN(+key)) {
        errors[key] = moveError(errors[key], scope.entries);
      }
    }

    return errors;
  }

  return scope.entries && !scope.isItem
    ? move(scopedValue, scope.entries)
    : mapItems(scope, scopedValue);
};

export const scopeRules = <T>(
  scope: Scope | undefined,
  rules: T,
  isLeaf?: boolean,
): T => {
  if (!scope || !rules) {
    return rules;
  }

  const { deps, validate } = rules as RegisterOptions;
  const wrap = (fn: Method) => {
    const scoped = (value: unknown, values: unknown) =>
      fn(
        isLeaf ? mapItems(scope, value) : value,
        isLeaf ? { '': pick(scope, values) } : pick(scope, values),
      );

    return isAsyncFunction(fn)
      ? async (value: unknown, values: unknown) => scoped(value, values)
      : scoped;
  };

  return {
    ...rules,
    deps: deps && scopeNames(scope, deps),
    validate: isFunction(validate)
      ? wrap(validate)
      : validate &&
        Object.fromEntries(
          Object.entries(validate).map(([key, fn]) => [key, wrap(fn)]),
        ),
  };
};

export const resolveScope = <TControl, TName extends Names>(
  control: TControl,
  name: TName,
): [TControl, TName, Scope?, TName?] => {
  const scope = control && scopes.get(control);
  const relative = (name === '' ? undefined : name) as TName;
  const sub = scope && scope.sub && scope.sub(relative);

  return sub
    ? resolveScope(sub as TControl, undefined as TName)
    : scope
      ? [
          scope.control as TControl,
          scope.resolve!(relative) as TName,
          scope,
          relative,
        ]
      : [control, name, undefined, name];
};

export const scopeDefaultValue = (
  scope: Scope | undefined,
  names: Names,
  defaultValue: unknown,
) =>
  scope && !names && scope.isItem
    ? mapItems(scope, defaultValue, true)
    : scope &&
        !isUndefined(defaultValue) &&
        (Array.isArray(names) || (!names && scope.entries))
      ? move(
          defaultValue,
          Array.isArray(names)
            ? names.map((name) => [name, resolveName(scope, name)])
            : scope.entries!.map(([key, name]) => [
                key,
                joinName(scope.path, name),
              ]),
          true,
        )
      : defaultValue;

const getValidatingFlags = (flags: any, path: string) =>
  stringToPath(path).reduce(
    (value, key) => (value === true ? true : has(value, key) && value[key]),
    flags,
  );

const hasValidation = (flags: unknown) => !!flags && !isEmptyObject(flags);

export const scopeFormState = <T extends Record<string, any>>(
  formState: T,
  scope: Scope | undefined,
  control: Pick<Control, '_state' | '_formValues' | '_defaultValues'>,
): T => {
  if (!scope || (!scope.path && !scope.entries)) {
    return formState;
  }

  const result = {} as T;
  const empty = {};

  for (const key of Object.getOwnPropertyNames(formState)) {
    Object.defineProperty(result, key, {
      enumerable: formState.propertyIsEnumerable(key),
      get: () => {
        switch (key) {
          case 'errors':
          case 'dirtyFields':
          case 'touchedFields':
          case 'validatingFields':
            return pick(scope, formState[key], key === 'errors') || empty;
          case 'isDirty':
            formState.isDirty;
            formState.dirtyFields;
            return !deepEqual(
              pick(
                scope,
                control._state.mount
                  ? control._formValues
                  : control._defaultValues,
              ),
              pick(scope, control._defaultValues),
            );
          case 'isValidating': {
            const flags = getValidatingFlags(
              formState.validatingFields,
              scope.path,
            );
            const { entries } = scope;
            if (!entries) {
              return hasValidation(flags);
            }

            const matches = (item: unknown) =>
              entries.some(([, name]) =>
                hasValidation(getValidatingFlags(item, name)),
              );

            return scope.isItem && Array.isArray(flags)
              ? flags.some(matches)
              : matches(flags);
          }
          case 'defaultValues':
          case 'values':
            return pick(scope, formState[key]);
          case 'name':
            return relativeName(scope, formState.name);
          default:
            return formState[key];
        }
      },
    });
  }

  scopedFormStates.set(result, formState as unknown as FormState<FieldValues>);

  return result;
};

const rebaseTemplate = (
  template: Template,
  entries?: Entries,
  isItem?: boolean,
): Template =>
  !entries
    ? template
    : Array.isArray(template)
      ? [rebaseTemplate(template[0], entries)]
      : Object.fromEntries(
          getEntries(template).map(([key, name]) => [
            key,
            resolveName({ path: '', entries, isItem } as Scope, name),
          ]),
        );

const getFormState = (control: Control<any, any, any>) =>
  getProxyFormState(getFormStateSnapshot(control), control);

export default <TFieldValues extends FieldValues, TContext, TTransformedValues>(
  formMethods: Omit<
    UseFormReturn<TFieldValues, TContext, TTransformedValues>,
    'formState' | 'select'
  >,
): UseFormSelect<TFieldValues, TContext, TTransformedValues> => {
  const methods = formMethods as unknown as SelectMethods;
  const control = methods.control;
  const cache = new Map<string, unknown>();

  const getSelection = (path: string, template?: Template) => {
    if (isString(template)) {
      path = joinName(path, template);
      template = undefined;
    }

    const key = template
      ? path +
        JSON.stringify(template, (_, value) =>
          isObject(value)
            ? Object.fromEntries(Object.entries(value).sort())
            : value,
        )
      : path;

    if (!cache.has(key)) {
      const isItem = Array.isArray(template);

      cache.set(
        key,
        createSelection({
          control,
          path,
          template,
          entries: template
            ? getEntries(isItem ? (template as Template[])[0] : template)
            : undefined,
          isItem,
        }),
      );
    }

    return cache.get(key);
  };

  const createSelection = (scope: Scope) => {
    const { path, template, entries, isItem } = scope;
    const resolve = (name: unknown): Names =>
      isItemIndex(name)
        ? getScopeNames(scopes.get(selectName(name).control)!)
        : Array.isArray(name)
          ? name.flatMap((name) => resolve(name) as string | string[])
          : scopeNames(scope, isName(name) ? name : undefined);
    const withOptionalName =
      (method: Method) =>
      (name?: unknown, ...args: unknown[]) =>
        isString(name)
          ? method(resolveName(scope, name), ...args)
          : method(path, name, ...args);
    const register = (name?: unknown, options?: RegisterOptions) =>
      isString(name)
        ? methods.register(resolveName(scope, name), scopeRules(scope, options))
        : methods.register(
            path,
            scopeRules(scope, name as RegisterOptions, true),
          );
    const setError = withOptionalName(methods.setError);
    const getFieldState = (
      name?: unknown,
      formState?: FormState<FieldValues>,
    ) =>
      methods.getFieldState(
        resolveName(scope, name as string | undefined),
        (formState && scopedFormStates.get(formState)) || formState,
      );
    const unregister = (name?: unknown, options?: unknown) =>
      methods.unregister(
        resolve(name),
        (isObject(name) ? name : options) as never,
      );
    const scopedControl =
      path || entries
        ? Object.assign(Object.create(control), {
            register,
            unregister,
            getFieldState,
            setError,
          })
        : control;
    const self = () => selection;

    scopedControl !== control && scopes.set(scopedControl, scope);

    const isItemIndex = (name: unknown): name is string =>
      !!isItem && isString(name) && !splitName(name)[1];

    const selectName = (name: string): any => {
      const [index, rest] = splitName(name);

      return isItem
        ? rest
          ? selectName(index).select(rest)
          : getSelection(joinName(path, index), (template as Template[])[0])
        : getSelection(resolveName(scope, name));
    };

    scope.sub = (name) => isItemIndex(name) && selectName(name).control;

    const read =
      (key: 'getValues' | 'getErrors') =>
      (name?: unknown, config?: GetValuesConfig): unknown =>
        isItemIndex(name)
          ? selectName(name)[key](undefined, config)
          : isItem && Array.isArray(name)
            ? name.map((name) => selection[key](name, config))
            : isName(name)
              ? (methods[key] as Method)(scopeNames(scope, name), config)
              : pick(
                  scope,
                  (methods[key] as Method)(undefined, config),
                  key === 'getErrors',
                );

    const selection = {
      name: path,
      select: (name?: unknown) =>
        isUndefined(name)
          ? selection
          : Array.isArray(name) && entries && !isItem
            ? getSelection(resolveName(scope, ''), name)
            : isObject(name) || Array.isArray(name)
              ? getSelection(
                  path,
                  rebaseTemplate(name as Template, entries, isItem),
                )
              : selectName(String(name)),
      control: scopedControl,
      get formState() {
        return scopeFormState(getFormState(control), scope, control);
      },
      register,
      unregister,
      setError,
      getFieldState,
      getValues: read('getValues'),
      getErrors: read('getErrors'),
      clearErrors: (name?: unknown) => methods.clearErrors(resolve(name)),
      trigger: (name?: unknown, options?: TriggerConfig) =>
        methods.trigger(
          resolve(name),
          isObject(name) ? (name as TriggerConfig) : options,
        ),
      resetField: withOptionalName((name: string, options) => {
        const value = options && options.defaultValue;

        if (isItem && entries && !isUndefined(value)) {
          const base = get(control._defaultValues, name);

          if (name === path && Array.isArray(value)) {
            options = {
              ...options,
              defaultValue: mapItems(scope, value, true, base),
            };
          } else if (name !== path && isItemIndex(stripName(path, name))) {
            const item = move(value, entries, true, base);
            options = { ...options, defaultValue: item };
          }
        }

        methods.resetField(name, options);
      }),
      setFocus: withOptionalName(methods.setFocus),
      setValue: (name: string, value: unknown, options?: SetValueConfig) =>
        isItemIndex(name)
          ? selectName(name).setValues(value, options)
          : methods.setValue(resolveName(scope, name), value, options),
      setValues: (
        values: FieldValues | ((values: FieldValues) => FieldValues),
        options?: SetValueConfig,
      ) => {
        const current = pick(scope, methods.getValues());
        const next = isFunction(values) ? values(current) : values;
        const merged = isObject(current) ? { ...current, ...next } : next;

        if (!path && !entries) {
          return methods.setValues(merged, options);
        }

        for (const [name, value] of entries && !isItem
          ? entries
              .filter(([key]) => !key || has(next, key))
              .map(([key, target]) => [
                joinName(path, target),
                key ? get(merged, key) : merged,
              ])
          : [[path, mapItems(scope, merged, true, methods.getValues(path))]]) {
          if (
            !deepEqual(methods.getValues(name), value) ||
            (options &&
              (options.shouldValidate ||
                options.shouldDirty ||
                options.shouldTouch))
          ) {
            methods.setValue(name, value, options);
          }
        }
      },
      watch: (name?: unknown, defaultValue?: unknown): unknown => {
        if (isItemIndex(name)) {
          return selectName(name).watch(undefined, defaultValue);
        }

        if (Array.isArray(name)) {
          return name.map((name) =>
            selection.watch(name, defaultValue && get(defaultValue, name)),
          );
        }

        if (isFunction(name)) {
          const names = getScopeNames(scope);

          return methods.watch((values, info) => {
            const scoped = pick(scope, values);
            const relative = relativeName(scope, info.name);

            matchesScope(names, info.name, relative) &&
              name(scoped, { ...info, name: relative, values: scoped });
          });
        }

        const value = (methods.watch as Method)(
          resolve(name),
          scopeDefaultValue(
            scope,
            isName(name) ? name : undefined,
            defaultValue,
          ),
        );

        return entries && !isName(name)
          ? pick(scope, methods.getValues())
          : value;
      },
      subscribe: (props: Parameters<UseFormReturn['subscribe']>[0]) => {
        const names = scopeNames(scope, props.name);

        return methods.subscribe({
          ...props,
          name: names,
          formState:
            (path || entries) && props.formState?.isDirty
              ? { ...props.formState, dirtyFields: true }
              : props.formState,
          callback: (data) => {
            const scoped = scopeFormState(data, scope, control);

            (props.name
              ? matchesNames(names, data.name)
              : matchesScope(names, data.name, scoped.name)) &&
              props.callback(scoped);
          },
        });
      },
      map: <T, R>(
        fields: T[],
        callback: (
          field: T,
          selection: unknown,
          index: number,
          fields: T[],
          origin: unknown,
        ) => R,
      ) =>
        fields.map((field, index) =>
          callback(field, selectName(String(index)), index, fields, selection),
        ),
      narrow: self,
      cast: self,
    };

    scope.resolve = resolve;
    scope.getValues = selection.getValues;

    return selection;
  };

  return (getSelection('') as { select: unknown }).select as UseFormSelect<
    TFieldValues,
    TContext,
    TTransformedValues
  >;
};
