'use client';

import Image from 'next/image';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  Truck,
  UserRound,
} from 'lucide-react';
import api from '@/lib/api';
import { useToast } from '@/components/layout/ToastContext';

type RegistrationRole = 'MERCHANT' | 'COURIER' | 'CUSTOMER';

type FieldName =
  | 'fullName'
  | 'email'
  | 'password'
  | 'confirmPassword'
  | 'phoneNumber'
  | 'businessName'
  | 'registrationNumber'
  | 'vehicleType'
  | 'licensePlate';

type FormValues = Record<FieldName, string>;
type FieldErrors = Partial<Record<FieldName, string>>;

type ApiErrorPayload = {
  detail?: string;
  message?: string;
  errors?: Record<string, string>;
  fieldErrors?: Record<string, string>;
};

const FIELD_ORDER: FieldName[] = [
  'fullName',
  'email',
  'phoneNumber',
  'businessName',
  'registrationNumber',
  'vehicleType',
  'licensePlate',
  'password',
  'confirmPassword',
];

const SRI_LANKAN_PHONE_REGEX = /^(?:\+94|0)[1-9][0-9]{8}$/;
const PERSON_NAME_REGEX = /^(?=.*[A-Za-z])[A-Za-z\s.'-]{2,150}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,100}$/;
const BUSINESS_REG_REGEX = /^[A-Za-z0-9][A-Za-z0-9/-]{2,99}$/;
const LICENSE_PLATE_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9 -]{4,20}$/;

const initialValues: FormValues = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  phoneNumber: '',
  businessName: '',
  registrationNumber: '',
  vehicleType: '',
  licensePlate: '',
};

const fieldLabels: Record<FieldName, string> = {
  fullName: 'Contact person’s full name',
  email: 'Email address',
  password: 'Password',
  confirmPassword: 'Confirm password',
  phoneNumber: 'Phone number',
  businessName: 'Business name',
  registrationNumber: 'Business registration number',
  vehicleType: 'Vehicle type',
  licensePlate: 'Vehicle license plate number',
};

const getInputClassName = (hasError: boolean) =>
  `h-11 w-full rounded-lg border bg-slate-50/70 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:bg-white focus:ring-2 ${
    hasError
      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
      : 'border-slate-200 focus:border-blue-500 focus:ring-blue-100'
  }`;

function getErrorPayload(error: unknown): {
  status?: number;
  payload: ApiErrorPayload;
} {
  if (!error || typeof error !== 'object') return { payload: {} };

  const response = 'response' in error ? error.response : undefined;
  if (!response || typeof response !== 'object') return { payload: {} };

  const responseRecord = response as { status?: number; data?: unknown };
  const data = responseRecord.data;
  return {
    status: responseRecord.status,
    payload: data && typeof data === 'object' ? (data as ApiErrorPayload) : {},
  };
}

function validatePhoneNumber(raw: string): string | undefined {
  const phoneNumber = raw.trim();
  if (!phoneNumber) {
    return 'Phone number is required.';
  }
  if (!/^\+?[0-9]+$/.test(phoneNumber)) {
    return 'Phone number must contain digits only (no letters, spaces, or symbols).';
  }
  if (phoneNumber.startsWith('+')) {
    if (!phoneNumber.startsWith('+94')) {
      return 'Enter a Sri Lankan phone number starting with 0 (10 digits) or +94.';
    }
    if (phoneNumber.length > 12) {
      return 'International Sri Lankan phone numbers cannot exceed 9 digits after +94 (e.g. +94771234567).';
    }
    if (phoneNumber.length < 12) {
      return 'Use +94 followed by 9 digits (e.g. +94771234567).';
    }
  } else {
    if (!phoneNumber.startsWith('0')) {
      return 'Phone number must start with 0 and be 10 digits (e.g. 0771234567).';
    }
    if (phoneNumber.length > 10) {
      return 'Phone number cannot exceed 10 digits (e.g. 0771234567).';
    }
    if (phoneNumber.length < 10) {
      return 'Phone number must be 10 digits starting with 0 (e.g. 0771234567).';
    }
  }
  if (!SRI_LANKAN_PHONE_REGEX.test(phoneNumber)) {
    return 'Enter a valid 10-digit Sri Lankan phone number (e.g. 0771234567 or +94771234567).';
  }
  return undefined;
}

