import type * as Babel from '@babel/core';

const MACRO_MODULE = 'react-hook-form/macro';
const DECIMAL_SEGMENT = /^\d+$/;
const LOWERCASE_ELEMENT = /^[a-z]/;
const MOVED_ATTRIBUTES = ['required', 'min', 'max', 'minLength', 'maxLength'];
const NAMED_IMPORT_ERROR =
  'Use the named import { field } from react-hook-form/macro.';
const DUPLICATE_ERROR = 'One element can have one field call only.';
const USAGE_ERROR = 'field must only be called in a JSX spread attribute.';
const SIDE_EFFECT_ERROR =
  'field form and name must have no side effects; put the value in a constant first.';
const FORM_ERROR =
  'field argument 1 must be an identifier or member expression.';
const ARGUMENT_ERROR =
  'field expects a form, a field name expression, and an optional register options expression.';
const ATTRIBUTE_ERROR =
  'field validation attributes must contain an expression.';

type Types = typeof Babel.types;
type Binding = NonNullable<ReturnType<Babel.NodePath['scope']['getBinding']>>;
type Call = Babel.NodePath<Babel.types.CallExpression>;

function findFieldCall(reference: Babel.NodePath) {
  const call = reference.parentPath;
  if (
    !call?.isCallExpression() ||
    call.get('callee') !== reference ||
    !call.parentPath.isJSXSpreadAttribute() ||
    !call.parentPath.parentPath.isJSXOpeningElement()
  ) {
    return;
  }
  return {
    call,
    spread: call.parentPath.node,
    opening: call.parentPath.parentPath,
  };
}

function checkDuplicateCalls(binding: Binding, elements: Set<object>) {
  for (const reference of binding.referencePaths) {
    const field = findFieldCall(reference);
    if (!field) {
      continue;
    }
    if (elements.has(field.opening.node)) {
      throw field.opening.buildCodeFrameError(DUPLICATE_ERROR);
    }
    elements.add(field.opening.node);
  }
}

function findFieldSpecifiers(
  path: Babel.NodePath<Babel.types.ImportDeclaration>,
  t: Types,
  elements: Set<object>,
) {
  const fields = [];
  for (const specifier of path.get('specifiers')) {
    if (!specifier.isImportSpecifier()) {
      throw path.buildCodeFrameError(NAMED_IMPORT_ERROR);
    }
    if (!t.isIdentifier(specifier.node.imported, { name: 'field' })) {
      continue;
    }
    const binding = path.scope.getBinding(specifier.node.local.name)!;
    checkDuplicateCalls(binding, elements);
    fields.push({ specifier, binding });
  }
  return fields;
}

function findFieldImports(
  program: Babel.NodePath<Babel.types.Program>,
  t: Types,
) {
  const imports = [];
  const elements = new Set<object>();
  for (const path of program.get('body')) {
    if (
      !path.isImportDeclaration() ||
      path.node.source.value !== MACRO_MODULE
    ) {
      continue;
    }
    imports.push({ path, fields: findFieldSpecifiers(path, t, elements) });
  }
  return imports;
}

function checkSideEffects(
  argument: Babel.types.Node | undefined,
  call: Call,
  t: Types,
) {
  if (!argument) {
    return;
  }
  t.traverseFast(argument, (node) => {
    if (
      t.isCallExpression(node) ||
      t.isOptionalCallExpression(node) ||
      t.isNewExpression(node) ||
      t.isUpdateExpression(node) ||
      t.isAssignmentExpression(node) ||
      t.isAwaitExpression(node) ||
      t.isYieldExpression(node) ||
      t.isTaggedTemplateExpression(node)
    ) {
      throw call.buildCodeFrameError(SIDE_EFFECT_ERROR);
    }
  });
}

