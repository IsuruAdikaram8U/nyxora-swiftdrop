'use client';

import React, { useMemo, useState } from 'react';
import {
  MapPin,
  User,
  Building,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  Navigation,
  Mail,
  Phone,
} from 'lucide-react';
import { BookingFormData, DeliveryZone } from '@/types/booking';
import {
  EMAIL_REGEX,
  MAX_ADDRESS_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  SRI_LANKAN_PHONE_REGEX,
  getAddressError,
  getPersonNameError,
  getSriLankanPhoneError,
} from '@/constants/booking';
import { Button, Input, PhoneInput, Select } from '@/components/ui';
import { useToast } from '@/components/layout/ToastContext';
import HubAddressToggle from './HubAddressToggle';

interface Step1RouteContactsProps {
  formData: BookingFormData;
  onChange: (updates: Partial<BookingFormData>) => void;
  zones: DeliveryZone[];
  loadingZones: boolean;
  zoneError?: string | null;
  onRetryZones?: () => void;
  onNext: () => void;
  isLoggedIn: boolean;
}

type Step1FieldKey =
  | 'senderName'
  | 'senderPhone'
  | 'originZoneId'
  | 'senderAddress'
  | 'recipientName'
  | 'recipientPhone'
  | 'recipientEmail'
  | 'destinationZoneId'
  | 'recipientAddress';

const FIELD_ORDER: Step1FieldKey[] = [
  'senderName',
  'senderPhone',
  'originZoneId',
  'senderAddress',
  'recipientName',
  'recipientPhone',
  'recipientEmail',
  'destinationZoneId',
  'recipientAddress',
];

