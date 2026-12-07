import React, { useMemo } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { SRI_LANKAN_PHONE_REGEX, getSriLankanPhoneError } from '@/constants/booking';

export interface PhoneInputProps {
  id?: string;
  label?: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  placeholder?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  disabled?: boolean;
}

export default function PhoneInput({
  id = 'phone-input',
  label = 'Phone Number (Sri Lanka)',
  required = true,
  value,
  onChange,
  onBlur,
  placeholder = '07XXXXXXXX',
  helperText = 'Must be 10 digits starting with 07.',
  error,
  leftIcon,
  disabled = false,
}: PhoneInputProps) {
  const trimmed = value.trim();
  const isValid = useMemo(() => SRI_LANKAN_PHONE_REGEX.test(trimmed), [trimmed]);
  const hasValue = value.length > 0;

  const displayedError = useMemo(() => {
    if (error) return error;
    if (hasValue && !isValid) {
      return getSriLankanPhoneError(value, label);
    }
    return undefined;
  }, [error, hasValue, isValid, label, value]);

  let stateClasses = 'border-slate-200 bg-white focus:border-blue-500 focus:ring-blue-500/20';
  if (displayedError) {
    stateClasses = 'border-rose-300 bg-rose-50/20 focus:border-rose-500 focus:ring-rose-500/20';
  } else if (hasValue && isValid) {
    stateClasses = 'border-emerald-300 bg-emerald-50/20 focus:border-emerald-500 focus:ring-emerald-500/20';
  }

  return (
    <div className="w-full space-y-1">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <div className="absolute left-3.5 pointer-events-none text-slate-400">
            {leftIcon}
          </div>
        )}

        <input
          id={id}
          type="tel"
          inputMode="tel"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          maxLength={15}
          aria-invalid={Boolean(displayedError)}
          aria-describedby={displayedError ? `${id}-error` : undefined}
          className={`w-full py-2.5 rounded-xl border text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
            leftIcon ? 'pl-10' : 'pl-3.5'
          } pr-9 ${stateClasses}`}
        />

        <div className="absolute right-3 pointer-events-none">
          {(hasValue || Boolean(displayedError)) &&
            (isValid && !displayedError ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-label="Valid phone number" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-500" aria-label="Invalid phone number" />
            ))}
        </div>
      </div>

      {displayedError ? (
        <p id={`${id}-error`} role="alert" className="text-[11px] text-rose-600 font-medium">
          {displayedError}
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-slate-400">{helperText}</p>
      ) : null}
    </div>
  );
}

