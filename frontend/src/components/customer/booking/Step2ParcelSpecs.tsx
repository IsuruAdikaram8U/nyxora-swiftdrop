'use client';

import React, { useMemo, useState } from 'react';
import { Package, Truck, Zap, Clock, ArrowRight, ArrowLeft } from 'lucide-react';
import { BookingFormData } from '@/types/booking';
import {
  MAX_WEIGHT_KG,
  MIN_WEIGHT_KG,
  WEIGHT_PILLS,
  SIZE_OPTIONS,
  TIER_OPTIONS,
} from '@/constants/booking';
import { Button, Input, SelectableCard } from '@/components/ui';
import { useToast } from '@/components/layout/ToastContext';

interface Step2ParcelSpecsProps {
  formData: BookingFormData;
  onChange: (updates: Partial<BookingFormData>) => void;
  onBack: () => void;
  onNext: () => void;
}

export default function Step2ParcelSpecs({
  formData,
  onChange,
  onBack,
  onNext,
}: Step2ParcelSpecsProps) {
  const toast = useToast();
  const [customWeightText, setCustomWeightText] = useState<string | null>(null);

  const displayedWeightInput =
    customWeightText !== null ? customWeightText : String(formData.weightKg);

  const weightError = useMemo(() => {
    const trimmed = displayedWeightInput.trim();
    if (!trimmed) {
      return `Parcel weight is required (${MIN_WEIGHT_KG.toFixed(1)} kg – ${MAX_WEIGHT_KG.toFixed(1)} kg).`;
    }
    const parsed = Number(trimmed);
    if (Number.isNaN(parsed)) {
      return 'Enter a valid numeric weight in kilograms.';
    }
    if (parsed < MIN_WEIGHT_KG || parsed > MAX_WEIGHT_KG) {
      return `Parcel weight must be between ${MIN_WEIGHT_KG.toFixed(1)} kg and ${MAX_WEIGHT_KG.toFixed(1)} kg.`;
    }
    return undefined;
  }, [displayedWeightInput]);

  const instructionsError =
    formData.specialInstructions.length > 200
      ? 'Special instructions cannot exceed 200 characters.'
      : undefined;

  const handleWeightNumberChange = (raw: string) => {
    setCustomWeightText(raw);
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isNaN(parsed) && parsed >= MIN_WEIGHT_KG && parsed <= MAX_WEIGHT_KG) {
      onChange({ weightKg: Math.round(parsed * 100) / 100 });
    }
  };

  const handleCalculateQuote = () => {
    if (weightError) {
      if (typeof document !== 'undefined') {
        document.getElementById('weightNumberInput')?.focus();
      }
      toast.error(weightError);
      return;
    }
    if (instructionsError) {
      if (typeof document !== 'undefined') {
        document.getElementById('specialInstructions')?.focus();
      }
      toast.error(instructionsError);
      return;
    }
    onNext();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-2xs space-y-8">
        {/* ================================================================= */}
        {/* WEIGHT SELECTION SECTION                                         */}
        {/* ================================================================= */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
            <label
              htmlFor="weightNumberInput"
              className="text-sm font-bold text-slate-900 flex items-center gap-2"
            >
              <Package className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Estimated Parcel Weight (Kilograms)</span>
            </label>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <input
                id="weightNumberInput"
                type="number"
                inputMode="decimal"
                min={MIN_WEIGHT_KG}
                max={MAX_WEIGHT_KG}
                step="0.1"
                value={displayedWeightInput}
                onChange={(e) => handleWeightNumberChange(e.target.value)}
                aria-invalid={Boolean(weightError)}
                className={`w-24 px-3 py-1.5 rounded-xl border text-sm font-bold text-right focus:outline-none focus:ring-2 transition-all ${
                  weightError
                    ? 'border-rose-300 bg-rose-50/30 text-rose-900 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-blue-200 bg-blue-50/50 text-blue-700 focus:border-blue-500 focus:ring-blue-500/20'
                }`}
              />
              <span className="text-xs font-extrabold text-slate-600">kg</span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Base fare covers up to 1.0 kg. Accepted customer parcel range: 0.1 kg to 30.0 kg.
          </p>

          {/* Quick-select weight pills */}
          <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Preset Weight Values">
            {WEIGHT_PILLS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  setCustomWeightText(null);
                  onChange({ weightKg: w });
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  !weightError && formData.weightKg === w
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {w.toFixed(1)} kg
              </button>
            ))}
          </div>

          <input
            id="weightSlider"
            type="range"
            min="0.1"
            max="30.0"
            step="0.1"
            value={Math.min(MAX_WEIGHT_KG, Math.max(MIN_WEIGHT_KG, formData.weightKg))}
            onChange={(e) => {
              setCustomWeightText(null);
              onChange({ weightKg: parseFloat(e.target.value) || 0.1 });
            }}
            className="w-full accent-blue-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
            aria-valuemin={0.1}
            aria-valuemax={30.0}
            aria-valuenow={formData.weightKg}
            aria-valuetext={`${formData.weightKg} kilograms`}
          />

          <div className="flex justify-between text-[11px] text-slate-400 mt-2 font-mono">
            <span>0.1 kg (Document)</span>
            <span>15.0 kg</span>
            <span>30.0 kg (Max Standard)</span>
          </div>

          {weightError && (
            <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
              {weightError}
            </p>
          )}
        </div>

        {/* ================================================================= */}
        {/* PARCEL SIZE CLASSIFICATION                                        */}
        {/* ================================================================= */}
        <div>
          <label className="block text-sm font-bold text-slate-900 mb-1">
            Parcel Size
          </label>

          <div
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
            role="radiogroup"
            aria-label="Parcel Size Selection"
          >
            {SIZE_OPTIONS.map((opt) => (
              <SelectableCard
                key={opt.id}
                selected={formData.parcelSize === opt.id}
                onClick={() => onChange({ parcelSize: opt.id })}
                title={opt.title}
                badge={opt.mult}
                subtitle={opt.dims}
                description={opt.examples}
              />
            ))}
          </div>
        </div>

        {/* ================================================================= */}
        {/* DELIVERY SPEED & SERVICE TIER                                     */}
        {/* ================================================================= */}
        <div>
          <label className="block text-sm font-bold text-slate-900 mb-1">
            Delivery Type
          </label>

          <div
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
            role="radiogroup"
            aria-label="Delivery Service Tier"
          >
            {TIER_OPTIONS.map((tier) => (
              <SelectableCard
                key={tier.id}
                selected={formData.deliveryTier === tier.id}
                onClick={() => onChange({ deliveryTier: tier.id })}
                title={tier.title}
                badge={tier.badge}
                tag={tier.tag}
                description={tier.description}
                icon={
                  tier.id === 'EXPRESS' ? (
                    <Zap className="w-4 h-4 text-amber-500 fill-amber-500" />
                  ) : (
                    <Truck className="w-4 h-4 text-slate-600" />
                  )
                }
                footer={
                  <div
                    className={`flex items-center gap-1.5 text-xs font-semibold ${
                      formData.deliveryTier === tier.id ? 'text-blue-700' : 'text-slate-500'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{tier.transitTime}</span>
                  </div>
                }
              />
            ))}
          </div>
        </div>

        {/* ================================================================= */}
        {/* SPECIAL INSTRUCTIONS                                              */}
        {/* ================================================================= */}
        <div>
          <Input
            id="specialInstructions"
            label="Special Delivery Instructions / Fragile Remarks (Optional)"
            placeholder="e.g. Handle with care, Glass item, Leave at reception desk"
            value={formData.specialInstructions}
            onChange={(e) => onChange({ specialInstructions: e.target.value })}
            maxLength={200}
            error={instructionsError}
            helperText={`${formData.specialInstructions.length}/200 characters`}
          />
        </div>
      </div>

      {/* Navigation Controls */}
      <div className="flex items-center justify-between pt-2">
        <Button
          type="button"
          variant="secondary"
          onClick={onBack}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Back to Route
        </Button>

        <Button
          type="button"
          onClick={handleCalculateQuote}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Calculate Rate Quote
        </Button>
      </div>
    </div>
  );
}
