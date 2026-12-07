'use client';

import React, { useMemo } from 'react';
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
import { SRI_LANKAN_PHONE_REGEX } from '@/constants/booking';
import { Button, Input, PhoneInput, Select } from '@/components/ui';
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

export default function Step1RouteContacts({
  formData,
  onChange,
  zones,
  loadingZones,
  zoneError,
  onRetryZones,
  onNext,
}: Step1RouteContactsProps) {
  // Validate phone numbers in real time
  const isSenderPhoneValid = useMemo(
    () => SRI_LANKAN_PHONE_REGEX.test(formData.senderPhone.trim()),
    [formData.senderPhone]
  );

  const isRecipientPhoneValid = useMemo(
    () => SRI_LANKAN_PHONE_REGEX.test(formData.recipientPhone.trim()),
    [formData.recipientPhone]
  );

  const trimmedRecipientEmail = formData.recipientEmail.trim();
  const isRecipientEmailValid = useMemo(
    () =>
      trimmedRecipientEmail.length === 0 ||
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedRecipientEmail),
    [trimmedRecipientEmail]
  );

  // Form completeness check
  const isFormValid = useMemo(() => {
    return (
      formData.senderName.trim().length >= 2 &&
      isSenderPhoneValid &&
      formData.senderAddress.trim().length >= 2 &&
      Boolean(formData.originZoneId) &&
      formData.recipientName.trim().length >= 2 &&
      isRecipientEmailValid &&
      isRecipientPhoneValid &&
      formData.recipientAddress.trim().length >= 2 &&
      Boolean(formData.destinationZoneId)
    );
  }, [formData, isSenderPhoneValid, isRecipientPhoneValid, isRecipientEmailValid]);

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
              value={formData.senderName}
              onChange={(e) => onChange({ senderName: e.target.value })}
              placeholder="Saman Kumara"
              leftIcon={<User className="w-4 h-4" />}
            />

            {/* Sender Phone */}
            <PhoneInput
              id="senderPhone"
              label="Phone Number"
              required
              value={formData.senderPhone}
              onChange={(val) => onChange({ senderPhone: val })}
              placeholder="0771234567"
              helperText=""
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
                options={zoneOptions}
                loading={loadingZones}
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
              value={formData.senderAddress}
              onChange={(e) => onChange({ senderAddress: e.target.value })}
              placeholder="No. 45, Galle Road, Colombo 03"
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
              value={formData.recipientName}
              onChange={(e) => onChange({ recipientName: e.target.value })}
              placeholder="Nadeesha Perera"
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
                placeholder="0771234567"
                helperText=""
                leftIcon={<Phone className="w-4 h-4" />}
              />

              <Input
                id="recipientEmail"
                type="email"
                label="Email (Optional)"
                value={formData.recipientEmail}
                onChange={(e) => onChange({ recipientEmail: e.target.value })}
                placeholder="name@example.com"
                error={
                  !isRecipientEmailValid
                    ? 'Enter a valid email address.'
                    : undefined
                }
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
                options={zoneOptions}
                loading={loadingZones}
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
              value={formData.recipientAddress}
              onChange={(e) => onChange({ recipientAddress: e.target.value })}
              placeholder="128/B, Kandy Road, Kadawatha"
              leftIcon={<MapPin className="w-4 h-4" />}
            />
          </div>
        </section>
      </div>

      {/* Navigation Controls */}
      <div className="flex justify-end pt-2">
        <Button
          type="button"
          onClick={onNext}
          disabled={!isFormValid}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Continue to Parcel Specs
        </Button>
      </div>
    </div>
  );
}