function validate(values: FormValues, role: RegistrationRole): FieldErrors {
  const errors: FieldErrors = {};
  const fullName = values.fullName.trim();
  const email = values.email.trim();
  const businessName = values.businessName.trim();
  const registrationNumber = values.registrationNumber.trim();
  const licensePlate = values.licensePlate.trim();

  if (!fullName) {
    errors.fullName = 'Contact person full name is required.';
  } else if (fullName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  } else if (fullName.length > 150) {
    errors.fullName = 'Full name must be 150 characters or fewer.';
  } else if (!PERSON_NAME_REGEX.test(fullName)) {
    errors.fullName = 'Full name must contain valid letters (numbers-only or symbols are not allowed).';
  }

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (email.length > 255) {
    errors.email = 'Email address must be 255 characters or fewer.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address (e.g. name@example.com).';
  }

  const phoneError = validatePhoneNumber(values.phoneNumber);
  if (phoneError) {
    errors.phoneNumber = phoneError;
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  } else if (values.password.length > 100) {
    errors.password = 'Password must be 100 characters or fewer.';
  } else if (!STRONG_PASSWORD_REGEX.test(values.password)) {
    errors.password =
      'Password must include uppercase, lowercase, a number, and a special character.';
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords must match.';
  }

  if (role === 'MERCHANT') {
    if (!businessName) {
      errors.businessName = 'Business name is required.';
    } else if (businessName.length < 2) {
      errors.businessName = 'Business name must be at least 2 characters.';
    } else if (businessName.length > 200) {
      errors.businessName = 'Business name must be 200 characters or fewer.';
    } else if (!/[A-Za-z]/.test(businessName)) {
      errors.businessName = 'Business name must include valid letters.';
    }

    if (!registrationNumber) {
      errors.registrationNumber = 'Business registration number is required.';
    } else if (registrationNumber.length < 3) {
      errors.registrationNumber = 'Registration number must be at least 3 characters.';
    } else if (registrationNumber.length > 100) {
      errors.registrationNumber = 'Registration number must be 100 characters or fewer.';
    } else if (!BUSINESS_REG_REGEX.test(registrationNumber)) {
      errors.registrationNumber =
        'Use 3–100 letters or numbers (hyphens and slashes allowed, e.g. PV-2026-001).';
    }
  }

  if (role === 'COURIER') {
    if (!values.vehicleType) {
      errors.vehicleType = 'Vehicle type is required.';
    }
    if (!licensePlate) {
      errors.licensePlate = 'Vehicle license plate number is required.';
    } else if (licensePlate.length > 20) {
      errors.licensePlate = 'License plate must be 20 characters or fewer.';
    } else if (!LICENSE_PLATE_REGEX.test(licensePlate)) {
      errors.licensePlate =
        'Enter a valid vehicle license plate with letters and numbers (e.g. WP-CA-1234).';
    }
  }

  return errors;
}

