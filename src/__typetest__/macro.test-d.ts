import { field } from '../macro';
import type { UseFormReturn } from '../types';
import { useFormContext } from '../useFormContext';

declare const form: UseFormReturn<{ raw: string }, unknown, { value: number }>;
field(form, 'raw');

function ContextField() {
  field(useFormContext<{ raw: string }, unknown, { value: number }>(), 'raw');
}
void ContextField;
