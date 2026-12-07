'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Check,
  Download,
  Package,
  Navigation,
  Link2,
} from 'lucide-react';
import { BookingResponse } from '@/types/booking';
import BarcodeGraphic from './BarcodeGraphic';
import { Button } from '@/components/ui';

interface Step4ConfirmationProps {
  bookingResult: BookingResponse;
  senderName: string;
  senderAddress: string;
  recipientName: string;
  recipientAddress: string;
  originZoneName: string;
  destinationZoneName: string;
  weightKg: number;
  onDownloadPdf: () => void;
  downloadingPdf: boolean;
  onNewBooking: () => void;
}

export default function Step4Confirmation({
  bookingResult,
  senderName,
  senderAddress,
  recipientName,
  recipientAddress,
  originZoneName,
  destinationZoneName,
  weightKg,
  onDownloadPdf,
  downloadingPdf,
  onNewBooking,
}: Step4ConfirmationProps) {
  const [copied, setCopied] = useState<boolean>(false);
  const [linkCopied, setLinkCopied] = useState<boolean>(false);

  const handleCopyTracking = () => {
    navigator.clipboard.writeText(bookingResult.trackingNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyTrackingLink = () => {
    const shareUrl = `${window.location.origin}/track/${encodeURIComponent(bookingResult.trackingNumber)}`;
    navigator.clipboard.writeText(shareUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Printable Shipping Label (Waybill) */}
      <div className="lg:col-span-7 bg-white rounded-3xl border-2 border-slate-900 p-5 sm:p-6 shadow-md space-y-4">
        {/* Label Top Bar */}
        <div className="flex items-center justify-between pb-3.5 border-b-2 border-slate-900">
          <div className="flex items-center gap-2.5">
            <Image
              src="/images/swiftdrop-logo.png"
              alt="SwiftDrop logo"
              width={32}
              height={32}
              unoptimized
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <div>
              <span className="font-black text-slate-900 tracking-tight text-base">SwiftDrop</span>
              <span className="text-[10px] block text-slate-500 uppercase font-bold">
                Express Parcel Waybill
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Service Level
            </span>
            <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-slate-900 text-white uppercase">
              {bookingResult.deliveryTier}
            </span>
          </div>
        </div>

        {/* Tracking Number & Linear Barcode */}
        <div className="text-center py-3.5 px-3 bg-slate-50 rounded-2xl border border-slate-200">
          <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider">
            Linear Consignment Tracking Number
          </span>
          <div className="flex items-center justify-center gap-2.5 mt-1">
            <span className="text-lg sm:text-xl font-mono font-black text-slate-900 tracking-wider">
              {bookingResult.trackingNumber}
            </span>
            <button
              type="button"
              onClick={handleCopyTracking}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 transition-all cursor-pointer"
              title="Copy Tracking Number"
              aria-label="Copy Tracking Number"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <div className="mt-3">
            <BarcodeGraphic code={bookingResult.trackingNumber} height={46} />
          </div>
        </div>

        {/* Route & Contact Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
              From (Origin)
            </span>
            <p className="font-bold text-slate-900">{senderName}</p>
            <p className="text-slate-600 text-[11px] mt-0.5">{senderAddress}</p>
            <p className="text-[11px] font-semibold text-blue-700 mt-1">{originZoneName}</p>
          </div>

          <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
              To (Destination)
            </span>
            <p className="font-bold text-slate-900">{recipientName}</p>
            <p className="text-slate-600 text-[11px] mt-0.5">{recipientAddress}</p>
            <p className="text-[11px] font-semibold text-emerald-700 mt-1">{destinationZoneName}</p>
          </div>
        </div>

        {/* Bottom Specs & Status */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 text-xs">
          <div>
            <span className="text-slate-400 text-[10px] block">Total Amount</span>
            <span className="font-black text-slate-900 text-sm">
              LKR {Number(bookingResult.totalChargeLkr).toFixed(2)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] block">Status</span>
            <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 text-[11px]">
              {bookingResult.status}
            </span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] block">Weight</span>
            <span className="font-bold text-slate-900 text-[11px]">{weightKg.toFixed(1)} kg</span>
          </div>
        </div>
      </div>

      {/* Right Column: Confirmation Summary + Next Actions (Visible Above the Fold) */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-emerald-600 text-white rounded-2xl p-5 shadow-md shadow-emerald-600/20 flex items-center gap-3.5">
          <div className="w-11 h-11 bg-white/20 rounded-full flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black tracking-tight leading-snug">
              Delivery Successfully Booked!
            </h2>
            <p className="text-xs font-mono text-emerald-100 mt-0.5 truncate">
              {bookingResult.trackingNumber}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
          <Button
            type="button"
            onClick={onDownloadPdf}
            loading={downloadingPdf}
            leftIcon={<Download className="w-4 h-4" />}
            className="w-full shadow-md shadow-blue-500/20"
          >
            Download PDF Receipt
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={`/customer/track?code=${encodeURIComponent(bookingResult.trackingNumber)}`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 transition-all"
            >
              <Navigation className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>Track Live</span>
            </Link>

            <Button
              type="button"
              variant="secondary"
              onClick={handleCopyTrackingLink}
              leftIcon={
                linkCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Link2 className="w-3.5 h-3.5 text-slate-500" />
                )
              }
              className="w-full"
            >
              {linkCopied ? 'Link Copied' : 'Copy Link'}
            </Button>
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={onNewBooking}
            leftIcon={<Package className="w-3.5 h-3.5 text-slate-500" />}
            className="w-full bg-slate-100 border-transparent hover:bg-slate-200"
          >
            Book Another Parcel
          </Button>
        </div>
      </div>
    </div>
  );
}