function getImmediateFormatError(field: FieldName, value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  if (field === 'fullName' && !/^[A-Za-z\s.'-]+$/.test(trimmed)) {
    return 'Full name must contain valid letters (numbers or special symbols are not allowed).';
  }

  if (field === 'phoneNumber') {
    if (!/^\+?[0-9]+$/.test(trimmed)) {
      return 'Phone number must contain digits only (no letters, spaces, or symbols).';
    }
    if (!trimmed.startsWith('+') && trimmed.length > 10) {
      return 'Phone number cannot exceed 10 digits (e.g. 0771234567).';
    }
    if (trimmed.startsWith('+') && trimmed.length > 12) {
      return 'International Sri Lankan phone numbers cannot exceed 9 digits after +94 (e.g. +94771234567).';
    }
  }

  return undefined;
}

export default function MerchantRegistrationPage() {
  const [role, setRole] = useState<RegistrationRole>('MERCHANT');
  const [values, setValues] = useState<FormValues>(initialValues);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const { success, error: showError } = useToast();
  const roleLabel = role === 'MERCHANT' ? 'merchant' : role === 'COURIER' ? 'courier' : 'customer';
  const requiresApproval = role !== 'CUSTOMER';

  const updateField = (field: FieldName, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    const immediateError = getImmediateFormatError(field, value);
    setFieldErrors((current) => {
      if (immediateError) {
        return { ...current, [field]: immediateError };
      }
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setFormError(null);
  };

  const handleFieldBlur = (field: FieldName) => {
    let currentValues = values;
    if (field === 'phoneNumber') {
      const normalizedPhone = values.phoneNumber.trim().replace(/[\s-]+/g, '');
      if (normalizedPhone !== values.phoneNumber && SRI_LANKAN_PHONE_REGEX.test(normalizedPhone)) {
        currentValues = { ...values, phoneNumber: normalizedPhone };
        setValues(currentValues);
      }
    } else if (field === 'licensePlate' && values.licensePlate.trim()) {
      const upperPlate = values.licensePlate.trim().toUpperCase();
      if (upperPlate !== values.licensePlate) {
        currentValues = { ...values, licensePlate: upperPlate };
        setValues(currentValues);
      }
    }

    const errors = validate(currentValues, role);
    setFieldErrors((prev) => {
      const fieldError = errors[field];
      if (!fieldError) {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      }
      return { ...prev, [field]: fieldError };
    });
  };

  const handleRoleChange = (nextRole: RegistrationRole) => {
    setRole(nextRole);
    setFieldErrors({});
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const errors = validate(values, role);
    const failingFields = FIELD_ORDER.filter((field) => Boolean(errors[field]));
    if (failingFields.length > 0) {
      setFieldErrors(errors);
      setFormError('Please correct the highlighted fields and try again.');
      const firstField = failingFields[0];
      const firstMessage = errors[firstField] || 'Please correct the highlighted fields.';
      if (typeof document !== 'undefined') {
        document.getElementById(firstField)?.focus();
      }
      showError(
        failingFields.length === 1
          ? firstMessage
          : `Please fix ${failingFields.length} highlighted fields (${firstMessage})`
      );
      return;
    }

    setIsSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    try {
      const commonPayload = {
        fullName: values.fullName.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        phoneNumber: values.phoneNumber.trim(),
      };

      if (role === 'MERCHANT') {
        await api.post('/api/v1/auth/register/merchant', {
          ...commonPayload,
          businessName: values.businessName.trim(),
          registrationNumber: values.registrationNumber.trim(),
        });
      } else if (role === 'COURIER') {
        await api.post('/api/v1/auth/register/courier', {
          ...commonPayload,
          vehicleType: values.vehicleType,
          licensePlate: values.licensePlate.trim().toUpperCase(),
        });
      } else {
        await api.post('/api/v1/auth/register/customer', commonPayload);
      }

      setIsSubmitted(true);
      success(
        requiresApproval
          ? `${roleLabel[0].toUpperCase()}${roleLabel.slice(1)} application submitted.`
          : 'Customer account created.',
      );
    } catch (error: unknown) {
      const { status, payload } = getErrorPayload(error);
      const backendFieldErrors: FieldErrors = {};
      const rawErrors = payload.errors ?? payload.fieldErrors;

      if (rawErrors) {
        Object.entries(rawErrors).forEach(([field, message]) => {
          if (field in initialValues) backendFieldErrors[field as FieldName] = message;
        });
      }

      if (Object.keys(backendFieldErrors).length > 0) setFieldErrors(backendFieldErrors);

      const message =
        payload.detail ||
        payload.message ||
        (status === 409
          ? 'An account with this email or business registration number already exists.'
          : `We could not submit your ${roleLabel} registration. Please try again.`);
      setFormError(message);
      showError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl flex-col justify-center">
        <div className="mb-8 text-center">
          <Link href="/login" className="inline-flex" aria-label="Back to SwiftDrop sign in">
            <Image
              src="/images/swiftdrop-logo.png"
              alt="SwiftDrop"
              width={56}
              height={56}
              className="mx-auto h-14 w-14 rounded-2xl object-contain shadow-lg shadow-blue-500/20"
              priority
            />
          </Link>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-950">
            {role === 'MERCHANT' ? 'Register your business' : role === 'COURIER' ? 'Apply as a courier' : 'Create your account'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">Join SwiftDrop to manage reliable parcel deliveries for your customers.</p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/5 sm:p-8" aria-labelledby="registration-heading">
          {isSubmitted ? (
            <div className="py-8 text-center" aria-live="polite">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
              </div>
              <h2 id="registration-heading" className="mt-5 text-2xl font-bold text-slate-950">Application received</h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
                {requiresApproval
                  ? `Your ${roleLabel} application has been submitted and is awaiting administrator approval.`
                  : 'Your customer account has been created. You can now sign in.'}
              </p>
              <p className={`mt-4 text-xs font-semibold uppercase tracking-wider ${requiresApproval ? 'text-amber-700' : 'text-emerald-700'}`}>
                Status: {requiresApproval ? 'Pending approval' : 'Active'}
              </p>
              <Link
                href="/login"
                className="mt-8 inline-flex h-11 items-center justify-center rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              >
                Back to sign in
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-7">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 id="registration-heading" className="text-xl font-bold text-slate-950">
                      {role === 'MERCHANT' ? 'Business details' : role === 'COURIER' ? 'Courier details' : 'Account details'}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {role === 'MERCHANT'
                        ? 'Tell us who to contact and how to identify your business.'
                        : role === 'COURIER'
                          ? 'Tell us how to contact you and identify your delivery vehicle.'
                          : 'Create an account for sending and receiving SwiftDrop parcels.'}
                    </p>
                  </div>
                  {role === 'MERCHANT' && <Building2 className="hidden h-7 w-7 text-blue-500 sm:block" aria-hidden="true" />}
                  {role === 'COURIER' && <Truck className="hidden h-7 w-7 text-blue-500 sm:block" aria-hidden="true" />}
                  {role === 'CUSTOMER' && <UserRound className="hidden h-7 w-7 text-blue-500 sm:block" aria-hidden="true" />}
                </div>
              </div>

              {formError && (
                <div className="mb-6 flex gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <form className="space-y-5" onSubmit={handleSubmit} noValidate>
                <fieldset>
                  <legend className="mb-2 block text-sm font-semibold text-slate-800">Choose account type</legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[
                      { value: 'MERCHANT' as const, label: 'Merchant', description: 'Business partner', icon: Building2 },
                      { value: 'COURIER' as const, label: 'Courier', description: 'Delivery driver', icon: Truck },
                      { value: 'CUSTOMER' as const, label: 'Customer', description: 'Parcel sender', icon: UserRound },
                    ].map((option) => {
                      const Icon = option.icon;
                      const isSelected = role === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleRoleChange(option.value)}
                          className={`flex min-h-20 items-center gap-3 rounded-xl border px-3 py-3 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                            isSelected
                              ? 'border-blue-500 bg-blue-50 text-blue-900 ring-1 ring-blue-500'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className={`h-5 w-5 shrink-0 ${isSelected ? 'text-blue-600' : 'text-slate-400'}`} aria-hidden="true" />
                          <span>
                            <span className="block text-sm font-semibold">{option.label}</span>
                            <span className="mt-0.5 block text-xs text-slate-500">{option.description}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid gap-5 sm:grid-cols-2">
                  <InputField
                    id="fullName"
                    label={fieldLabels.fullName}
                    value={values.fullName}
                    error={fieldErrors.fullName}
                    placeholder="Nadeesha Perera"
                    icon={<UserRound className="h-4 w-4" aria-hidden="true" />}
                    autoComplete="name"
                    maxLength={150}
                    onChange={(value) => updateField('fullName', value)}
                    onBlur={() => handleFieldBlur('fullName')}
                  />
                  <InputField
                    id="email"
                    label={fieldLabels.email}
                    type="email"
                    value={values.email}
                    error={fieldErrors.email}
                    placeholder="name@example.com"
                    icon={<Mail className="h-4 w-4" aria-hidden="true" />}
                    autoComplete="email"
                    maxLength={255}
                    onChange={(value) => updateField('email', value)}
                    onBlur={() => handleFieldBlur('email')}
                  />
                  <InputField
                    id="phoneNumber"
                    label={fieldLabels.phoneNumber}
                    type="tel"
                    value={values.phoneNumber}
                    error={fieldErrors.phoneNumber}
                    placeholder="0771234567"
                    icon={<Phone className="h-4 w-4" aria-hidden="true" />}
                    autoComplete="tel"
                    inputMode="tel"
                    maxLength={15}
                    onChange={(value) => updateField('phoneNumber', value)}
                    onBlur={() => handleFieldBlur('phoneNumber')}
                  />
                  {role === 'MERCHANT' && (
                    <InputField
                      id="businessName"
                      label={fieldLabels.businessName}
                      value={values.businessName}
                      error={fieldErrors.businessName}
                      placeholder="Island Goods (Pvt) Ltd"
                      icon={<Building2 className="h-4 w-4" aria-hidden="true" />}
                      autoComplete="organization"
                      maxLength={200}
                      onChange={(value) => updateField('businessName', value)}
                      onBlur={() => handleFieldBlur('businessName')}
                    />
                  )}
                </div>

                {role === 'MERCHANT' && (
                  <InputField
                    id="registrationNumber"
                    label={fieldLabels.registrationNumber}
                    value={values.registrationNumber}
                    error={fieldErrors.registrationNumber}
                    placeholder="PV-2026-001"
                    icon={<FileText className="h-4 w-4" aria-hidden="true" />}
                    maxLength={100}
                    onChange={(value) => updateField('registrationNumber', value)}
                    onBlur={() => handleFieldBlur('registrationNumber')}
                  />
                )}

                {role === 'COURIER' && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <SelectField
                      id="vehicleType"
                      label={fieldLabels.vehicleType}
                      value={values.vehicleType}
                      error={fieldErrors.vehicleType}
                      onChange={(value) => updateField('vehicleType', value)}
                      onBlur={() => handleFieldBlur('vehicleType')}
                      options={[
                        { value: 'MOTORCYCLE', label: 'Motorcycle / scooter' },
                        { value: 'THREE_WHEELER', label: 'Three-wheeler / tuk-tuk' },
                        { value: 'VAN', label: 'Cargo van' },
                        { value: 'TRUCK', label: 'Cargo truck' },
                      ]}
                    />
                    <InputField
                      id="licensePlate"
                      label={fieldLabels.licensePlate}
                      value={values.licensePlate}
                      error={fieldErrors.licensePlate}
                      placeholder="WP-CA-1234"
                      icon={<Truck className="h-4 w-4" aria-hidden="true" />}
                      maxLength={20}
                      onChange={(value) => updateField('licensePlate', value)}
                      onBlur={() => handleFieldBlur('licensePlate')}
                    />
                  </div>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                  <PasswordField
                    id="password"
                    label={fieldLabels.password}
                    value={values.password}
                    error={fieldErrors.password}
                    visible={showPassword}
                    autoComplete="new-password"
                    onToggle={() => setShowPassword((visible) => !visible)}
                    onChange={(value) => updateField('password', value)}
                    onBlur={() => handleFieldBlur('password')}
                  />
                  <PasswordField
                    id="confirmPassword"
                    label={fieldLabels.confirmPassword}
                    value={values.confirmPassword}
                    error={fieldErrors.confirmPassword}
                    visible={showConfirmPassword}
                    autoComplete="new-password"
                    onToggle={() => setShowConfirmPassword((visible) => !visible)}
                    onChange={(value) => updateField('confirmPassword', value)}
                    onBlur={() => handleFieldBlur('confirmPassword')}
                  />
                </div>

                <div className="flex gap-2 rounded-lg bg-slate-50 px-3 py-3 text-xs leading-5 text-slate-500">
                  <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>
                    {requiresApproval
                      ? `Your ${roleLabel} application will remain pending until a SwiftDrop administrator reviews it.`
                      : 'Your customer account will be active after registration.'}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {isSubmitting
                    ? 'Submitting registration…'
                    : role === 'MERCHANT'
                      ? 'Submit merchant application'
                      : role === 'COURIER'
                        ? 'Submit courier application'
                        : 'Create customer account'}
                </button>
              </form>

              <div className="mt-7 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
                Already have an account?{' '}
                <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700 hover:underline">
                  Sign in
                </Link>
              </div>
            </>
          )}
        </section>

        <Link href="/login" className="mx-auto mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to sign in
        </Link>
      </div>
    </main>
  );
}

type InputFieldProps = {
  id: FieldName;
  label: string;
  value: string;
  error?: string;
  placeholder?: string;
  type?: 'text' | 'email' | 'tel';
  icon: React.ReactNode;
  autoComplete?: string;
  inputMode?: 'text' | 'tel';
  maxLength: number;
  onChange: (value: string) => void;
  onBlur?: () => void;
};

function InputField({
  id,
  label,
  value,
  error,
  placeholder,
  type = 'text',
  icon,
  autoComplete,
  inputMode,
  maxLength,
  onChange,
  onBlur,
}: InputFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">{icon}</span>
        <input
          id={id}
          name={id}
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          inputMode={inputMode}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`${getInputClassName(Boolean(error))} pl-10`}
        />
      </div>
      {error && <p id={errorId} className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

type SelectFieldProps = {
  id: 'vehicleType';
  label: string;
  value: string;
  error?: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  onBlur?: () => void;
};

function SelectField({ id, label, value, error, options, onChange, onBlur }: SelectFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700">
        {label}
      </label>
      <select
        id={id}
        name={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`${getInputClassName(Boolean(error))} px-3`}
      >
        <option value="">Select a vehicle type</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && <p id={errorId} className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

type PasswordFieldProps = {
  id: 'password' | 'confirmPassword';
  label: string;
  value: string;
  error?: string;
  visible: boolean;
  autoComplete: string;
  onToggle: () => void;
  onChange: (value: string) => void;
  onBlur?: () => void;
};

function PasswordField({ id, label, value, error, visible, autoComplete, onToggle, onChange, onBlur }: PasswordFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700">
        {label}
      </label>
      <div className="relative">
        <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          maxLength={100}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`${getInputClassName(Boolean(error))} pl-10 pr-10`}
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      {error && <p id={errorId} className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
