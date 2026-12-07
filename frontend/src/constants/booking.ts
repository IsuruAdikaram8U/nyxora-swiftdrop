import { BookingFormData, DeliveryTier, ParcelSize } from '@/types/booking';

// Sri Lankan Phone Number regex: accepts 07XXXXXXXX, +947XXXXXXXX, or valid SL area codes (matches backend ^(\+94|0)[1-9][0-9]{8}$)
export const SRI_LANKAN_PHONE_REGEX = /^(?:\+94|0)[1-9][0-9]{8}$/;

// Person name: 2-150 chars, must include at least one letter, allows spaces, periods, apostrophes, and hyphens
export const PERSON_NAME_REGEX = /^(?=.*[A-Za-z])[A-Za-z\s.'-]{2,150}$/;

// Standard email validation regex
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// SwiftDrop linear tracking number format: SD-YYYYMMDD-XXXXXX
export const TRACKING_NUMBER_REGEX = /^SD-\d{8}-[A-Z0-9]{6}$/;

export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 150;
export const MIN_ADDRESS_LENGTH = 5;
export const MAX_ADDRESS_LENGTH = 500;
export const MAX_EMAIL_LENGTH = 255;
export const MIN_WEIGHT_KG = 0.1;
export const MAX_WEIGHT_KG = 30.0;

export function getSriLankanPhoneError(raw: string, fieldLabel = 'Phone number'): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return `${fieldLabel} is required.`;
  }
  if (!/^\+?[0-9]+$/.test(trimmed)) {
    return 'Use digits only (and optional leading +94) without spaces, dashes, or letters.';
  }
  if (trimmed.startsWith('+94') && trimmed.length !== 12) {
    return 'Use +94 followed by 9 digits (e.g. +94771234567).';
  }
  if (trimmed.startsWith('0') && trimmed.length !== 10) {
    return 'Must be 10 digits starting with 0 (e.g. 0771234567).';
  }
  if (!SRI_LANKAN_PHONE_REGEX.test(trimmed)) {
    return 'Enter a valid Sri Lankan number (e.g. 0771234567 or +94771234567).';
  }
  return undefined;
}

export function getPersonNameError(raw: string, fieldLabel = 'Full name'): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return `${fieldLabel} is required.`;
  }
  if (trimmed.length < MIN_NAME_LENGTH) {
    return `${fieldLabel} must be at least ${MIN_NAME_LENGTH} characters.`;
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    return `${fieldLabel} cannot exceed ${MAX_NAME_LENGTH} characters.`;
  }
  if (!PERSON_NAME_REGEX.test(trimmed)) {
    return `${fieldLabel} must contain valid letters (numbers-only or special symbols are not allowed).`;
  }
  return undefined;
}

export function getAddressError(raw: string, fieldLabel = 'Address'): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return `${fieldLabel} is required.`;
  }
  if (trimmed.length < MIN_ADDRESS_LENGTH) {
    return `${fieldLabel} must be at least ${MIN_ADDRESS_LENGTH} characters.`;
  }
  if (trimmed.length > MAX_ADDRESS_LENGTH) {
    return `${fieldLabel} cannot exceed ${MAX_ADDRESS_LENGTH} characters.`;
  }
  return undefined;
}

export function getTrackingNumberError(raw: string): string | undefined {
  const normalized = raw.trim().toUpperCase();
  if (!normalized) {
    return 'Please enter a SwiftDrop tracking number to continue.';
  }
  if (!TRACKING_NUMBER_REGEX.test(normalized)) {
    return 'Invalid tracking number format. Expected SD-YYYYMMDD-XXXXXX (e.g. SD-20261109-AA6YTF).';
  }
  return undefined;
}

export const INITIAL_FORM_DATA: BookingFormData = {
  senderName: '',
  senderPhone: '',
  senderAddress: '',
  originZoneId: '',
  recipientName: '',
  recipientEmail: '',
  recipientPhone: '',
  recipientAddress: '',
  destinationZoneId: '',
  weightKg: 1.5,
  parcelSize: 'MEDIUM',
  deliveryTier: 'STANDARD',
  specialInstructions: '',
};

export const WEIGHT_PILLS: number[] = [0.5, 1.0, 2.0, 3.5, 5.0, 10.0];

export interface SizeOption {
  id: ParcelSize;
  title: string;
  dims: string;
  examples: string;
  mult: string;
  multiplierValue: number;
}

export const SIZE_OPTIONS: SizeOption[] = [
  {
    id: 'SMALL',
    title: 'Small Parcel',
    dims: 'Up to 25 × 15 × 5 cm',
    examples: 'Envelopes, documents, phones, small jewelry',
    mult: '1.0x Base',
    multiplierValue: 1.0,
  },
  {
    id: 'MEDIUM',
    title: 'Medium Box',
    dims: 'Up to 40 × 30 × 20 cm',
    examples: 'Shoebox, apparel, electronics, books',
    mult: '1.2x Multiplier',
    multiplierValue: 1.2,
  },
  {
    id: 'LARGE',
    title: 'Large / Bulky Crate',
    dims: 'Up to 60 × 50 × 40 cm',
    examples: 'Appliances, bulk cartons, machinery parts',
    mult: '1.5x Multiplier',
    multiplierValue: 1.5,
  },
];

export interface TierOption {
  id: DeliveryTier;
  title: string;
  badge: string;
  tag?: string;
  description: string;
  transitTime: string;
  multiplierValue: number;
  deliveryHours: number;
}

export const TIER_OPTIONS: TierOption[] = [
  {
    id: 'STANDARD',
    title: 'Standard Delivery',
    badge: 'Economy',
    description: 'Reliable scheduled transit across Sri Lankan districts within 48 to 72 hours.',
    transitTime: 'Estimated 48-72 Hours Transit',
    multiplierValue: 1.0,
    deliveryHours: 48,
  },
  {
    id: 'EXPRESS',
    title: 'Express Priority',
    badge: '+50% Tier',
    tag: 'PRIORITY EXPRESS',
    description: 'Guaranteed next-day expedited delivery with priority sorting and dispatch.',
    transitTime: 'Guaranteed Next-Day (Within 24 Hours)',
    multiplierValue: 1.5,
    deliveryHours: 24,
  },
];