export default function Step1RouteContacts({
  formData,
  onChange,
  zones,
  loadingZones,
  zoneError,
  onRetryZones,
  onNext,
}: Step1RouteContactsProps) {
  const toast = useToast();
  const [touched, setTouched] = useState<Partial<Record<Step1FieldKey, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState<boolean>(false);

  const markTouched = (field: Step1FieldKey) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const errors = useMemo<Partial<Record<Step1FieldKey, string>>>(() => {
    const nextErrors: Partial<Record<Step1FieldKey, string>> = {};

    const senderNameErr = getPersonNameError(formData.senderName, 'Sender full name');
    if (senderNameErr) nextErrors.senderName = senderNameErr;

    const senderPhoneErr = getSriLankanPhoneError(formData.senderPhone, 'Sender phone number');
    if (senderPhoneErr) nextErrors.senderPhone = senderPhoneErr;

    if (!formData.originZoneId) {
      nextErrors.originZoneId = 'Please select an origin delivery zone.';
    }

    const senderAddressErr = getAddressError(formData.senderAddress, 'Pickup address');
    if (senderAddressErr) nextErrors.senderAddress = senderAddressErr;

    const recipientNameErr = getPersonNameError(formData.recipientName, 'Recipient full name');
    if (recipientNameErr) nextErrors.recipientName = recipientNameErr;

    const recipientPhoneErr = getSriLankanPhoneError(
      formData.recipientPhone,
      'Recipient phone number'
    );
    if (recipientPhoneErr) nextErrors.recipientPhone = recipientPhoneErr;

    const trimmedEmail = formData.recipientEmail.trim();
    if (trimmedEmail.length > MAX_EMAIL_LENGTH) {
      nextErrors.recipientEmail = `Recipient email cannot exceed ${MAX_EMAIL_LENGTH} characters.`;
    } else if (trimmedEmail.length > 0 && !EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.recipientEmail = 'Enter a valid email address (e.g. name@example.com).';
    }

    if (!formData.destinationZoneId) {
      nextErrors.destinationZoneId = 'Please select a destination delivery zone.';
    }

    const recipientAddressErr = getAddressError(formData.recipientAddress, 'Delivery address');
    if (recipientAddressErr) {
      nextErrors.recipientAddress = recipientAddressErr;
    } else if (
      formData.originZoneId &&
      formData.originZoneId === formData.destinationZoneId &&
      formData.senderAddress.trim().length > 0 &&
      formData.senderAddress.trim().toLowerCase() ===
        formData.recipientAddress.trim().toLowerCase()
    ) {
      nextErrors.recipientAddress =
        'Delivery address cannot be identical to the pickup address within the same zone.';
    }

    return nextErrors;
  }, [formData]);

  const hasIllegalNameChars = (raw: string) =>
    raw.trim().length > 0 && !/^[A-Za-z\s.'-]+$/.test(raw.trim());

  const getVisibleError = (field: Step1FieldKey, immediateFormatViolation = false) => {
    if (!errors[field]) return undefined;
    if (submitAttempted || touched[field] || immediateFormatViolation) {
      return errors[field];
    }
    return undefined;
  };

  const zoneOptions = useMemo(
    () =>
      zones.map((z) => ({
        value: z.id,
        label: z.zoneName.toLowerCase().includes(z.district.toLowerCase())
          ? `${z.zoneName} (${z.zoneCode})`
          : `${z.zoneName} · ${z.district}`,
      })),
    [zones]
  );

  const handleContinue = () => {
    const failingFields = FIELD_ORDER.filter((field) => Boolean(errors[field]));

    if (failingFields.length > 0) {
      setSubmitAttempted(true);
      const firstField = failingFields[0];
      const firstMessage = errors[firstField] || 'Please verify all required booking details.';

      if (typeof document !== 'undefined') {
        document.getElementById(firstField)?.focus();
      }

      if (failingFields.length === 1) {
        toast.error(firstMessage);
      } else {
        toast.error(
          `Please fix ${failingFields.length} highlighted fields before continuing (${firstMessage})`
        );
      }
      return;
    }

    onNext();
  };

  return (
    <div className="space-y-6">
      {/* Zone Fetch Error Notice */}
      {zoneError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">{zoneError}</span>
          </div>
          {onRetryZones && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetryZones}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Retry
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ================================================================= */}
        {/* SENDER CARD                                                      */}
        {/* ================================================================= */}
        <section
          aria-labelledby="sender-card-title"
          className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/80">
                <MapPin className="w-4 h-4 text-blue-600" aria-hidden="true" />
              </div>
              <div>
                <h2 id="sender-card-title" className="text-sm font-bold text-slate-900">
                  Pickup (Sender)
                </h2>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* Sender Name */}
            <Input
              id="senderName"
              label="Full Name"
              required
              maxLength={MAX_NAME_LENGTH}
              value={formData.senderName}
              onChange={(e) => onChange({ senderName: e.target.value })}
              onBlur={() => markTouched('senderName')}
              placeholder="Saman Kumara"
              error={getVisibleError('senderName', hasIllegalNameChars(formData.senderName))}
              isValid={formData.senderName.trim().length > 0 && !errors.senderName}
              leftIcon={<User className="w-4 h-4" />}
            />

            {/* Sender Phone */}
            <PhoneInput
              id="senderPhone"
              label="Phone Number"
              required
              value={formData.senderPhone}
              onChange={(val) => onChange({ senderPhone: val })}
              onBlur={() => {
                markTouched('senderPhone');
                const normalized = formData.senderPhone.trim().replace(/[\s-]+/g, '');
                if (
                  normalized !== formData.senderPhone &&
                  SRI_LANKAN_PHONE_REGEX.test(normalized)
                ) {
                  onChange({ senderPhone: normalized });
                }
              }}
              placeholder="0771234567"
              helperText=""
              error={getVisibleError('senderPhone')}
              leftIcon={<Phone className="w-4 h-4" />}
            />

            {/* Origin Zone */}
            <div className="space-y-1.5">
              <Select
                id="originZoneId"
                label="Origin Zone"
                required
                value={formData.originZoneId}
                onChange={(e) => onChange({ originZoneId: e.target.value })}
                onBlur={() => markTouched('originZoneId')}
                options={zoneOptions}
                loading={loadingZones}
                error={getVisibleError('originZoneId')}
                leftIcon={<Building className="w-4 h-4" />}
              />
              <HubAddressToggle
                key={`origin-${formData.originZoneId}`}
                address={zones.find((z) => z.id === formData.originZoneId)?.hubLocation}
              />
            </div>

            {/* Pickup Address */}
            <Input
              id="senderAddress"
              label="Pickup Address"
              required
              maxLength={MAX_ADDRESS_LENGTH}
              value={formData.senderAddress}
              onChange={(e) => onChange({ senderAddress: e.target.value })}
              onBlur={() => markTouched('senderAddress')}
              placeholder="No. 45, Galle Road, Colombo 03"
              error={getVisibleError('senderAddress')}
              isValid={formData.senderAddress.trim().length > 0 && !errors.senderAddress}
              leftIcon={<MapPin className="w-4 h-4" />}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* RECIPIENT CARD                                                   */}
        {/* ================================================================= */}
        <section
          aria-labelledby="recipient-card-title"
          className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-blue-600 flex items-center justify-center border border-emerald-100/80">
                <Navigation className="w-4 h-4 text-blue-600" aria-hidden="true" />
              </div>
              <div>
                <h2 id="recipient-card-title" className="text-sm font-bold text-slate-900">
                  Drop-off (Recipient)
                </h2>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* Recipient Name */}
            <Input
              id="recipientName"
              label="Full Name"
              required
              maxLength={MAX_NAME_LENGTH}
              value={formData.recipientName}
              onChange={(e) => onChange({ recipientName: e.target.value })}
              onBlur={() => markTouched('recipientName')}
              placeholder="Nadeesha Perera"
              error={getVisibleError('recipientName', hasIllegalNameChars(formData.recipientName))}
              isValid={formData.recipientName.trim().length > 0 && !errors.recipientName}
              leftIcon={<User className="w-4 h-4" />}
            />

            {/* Recipient Phone & Optional Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <PhoneInput
                id="recipientPhone"
                label="Phone Number"
                required
                value={formData.recipientPhone}
                onChange={(val) => onChange({ recipientPhone: val })}
                onBlur={() => {
                  markTouched('recipientPhone');
                  const normalized = formData.recipientPhone.trim().replace(/[\s-]+/g, '');
                  if (
                    normalized !== formData.recipientPhone &&
                    SRI_LANKAN_PHONE_REGEX.test(normalized)
                  ) {
                    onChange({ recipientPhone: normalized });
                  }
                }}
                placeholder="0771234567"
                helperText=""
                error={getVisibleError('recipientPhone')}
                leftIcon={<Phone className="w-4 h-4" />}
              />

              <Input
                id="recipientEmail"
                type="email"
                label="Email (Optional)"
                maxLength={MAX_EMAIL_LENGTH}
                value={formData.recipientEmail}
                onChange={(e) => onChange({ recipientEmail: e.target.value })}
                onBlur={() => markTouched('recipientEmail')}
                placeholder="name@example.com"
                error={getVisibleError('recipientEmail')}
                isValid={formData.recipientEmail.trim().length > 0 && !errors.recipientEmail}
                leftIcon={<Mail className="w-4 h-4" />}
              />
            </div>

            {/* Destination Zone */}
            <div className="space-y-1.5">
              <Select
                id="destinationZoneId"
                label="Destination Zone"
                required
                value={formData.destinationZoneId}
                onChange={(e) => onChange({ destinationZoneId: e.target.value })}
                onBlur={() => markTouched('destinationZoneId')}
                options={zoneOptions}
                loading={loadingZones}
                error={getVisibleError('destinationZoneId')}
                leftIcon={<Building className="w-4 h-4" />}
              />
              <HubAddressToggle
                key={`destination-${formData.destinationZoneId}`}
                address={zones.find((z) => z.id === formData.destinationZoneId)?.hubLocation}
              />
            </div>

            {/* Delivery Address */}
            <Input
              id="recipientAddress"
              label="Delivery Address"
              required
              maxLength={MAX_ADDRESS_LENGTH}
              value={formData.recipientAddress}
              onChange={(e) => onChange({ recipientAddress: e.target.value })}
              onBlur={() => markTouched('recipientAddress')}
              placeholder="128/B, Kandy Road, Kadawatha"
              error={getVisibleError(
                'recipientAddress',
                Boolean(
                  formData.originZoneId &&
                    formData.originZoneId === formData.destinationZoneId &&
                    formData.senderAddress.trim().length >= 5 &&
                    formData.senderAddress.trim().toLowerCase() ===
                      formData.recipientAddress.trim().toLowerCase()
                )
              )}
              isValid={formData.recipientAddress.trim().length > 0 && !errors.recipientAddress}
              leftIcon={<MapPin className="w-4 h-4" />}
            />
          </div>
        </section>
      </div>

      {/* Navigation Controls */}
      <div className="flex justify-end pt-2">
        <Button
          type="button"
          onClick={handleContinue}
          disabled={loadingZones && zones.length === 0}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Continue to Parcel Specs
        </Button>
      </div>
    </div>
  );
}