function checkArguments(call: Call, t: Types) {
  const [form, name, options] = call.node.arguments;
  checkSideEffects(form, call, t);
  checkSideEffects(name, call, t);
  let checkedForm = form;
  while (
    t.isTSNonNullExpression(checkedForm) ||
    t.isTSAsExpression(checkedForm) ||
    t.isTSSatisfiesExpression(checkedForm) ||
    t.isParenthesizedExpression(checkedForm)
  ) {
    checkedForm = checkedForm.expression;
  }
  if (
    !t.isExpression(form) ||
    (!t.isIdentifier(checkedForm) && !t.isMemberExpression(checkedForm))
  ) {
    throw call.buildCodeFrameError(FORM_ERROR);
  }
  if (
    !t.isExpression(name) ||
    (options && !t.isExpression(options)) ||
    call.node.arguments.length > 3
  ) {
    throw call.buildCodeFrameError(ARGUMENT_ERROR);
  }
  return { form, name, options };
}

function validationValue(attr: Babel.types.JSXAttribute, call: Call, t: Types) {
  let value = t.isJSXExpressionContainer(attr.value)
    ? attr.value.expression
    : attr.value;
  if (t.isJSXEmptyExpression(value)) {
    throw call.buildCodeFrameError(ATTRIBUTE_ERROR);
  }
  if (t.isStringLiteral(attr.value)) {
    value = t.stringLiteral(attr.value.value);
  }
  if (
    t.isStringLiteral(value) &&
    t.isJSXIdentifier(attr.name) &&
    ['minLength', 'maxLength'].includes(attr.name.name) &&
    value.value.trim() !== '' &&
    Number.isFinite(Number(value.value))
  ) {
    value = t.numericLiteral(Number(value.value));
  }
  return value ?? t.booleanLiteral(true);
}

function moveValidationAttributes(
  opening: Babel.types.JSXOpeningElement,
  call: Call,
  t: Types,
) {
  const moved: Babel.types.ObjectProperty[] = [];
  if (
    !t.isJSXIdentifier(opening.name) ||
    !LOWERCASE_ELEMENT.test(opening.name.name)
  ) {
    return moved;
  }
  opening.attributes = opening.attributes.filter((attr) => {
    if (
      !t.isJSXAttribute(attr) ||
      !t.isJSXIdentifier(attr.name) ||
      !MOVED_ATTRIBUTES.includes(attr.name.name)
    ) {
      return true;
    }
    moved.push(
      t.objectProperty(
        t.identifier(attr.name.name),
        validationValue(attr, call, t),
      ),
    );
    return false;
  });
  return moved;
}

function formMember(form: Babel.types.Expression, property: string, t: Types) {
  return t.memberExpression(t.cloneNode(form, true), t.identifier(property));
}

function makeRegisterCall(
  args: ReturnType<typeof checkArguments>,
  moved: Babel.types.ObjectProperty[],
  t: Types,
) {
  const { form, name, options } = args;
  const properties = options ? [t.spreadElement(options), ...moved] : moved;
  return t.callExpression(formMember(form, 'register', t), [
    t.cloneNode(name, true),
    ...(options || moved.length ? [t.objectExpression(properties)] : []),
  ]);
}

function staticPathSegments(name: Babel.types.Expression, t: Types) {
  if (t.isStringLiteral(name)) {
    const segments = name.value.split('.');
    return segments.every(Boolean) ? segments : undefined;
  }
  if (!t.isTemplateLiteral(name)) {
    return;
  }
  const segments: (string | Babel.types.Expression)[] = [];
  for (let index = 0; index < name.quasis.length; index++) {
    const text = name.quasis[index].value.cooked;
    if (text == null) {
      return;
    }
    if (
      index > 0 &&
      !text.startsWith('.') &&
      !(index === name.expressions.length && text === '')
    ) {
      return;
    }
    if (
      index < name.expressions.length &&
      !text.endsWith('.') &&
      !(index === 0 && text === '')
    ) {
      return;
    }
    const parts = text.split('.');
    if (index > 0) {
      parts.shift();
    }
    if (index < name.expressions.length) {
      parts.pop();
    }
    if (parts.some((part) => part === '')) {
      return;
    }
    segments.push(...parts);
    const expression = name.expressions[index];
    if (expression && !t.isExpression(expression)) {
      return;
    }
    if (expression) {
      segments.push(expression);
    }
  }
  return segments.length ? segments : undefined;
}

