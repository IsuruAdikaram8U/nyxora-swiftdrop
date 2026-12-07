'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Package, Search } from 'lucide-react';
import { getTrackingNumberError } from '@/constants/booking';
import { useToast } from '@/components/layout/ToastContext';
import AiDeliveryAssistantWidget from '@/components/AiDeliveryAssistantWidget';

export default function PublicTrackLookupPage() {
  const router = useRouter();
  const toast = useToast();
  const [trackingCode, setTrackingCode] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const normalized = trackingCode.trim().toUpperCase();
    const validationError = getTrackingNumberError(normalized);
    if (validationError) {
      setError(validationError);
      toast.error(validationError);
      return;
    }
    setError(null);
    router.push(`/track/${encodeURIComponent(normalized)}`);
  };

  return (
    <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>
          <span className="text-xs font-bold tracking-wider uppercase text-blue-600">
            SwiftDrop Logistics
          </span>
        </div>

        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Track a Parcel
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your consignment number for live milestone updates
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="publicTrackingInput"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tracking Number
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="publicTrackingInput"
                  type="text"
                  value={trackingCode}
                  onChange={(e) => {
                    setTrackingCode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. SD-20261109-AA6YTF"
                  aria-invalid={Boolean(error)}
                  className={`w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase bg-white border rounded-xl text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                    error
                      ? 'border-rose-300 bg-rose-50/20 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                  }`}
                />
              </div>
              {error && (
                <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>
              )}
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors cursor-pointer shadow-xs"
            >
              <span>Track Parcel</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Have a customer account?</span>
            <Link
              href="/login"
              className="font-semibold text-blue-600 hover:underline"
            >
              Sign in to Customer Portal
            </Link>
          </div>
        </section>
      </div>

      <AiDeliveryAssistantWidget />
    </main>
  );
}
