'use client';

import React, { Suspense, useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MapPin,
  Package,
  RefreshCw,
  Search,
} from 'lucide-react';
import AppShell from '@/components/layout/AppShell';
import TrackingMilestoneStepper from '@/components/tracking/TrackingMilestoneStepper';
import TrackingTimeline from '@/components/tracking/TrackingTimeline';
import Spinner from '@/components/ui/Spinner';
import { useToast } from '@/components/layout/ToastContext';
import { getTrackingNumberError } from '@/constants/booking';
import { useParcelTracking } from '@/hooks/useParcelTracking';
import { useParcelWebSocket } from '@/lib/websocket';
import type { ParcelTrackingResponse, ParcelTrackingUpdate } from '@/types/tracking';

function CustomerTrackViewer({
  activeCode,
  onSelectCode,
}: {
  activeCode: string;
  onSelectCode: (code: string) => void;
}) {
  const {
    tracking: initialTracking,
    loading,
    error,
    refetchTracking,
  } = useParcelTracking(activeCode);
  const [liveUpdates, setLiveUpdates] = useState<ParcelTrackingUpdate[]>([]);

  const handleLiveUpdate = useCallback((update: ParcelTrackingUpdate) => {
    setLiveUpdates((prev) => [...prev, update]);
  }, []);

  useParcelWebSocket(activeCode, handleLiveUpdate);

  const tracking = useMemo<ParcelTrackingResponse | null>(() => {
    if (!initialTracking) return null;
    return liveUpdates.reduce<ParcelTrackingResponse>((acc, update) => {
      if (update.trackingNumber !== acc.trackingNumber) {
        return acc;
      }
      const alreadyRecorded = acc.timeline.some(
        (entry) =>
          entry.status === update.currentStatus &&
          entry.timestamp === update.timestamp
      );
      return {
        ...acc,
        currentStatus: update.currentStatus,
        maskedRecipientName:
          update.recipientNameMasked || acc.maskedRecipientName,
        timeline: alreadyRecorded
          ? acc.timeline
          : [
              ...acc.timeline,
              {
                status: update.currentStatus,
                timestamp: update.timestamp,
                deliveryNote: update.deliveryNote,
              },
            ],
      };
    }, initialTracking);
  }, [initialTracking, liveUpdates]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 flex items-center justify-center gap-3 text-sm font-semibold text-slate-600 shadow-2xs">
        <Spinner size="md" />
        <span>Fetching live tracking timeline for {activeCode}...</span>
      </div>
    );
  }

  if (error || !tracking) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-2xs space-y-4">
        <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Package className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Unable to load tracking details
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {error || `No consignment found matching "${activeCode}".`}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void refetchTracking()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectCode('')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-mono font-extrabold text-slate-900 tracking-tight">
              {tracking.trackingNumber}
            </h2>
          </div>

          <div className="rounded-xl bg-blue-50 border border-blue-100 px-3.5 py-2 text-right self-start sm:self-auto">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-600">
              Current Status
            </span>
            <span className="text-xs font-extrabold text-slate-900">
              {tracking.currentStatus.replaceAll('_', ' ')}
            </span>
          </div>
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 border border-slate-100">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <p className="font-semibold text-slate-500">Route</p>
              <p className="mt-0.5 font-bold text-slate-800">
                {tracking.originZoneName} &rarr; {tracking.destinationZoneName}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
            <p className="font-semibold text-slate-500">Recipient</p>
            <p className="mt-0.5 font-bold text-slate-800">
              {tracking.maskedRecipientName} &middot; {tracking.maskedRecipientPhone}
            </p>
          </div>
        </div>
      </div>

      <TrackingMilestoneStepper currentStatus={tracking.currentStatus} />
      <TrackingTimeline entries={tracking.timeline} />
    </div>
  );
}

function CustomerTrackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const paramCode = (searchParams.get('code') ?? '').trim().toUpperCase();

  const [draftInput, setDraftInput] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const inputCode = draftInput !== null ? draftInput : paramCode;
  const activeCode = paramCode;

  const selectTrackingCode = useCallback(
    (code: string) => {
      const normalized = code.trim().toUpperCase();
      setDraftInput(null);
      setSearchError(null);
      if (normalized) {
        router.replace(`/customer/track?code=${encodeURIComponent(normalized)}`);
      } else {
        router.replace('/customer/track');
      }
    },
    [router]
  );

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const normalized = inputCode.trim().toUpperCase();
    const validationError = getTrackingNumberError(normalized);
    if (validationError) {
      setSearchError(validationError);
      toast.error(validationError);
      return;
    }
    selectTrackingCode(normalized);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
            <Search className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Track Parcel
            </h1>
          </div>
        </div>

        <Link
          href="/customer/history"
          className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors self-start sm:self-auto"
        >
          View Shipment History
        </Link>
      </div>

      {/* Search Card */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row gap-3"
          noValidate
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inputCode}
              onChange={(e) => {
                setDraftInput(e.target.value);
                if (searchError) setSearchError(null);
              }}
              placeholder="Enter tracking number (e.g. SD-20261109-AA6YTF)..."
              aria-invalid={Boolean(searchError)}
              className={`w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase bg-white border rounded-xl text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                searchError
                  ? 'border-rose-300 bg-rose-50/20 focus:ring-rose-500/20 focus:border-rose-500'
                  : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
              }`}
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>Track Shipment</span>
          </button>
        </form>
        {searchError && (
          <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
            {searchError}
          </p>
        )}
      </section>

      {/* Tracking Result or Prompt */}
      {activeCode ? (
        <CustomerTrackViewer
          key={activeCode}
          activeCode={activeCode}
          onSelectCode={selectTrackingCode}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <h2 className="text-sm font-bold text-slate-800">
            Enter a tracking number to inspect live parcel progress
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Enter any SwiftDrop tracking number above to view milestones and
            real-time updates.
          </p>
        </div>
      )}
    </div>
  );
}

export default function CustomerTrackPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-20 gap-3 text-sm font-semibold text-slate-600">
            <Spinner size="md" />
            <span>Loading tracking portal...</span>
          </div>
        }
      >
        <CustomerTrackContent />
      </Suspense>
    </AppShell>
  );
}