function pathProperty(segment: string | Babel.types.Expression, t: Types) {
  if (typeof segment !== 'string') {
    return { property: t.cloneNode(segment, true), computed: true };
  }
  if (t.isValidIdentifier(segment, false)) {
    return { property: t.identifier(segment), computed: false };
  }
  const property = DECIMAL_SEGMENT.test(segment)
    ? t.numericLiteral(Number(segment))
    : t.stringLiteral(segment);
  return { property, computed: true };
}

function fieldInvalid(
  form: Babel.types.Expression,
  name: Babel.types.Expression,
  t: Types,
) {
  const segments = staticPathSegments(name, t);
  if (!segments) {
    return t.memberExpression(
      t.callExpression(formMember(form, 'getFieldState', t), [
        t.cloneNode(name, true),
        formMember(form, 'formState', t),
      ]),
      t.identifier('invalid'),
    );
  }
  let access: Babel.types.Expression = t.memberExpression(
    formMember(form, 'formState', t),
    t.identifier('errors'),
  );
  for (const [index, segment] of segments.entries()) {
    const { property, computed } = pathProperty(segment, t);
    access =
      index === 0
        ? t.memberExpression(access, property, computed)
        : t.optionalMemberExpression(access, property, computed, true);
  }
  return access;
}

function makeAriaInvalid(
  form: Babel.types.Expression,
  name: Babel.types.Expression,
  t: Types,
) {
  return t.jsxAttribute(
    t.jsxIdentifier('aria-invalid'),
    t.jsxExpressionContainer(
      t.conditionalExpression(
        fieldInvalid(form, name, t),
        t.stringLiteral('true'),
        t.stringLiteral('false'),
      ),
    ),
  );
}

function transformFieldCall(
  field: NonNullable<ReturnType<typeof findFieldCall>>,
  t: Types,
) {
  const { call, spread, opening } = field;
  const args = checkArguments(call, t);
  const moved = moveValidationAttributes(opening.node, call, t);
  call.replaceWith(makeRegisterCall(args, moved, t));
  if (
    opening.node.attributes.some(
      (attr) =>
        t.isJSXAttribute(attr) &&
        t.isJSXIdentifier(attr.name, { name: 'aria-invalid' }),
    )
  ) {
    return;
  }
  opening.node.attributes.splice(
    opening.node.attributes.indexOf(spread) + 1,
    0,
    makeAriaInvalid(args.form, args.name, t),
  );
}

function transformBinding(binding: Binding, t: Types) {
  if (binding.constantViolations.length) {
    throw binding.constantViolations[0].buildCodeFrameError(USAGE_ERROR);
  }
  for (const reference of binding.referencePaths) {
    const field = findFieldCall(reference);
    if (!field) {
      throw reference.buildCodeFrameError(USAGE_ERROR);
    }
    transformFieldCall(field, t);
  }
}

function transformProgram(
  program: Babel.NodePath<Babel.types.Program>,
  t: Types,
) {
  const imports = findFieldImports(program, t);
  for (const { path, fields } of imports) {
    for (const { specifier, binding } of fields) {
      transformBinding(binding, t);
      specifier.remove();
    }
    if (fields.length && !path.node.specifiers.length) {
      path.remove();
    }
  }
}

/**
 * Compiles field bindings into registration and accessibility attributes.
 *
 * @example
 * ```tsx
 * // Input
 * <input {...field(form, 'username')} required />;
 * // Output
 * <input {...form.register('username', { required: true })}
 *   aria-invalid={form.formState.errors.username ? 'true' : 'false'} />;
 * ```
 */
export default function fieldPlugin({
  types: t,
}: Pick<typeof Babel, 'types'>): Babel.PluginObject {
  return {
    visitor: {
      Program: {
        enter(program) {
          transformProgram(program, t);
        },
      },
    },
  };
}
