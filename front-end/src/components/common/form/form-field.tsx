'use client';

import type { AnyFieldApi } from '@tanstack/react-form';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';

interface FormFieldProps {
  field: AnyFieldApi;
  label?: string;
  description?: string;
  placeholder?: string;
  type?: React.HTMLInputTypeAttribute;
  disabled?: boolean;
  children?: (field: AnyFieldApi) => React.ReactNode;
}

export function FormFieldWrapper({
  field,
  label,
  description,
  placeholder,
  type = 'text',
  disabled,
  children,
}: FormFieldProps) {
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field data-invalid={isInvalid}>
      {label && <FieldLabel htmlFor={field.name}>{label}</FieldLabel>}
      {children ? (
        children(field)
      ) : (
        <Input
          id={field.name}
          name={field.name}
          type={type}
          value={field.state.value as string}
          placeholder={placeholder}
          disabled={disabled}
          onBlur={field.handleBlur}
          onChange={(e) => field.handleChange(e.target.value)}
          aria-invalid={isInvalid}
        />
      )}
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && (
        <FieldError
          errors={
            field.state.meta.errors as Array<{ message?: string }> | undefined
          }
        />
      )}
    </Field>
  );
}
