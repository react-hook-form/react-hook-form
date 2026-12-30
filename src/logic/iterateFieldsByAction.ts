import type { Field, FieldRefs, InternalFieldName, Ref } from '../types';
import { get } from '../utils';
import isHTMLElement from '../utils/isHTMLElement';
import isObject from '../utils/isObject';

const iterateFieldsByAction = (
  fields: FieldRefs,
  action: (ref: Ref, name: string, _f: Field['_f']) => 1 | undefined | void,
  fieldsNames?: Set<InternalFieldName> | InternalFieldName[] | 0,
) => {
  for (const key of fieldsNames || Object.keys(fields)) {
    if (key === '_f') {
      continue;
    }

    const field = (fieldsNames ? get(fields, key) : fields[key]) as
      | Partial<Field>
      | undefined;

    if (field) {
      const { _f } = field;

      if (_f) {
        const groupRef = _f.refs?.find(
          (ref) => (!isHTMLElement(ref) || ref.isConnected) && !ref.disabled,
        );
        if (groupRef && action(groupRef, _f.name, _f)) {
          return true;
        } else if (_f.ref && action(_f.ref, _f.name, _f)) {
          return true;
        } else {
          if (iterateFieldsByAction(field as FieldRefs, action)) {
            return true;
          }
        }
      } else if (isObject(field) || Array.isArray(field)) {
        if (iterateFieldsByAction(field as FieldRefs, action)) {
          return true;
        }
      }
    }
  }
  return;
};
export default iterateFieldsByAction;
