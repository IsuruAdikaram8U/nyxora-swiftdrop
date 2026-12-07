'use client';

import React, { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import SignaturePad from '@/components/courier/SignaturePad';
import {
  getCourierParcelById,
  updateParcelStatus,
  uploadDeliveryProof,
} from '@/services/courierService';
import {
  CourierParcelCard,
  DeliveryFailureReason,
  ParcelStatus,
  formatFailureReason,
} from '@/types/courier';
import { useToast } from '@/components/layout/ToastContext';
import {
  ArrowLeft,
  ArrowRight,
  Package,
  Truck,
  MapPin,
  Phone,
  CheckCircle2,
  AlertTriangle,
  Camera,
  Upload,
  Navigation,
  ShieldAlert,
  ExternalLink,
  RefreshCw,
  X,
} from 'lucide-react';

function formatStatusLabel(status: ParcelStatus): string {
  switch (status) {
    case 'CREATED':
      return 'Created';
    case 'ASSIGNED':
      return 'Assigned';
    case 'PICKED_UP':
      return 'Picked Up';
    case 'IN_TRANSIT':
      return 'In Transit';
    case 'OUT_FOR_DELIVERY':
      return 'Out for Delivery';
    case 'DELIVERED':
      return 'Delivered';
    case 'FAILED':
      return 'Attempt Failed';
    case 'RETURNED_TO_SENDER':
      return 'Returning to Sender';
    default:
      return status;
  }
}

function CourierDeliverPageContent() {
  const routeParams = useParams();
  const toast = useToast();

  const parcelId = typeof routeParams?.id === 'string' ? routeParams.id : '';

  const [parcel, setParcel] = useState<CourierParcelCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  // Delivery Proof Form State
  const [activeAction, setActiveAction] = useState<'DELIVER' | 'FAIL'>('DELIVER');
  const [recipientName, setRecipientName] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [failureReason, setFailureReason] = useState<DeliveryFailureReason>('RECIPIENT_UNAVAILABLE');

  // Dedicated file inputs so mobile browsers launch the rear camera directly for Take Photo
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const fetchParcel = useCallback(async () => {
    if (!parcelId) return;
    try {
      const data = await getCourierParcelById(parcelId);
      setParcel(data);
      if (data.recipientName && !recipientName) {
        setRecipientName(data.recipientName);
      }

    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load parcel details.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [parcelId, recipientName, toast]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void fetchParcel();
    }, 0);

    

  return () => window.clearTimeout(timeoutId);
  }, [fetchParcel]);

  // Handle Photo Selection from Camera or Gallery
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo size exceeds 5MB limit. Please choose a smaller image.');
      e.target.value = '';
      return;
    }

    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }

    setPhotoFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPhotoPreview(objectUrl);
    e.target.value = '';
  };

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  // Milestone Status Update (PICKED_UP, IN_TRANSIT, OUT_FOR_DELIVERY)
  const handleTransition = async (targetStatus: ParcelStatus, note?: string) => {
    if (!parcel) return;
    setUpdating(true);
    try {
      await updateParcelStatus(parcel.id, {
        targetStatus,
        deliveryNote: note || `Transitioned to ${targetStatus}`,
      });
      toast.success(`Parcel transitioned to ${formatStatusLabel(targetStatus)}!`);
      if (
        targetStatus === 'PICKED_UP' ||
        targetStatus === 'IN_TRANSIT' ||
        targetStatus === 'OUT_FOR_DELIVERY'
      ) {
        try {
          window.sessionStorage.setItem('swiftdrop_courier_runsheet_tab', targetStatus);
        } catch {
          // Ignore storage errors
        }
      } else if (targetStatus === 'RETURNED_TO_SENDER') {
        try {
          window.sessionStorage.setItem('swiftdrop_courier_runsheet_tab', 'FAILED');
        } catch {
          // Ignore storage errors
        }
      }
      await fetchParcel();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Status update failed.';
      toast.error(msg);
    } finally {
      setUpdating(false);
    }
  };

  // Complete Delivery with Proof Upload
  const handleCompleteDelivery = async () => {
    if (!parcel) return;

    if (!recipientName.trim()) {
      toast.error('Recipient name is strictly required.');
      return;
    }

    if (!signatureBlob) {
      toast.error('Recipient digital signature is strictly required.');
      return;
    }

    if (!photoFile) {
      toast.error('Doorstep proof photo is strictly required.');
      return;
    }

    setUpdating(true);
    try {
      // Upload both mandatory doorstep photo and recipient digital signature
      const uploadRes = await uploadDeliveryProof(parcel.id, photoFile, photoFile.name);
      const proofUrl = uploadRes.proofPhotoUrl;

      const sigRes = await uploadDeliveryProof(parcel.id, signatureBlob, `${parcel.id}_signature.png`);
      const signatureUrl = sigRes.proofPhotoUrl;

      // Execute DELIVERED status transition
      await updateParcelStatus(parcel.id, {
        targetStatus: 'DELIVERED',
        recipientSignatureName: recipientName.trim(),
        proofPhotoUrl: proofUrl,
        signatureImageUrl: signatureUrl,
        deliveryNote: deliveryNote.trim() || 'Successfully delivered to recipient',
      });

      toast.success('Parcel successfully marked as DELIVERED!');
      try {
        window.sessionStorage.setItem('swiftdrop_courier_runsheet_tab', 'OUT_FOR_DELIVERY');
      } catch {
        // Ignore storage errors in private browsing modes
      }
      await fetchParcel();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to complete delivery.';
      toast.error(msg);
    } finally {
      setUpdating(false);
    }
  };

  // Report Delivery Failure
  const handleReportFailure = async () => {
    if (!parcel) return;

    if (failureReason === 'OTHER' && !deliveryNote.trim()) {
      toast.error('Please enter a failure explanation note when selecting Other Reason.');
      return;
    }

    setUpdating(true);
    try {
      await updateParcelStatus(parcel.id, {
        targetStatus: 'FAILED',
        failureReason,
        deliveryNote: deliveryNote.trim() || `Delivery failed: ${failureReason}`,
      });

      toast.warning('Delivery attempt logged as FAILED.');
      setDeliveryNote('');
      setActiveAction('DELIVER');
      try {
        window.sessionStorage.setItem('swiftdrop_courier_runsheet_tab', 'FAILED');
      } catch {
        // Ignore storage errors
      }
      await fetchParcel();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record delivery failure.';
      toast.error(msg);
    } finally {
      setUpdating(false);
    }
  };

  // Stepper milestones (dynamically reflects FAILED on step 4 and RETURNED_TO_SENDER on step 5)
  const isReturned = parcel?.currentStatus === 'RETURNED_TO_SENDER';
  const isFailed = parcel?.currentStatus === 'FAILED';
  const isMaxFailed = isFailed && (parcel?.failureCount ?? 0) >= 3;

  const steps: { status: ParcelStatus; label: string }[] = [
    { status: 'ASSIGNED', label: 'Assigned' },
    { status: 'PICKED_UP', label: 'Picked Up' },
    { status: 'IN_TRANSIT', label: 'In Transit' },
    { status: isFailed ? 'FAILED' : 'OUT_FOR_DELIVERY', label: isFailed ? 'Attempt Failed' : 'Out for Delivery' },
    {
      status: isReturned || isMaxFailed ? 'RETURNED_TO_SENDER' : 'DELIVERED',
      label: isReturned || isMaxFailed ? 'Returning' : 'Delivered',
    },
  ];

  const getStepIndex = (status: ParcelStatus) => {
    switch (status) {
      case 'CREATED':
      case 'ASSIGNED':
        return 0;
      case 'PICKED_UP':
        return 1;
      case 'IN_TRANSIT':
        return 2;
      case 'OUT_FOR_DELIVERY':
      case 'FAILED':
        return 3;
      case 'DELIVERED':
      case 'RETURNED_TO_SENDER':
        return 4;
      default:
        return 0;
    }
  };

  const currentStep = parcel ? getStepIndex(parcel.currentStatus) : 0;

  if (loading) {
    

  return (
      <AppShell>
        <div className="max-w-xl mx-auto p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs mt-8">
          <RefreshCw className="w-8 h-8 mx-auto text-emerald-600 animate-spin mb-3" />
          <p className="text-sm font-medium text-slate-600">Loading delivery details...</p>
        </div>
      </AppShell>
    );
  }

  if (!parcel) {
    

  return (
      <AppShell>
        <div className="max-w-xl mx-auto p-8 text-center bg-white rounded-2xl border border-slate-200 mt-8 space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-800">Parcel Not Found</h2>
          <p className="text-xs text-slate-500">
            This parcel could not be loaded or is not assigned to your courier account.
          </p>
          <Link
            href="/courier/runsheet"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Runsheet
          </Link>
        </div>
      </AppShell>
    );
  }

  

  const backTab =
    parcel.currentStatus === 'DELIVERED' || parcel.currentStatus === 'OUT_FOR_DELIVERY'
      ? 'OUT_FOR_DELIVERY'
      : parcel.currentStatus === 'IN_TRANSIT'
      ? 'IN_TRANSIT'
      : parcel.currentStatus === 'PICKED_UP'
      ? 'PICKED_UP'
      : parcel.currentStatus === 'FAILED' || parcel.currentStatus === 'RETURNED_TO_SENDER'
      ? 'FAILED'
      : 'ASSIGNED';
  const backRunsheetHref = `/courier/runsheet?tab=${backTab}`;

  return (
    <AppShell>
      <div className="max-w-xl mx-auto space-y-4 sm:space-y-6 pb-16">
        {/* Navigation Back Link */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href={backRunsheetHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            Back to Runsheet
          </Link>
          <span className="font-mono text-xs font-bold text-slate-500 truncate">
            {parcel.trackingNumber}
          </span>
        </div>

        {/* Milestone Progress Stepper */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-2xs overflow-hidden">
          <div className="flex items-start justify-between relative">
            {/* Connector track centered vertically through the milestone circles */}
            <div className="absolute left-[10%] right-[10%] top-3.5 sm:top-4 -translate-y-1/2 h-1 bg-slate-100 rounded-full z-0 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  isReturned ? 'bg-rose-500' : isFailed ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{
                  width: `${(Math.max(0, Math.min(currentStep, steps.length - 1)) / Math.max(1, steps.length - 1)) * 100}%`,
                }}
              />
            </div>
            {steps.map((s, idx) => {
              const isCompleted = idx < currentStep;
              const isCurrent = idx === currentStep;
              const isTerminalDelivered = isCurrent && parcel.currentStatus === 'DELIVERED';
              const isTerminalReturned = isCurrent && isReturned;
              const isCurrentFailed = isCurrent && isFailed;

              return (
                <div key={s.status} className="flex-1 min-w-0 flex flex-col items-center relative z-10 px-0.5">
                  <div className="relative flex items-center justify-center">
                    {isCurrent && !isTerminalDelivered && !isTerminalReturned && (
                      <span
                        aria-hidden="true"
                        className={`absolute -inset-1 rounded-full animate-ping ${
                          isCurrentFailed ? 'bg-rose-400/50' : 'bg-emerald-400/50'
                        }`}
                      />
                    )}
                    <div
                      className={`relative w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        isTerminalDelivered
                          ? 'bg-emerald-600 text-white ring-4 ring-emerald-200 shadow-xs'
                          : isTerminalReturned
                          ? 'bg-rose-600 text-white ring-4 ring-rose-200 shadow-xs'
                          : isCurrentFailed
                          ? 'bg-rose-600 text-white ring-4 ring-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                          : isCompleted
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : isCurrent
                          ? 'bg-slate-900 text-white ring-4 ring-emerald-300/70 shadow-[0_0_16px_rgba(16,185,129,0.55)]'
                          : 'bg-white border-2 border-slate-200 text-slate-400'
                      }`}
                    >
                      {isTerminalDelivered ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : isTerminalReturned ? (
                        <ShieldAlert className="w-4 h-4" />
                      ) : isCurrentFailed ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : isCompleted ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-[9px] sm:text-[11px] font-semibold mt-1.5 text-center leading-tight sm:whitespace-nowrap ${
                      isTerminalReturned || isCurrentFailed
                        ? 'text-rose-700'
                        : isCurrent || isTerminalDelivered
                        ? 'text-slate-900'
                        : isCompleted
                        ? 'text-emerald-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Parcel Information Card */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-2xs space-y-4 overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Current Status
              </span>
              <h2 className="text-lg font-bold text-slate-900">{formatStatusLabel(parcel.currentStatus)}</h2>
              {(parcel.originZoneName || parcel.destinationZoneName) && (
                <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
                  <span className="font-medium text-slate-700">{parcel.originZoneName || 'Origin Hub'}</span>
                  <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="font-medium text-indigo-700">{parcel.destinationZoneName || 'Destination Hub'}</span>
                </p>
              )}
            </div>
            {parcel.failureCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap shrink-0">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                Attempt {parcel.failureCount}/3
              </span>
            )}
          </div>

          {/* Hub Routing Locations (Origin Hub -> Destination Hub) */}
          {(parcel.originHubLocation || parcel.destinationHubLocation) && (
            <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100 text-xs space-y-2">
              {parcel.originHubLocation && (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-semibold text-indigo-500 uppercase tracking-wider">
                      Origin Hub ({parcel.originZoneName || 'Origin'})
                    </span>
                    <p className="font-medium text-slate-700 break-words">{parcel.originHubLocation}</p>
                  </div>
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(parcel.originHubLocation)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 pt-0.5"
                  >
                    Maps <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              )}

              {parcel.destinationHubLocation && (
                <div className="pt-2 border-t border-indigo-100 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">
                      Destination Hub ({parcel.destinationZoneName || 'Destination'})
                    </span>
                    <p className="font-semibold text-slate-800 break-words">{parcel.destinationHubLocation}</p>
                  </div>
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(parcel.destinationHubLocation)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 pt-0.5"
                  >
                    Maps <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Recipient Details & Click-to-Call */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  Recipient
                </span>
                <p className="font-bold text-slate-800 text-sm break-words">{parcel.recipientName}</p>
              </div>

              {parcel.recipientPhone && (
                <a
                  href={`tel:${parcel.recipientPhone}`}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-xl text-xs font-semibold shadow-2xs hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  Call Recipient
                </a>
              )}
            </div>

            {/* Pickup Address with Google Maps link */}
            <div className="pt-2 border-t border-slate-200/60 flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0 flex-1">
                <MapPin className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Pickup Address
                  </span>
                  <p className="font-medium text-slate-700 break-words">{parcel.pickupAddress}</p>
                </div>
              </div>

              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(parcel.pickupAddress)}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 pt-0.5"
              >
                Maps <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>

            {/* Dropoff Address with Google Maps link */}
            <div className="pt-2 border-t border-slate-200/60 flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0 flex-1">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Delivery Address
                  </span>
                  <p className="font-medium text-slate-800 break-words">{parcel.dropoffAddress}</p>
                </div>
              </div>

              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(parcel.dropoffAddress)}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 pt-0.5"
              >
                Maps <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
          </div>

          {/* Package Details */}
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 min-w-0">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Weight</span>
              <p className="font-bold text-slate-800 truncate">{parcel.weightKg} kg</p>
            </div>
            <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 min-w-0">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Size</span>
              <p className="font-bold text-slate-800 truncate">{parcel.parcelSize}</p>
            </div>
            <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 min-w-0">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Fee</span>
              <p className="font-bold text-emerald-700 truncate">LKR {Number(parcel.estimatedFee).toFixed(2)}</p>
            </div>
          </div>
        </div>

        {/* Intermediate Milestone Transition Actions */}
        {parcel.currentStatus === 'ASSIGNED' && (
          <button
            onClick={() => handleTransition('PICKED_UP', 'Picked up from sender by courier')}
            disabled={updating}
            className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-indigo-200 transition-colors disabled:opacity-50"
          >
            {updating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Package className="w-5 h-5" />}
            Confirm Pickup
          </button>
        )}

        {parcel.currentStatus === 'PICKED_UP' && (
          <button
            onClick={() => handleTransition('IN_TRANSIT', 'Arrived at sorting hub')}
            disabled={updating}
            className="w-full py-3.5 bg-sky-600 hover:bg-sky-700 text-white rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-sky-200 transition-colors disabled:opacity-50"
          >
            {updating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Truck className="w-5 h-5" />}
            Mark In Transit
          </button>
        )}

        {parcel.currentStatus === 'IN_TRANSIT' && (
          <button
            onClick={() => handleTransition('OUT_FOR_DELIVERY', 'Departed hub for doorstep delivery')}
            disabled={updating}
            className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-emerald-200 transition-colors disabled:opacity-50"
          >
            {updating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Navigation className="w-5 h-5" />}
            Mark Out for Delivery
          </button>
        )}

        {/* Failed Delivery Recovery Mode: Re-attempt (< 3) or Return to Sender (>= 3) */}
        {parcel.currentStatus === 'FAILED' && (
          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-rose-200 shadow-2xs space-y-4">
            {parcel.lastFailureReason && (
              <div className="p-3 bg-rose-50/80 border border-rose-200 rounded-xl text-xs space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                  Last Logged Failure Reason
                </span>
                <p className="font-semibold text-rose-950 break-words">
                  {formatFailureReason(parcel.lastFailureReason)}
                </p>
                {parcel.lastFailureNote &&
                  parcel.lastFailureNote !== `Delivery failed: ${parcel.lastFailureReason}` && (
                    <p className="text-[11px] text-rose-700 break-words">
                      Note: {parcel.lastFailureNote}
                    </p>
                  )}
              </div>
            )}

            {parcel.failureCount < 3 ? (
              <>
                <div className="flex items-start gap-3 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-sm text-amber-950">
                      Delivery Attempt {parcel.failureCount}/3 Failed
                    </p>
                    <p className="text-amber-800 leading-relaxed">
                      This parcel is held at the destination hub for re-attempt. Start Attempt{' '}
                      <strong>{parcel.failureCount + 1}/3</strong> by marking it{' '}
                      <strong>Out for Delivery</strong> again when ready to re-deliver.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleTransition(
                      'OUT_FOR_DELIVERY',
                      `Starting delivery re-attempt #${parcel.failureCount + 1}`
                    )
                  }
                  disabled={updating}
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-emerald-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {updating ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Navigation className="w-4 h-4" />
                  )}
                  Retry Delivery (Mark Out for Delivery)
                </button>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900">
                  <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-sm text-rose-950">
                      Maximum Delivery Attempts Reached (3/3)
                    </p>
                    <p className="text-rose-800 leading-relaxed">
                      No further delivery re-attempts are permitted under SwiftDrop logistics policy.
                      Hand over the parcel at the destination hub to mark it as{' '}
                      <strong>Returning to Sender</strong>.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleTransition(
                      'RETURNED_TO_SENDER',
                      'Maximum failed attempts (3/3) reached; parcel handed over at destination hub to be sent back to sender'
                    )
                  }
                  disabled={updating}
                  className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {updating ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldAlert className="w-4 h-4" />
                  )}
                  Mark Returning to Sender
                </button>
              </>
            )}
          </div>
        )}

        {/* Final Execution Mode: Only when parcel is actively OUT_FOR_DELIVERY */}
        {parcel.currentStatus === 'OUT_FOR_DELIVERY' && (
          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-2xs space-y-4">
            {/* Mode Switch Tabs */}
            <div className="flex border-b border-slate-200">
              <button
                type="button"
                onClick={() => setActiveAction('DELIVER')}
                className={`flex-1 py-2.5 text-center text-xs font-bold border-b-2 transition-all ${
                  activeAction === 'DELIVER'
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                Complete Delivery
              </button>

              <button
                type="button"
                onClick={() => setActiveAction('FAIL')}
                className={`flex-1 py-2.5 text-center text-xs font-bold border-b-2 transition-all ${
                  activeAction === 'FAIL'
                    ? 'border-rose-600 text-rose-700'
                    : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                Report Failed Attempt
              </button>
            </div>

            {activeAction === 'DELIVER' ? (
              /* Complete Delivery Panel */
              <div className="space-y-4 pt-1">
                {/* Recipient Name Input */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                    Recipient Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="e.g. Nimal Perera"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* HTML5 Touch Signature Pad */}
                <SignaturePad onSignatureCapture={setSignatureBlob} disabled={updating} />

                {/* Camera / Photo Capture Input (Strictly Required) */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <Camera className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Doorstep Proof Photo <span className="text-rose-500">*</span>
                    </span>
                  </label>

                  {/* Visually hidden (sr-only) file inputs so mobile Chrome reliably opens rear camera */}
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoSelect}
                    className="sr-only"
                    aria-label="Take doorstep proof photo with camera"
                  />
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoSelect}
                    className="sr-only"
                    aria-label="Choose doorstep proof photo from files"
                  />

                  {photoPreview ? (
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 shadow-2xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoPreview}
                        alt="Proof preview"
                        className="w-full h-44 object-cover"
                      />
                      <button
                        type="button"
                        onClick={clearPhoto}
                        className="absolute top-2 right-2 p-1.5 bg-slate-900/80 hover:bg-slate-900 text-white rounded-full transition-colors cursor-pointer"
                        title="Remove photo"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="border-2 border-dashed border-slate-300 rounded-xl p-3.5 sm:p-4 bg-slate-50/60 space-y-2.5">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => cameraInputRef.current?.click()}
                          disabled={updating}
                          className="flex flex-col sm:flex-row items-center justify-center gap-1.5 px-3 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                        >
                          <Camera className="w-4 h-4 shrink-0" />
                          <span>Take Photo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => galleryInputRef.current?.click()}
                          disabled={updating}
                          className="flex flex-col sm:flex-row items-center justify-center gap-1.5 px-3 py-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                        >
                          <Upload className="w-4 h-4 shrink-0" />
                          <span>Choose File</span>
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400 text-center">
                        PNG, JPEG, WEBP up to 5MB — Both signature &amp; photo are required
                      </p>
                    </div>
                  )}
                </div>

                {/* Delivery Note */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                    Courier Delivery Note (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="e.g. Left with security officer at gate"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Submit Delivery Button */}
                <button
                  type="button"
                  onClick={handleCompleteDelivery}
                  disabled={updating}
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-emerald-200 transition-colors disabled:opacity-50"
                >
                  {updating ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Confirm & Complete Delivery
                </button>
              </div>
            ) : (
              /* Report Failure Panel */
              <div className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                    Failure Reason <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={failureReason}
                    onChange={(e) => setFailureReason(e.target.value as DeliveryFailureReason)}
                    className="w-full max-w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="RECIPIENT_UNAVAILABLE">Recipient Not Available at Doorstep</option>
                    <option value="INCORRECT_ADDRESS">Address Incorrect or Unreachable</option>
                    <option value="CUSTOMER_REJECTED">Recipient Refused to Accept Parcel</option>
                    <option value="SECURITY_ACCESS_RESTRICTED">Gated Community / Security Denied Entry</option>
                    <option value="DAMAGED_PARCEL">Parcel Damaged in Transit</option>
                    <option value="WEATHER_OR_ROAD_BLOCK">Roadblock / Severe Weather Conditions</option>
                    <option value="OTHER">Other Reason</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                    Failure Explanation Note{' '}
                    {failureReason === 'OTHER' ? (
                      <span className="text-rose-500">*</span>
                    ) : (
                      <span className="text-slate-400 font-medium normal-case">(Optional)</span>
                    )}
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryNote}
                    required={failureReason === 'OTHER'}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder={
                      failureReason === 'OTHER'
                        ? 'Please specify the reason for delivery failure...'
                        : 'Details about the failed attempt...'
                    }
                    className={`w-full px-3.5 py-2 text-sm bg-slate-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                      failureReason === 'OTHER' && !deliveryNote.trim()
                        ? 'border-rose-300'
                        : 'border-slate-200'
                    }`}
                  />
                </div>

                {parcel.failureCount >= 2 && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                    <div>
                      <span className="font-bold">Threshold Warning:</span>
                      <p>
                        This will be the 3rd and final failed attempt. Under SwiftDrop logistics
                        policy, no further re-attempts will be allowed and this parcel must be
                        marked as <strong>Returning to Sender</strong>.
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleReportFailure}
                  disabled={updating}
                  className="w-full py-3.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-rose-200 transition-colors disabled:opacity-50"
                >
                  {updating ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <AlertTriangle className="w-4 h-4" />
                  )}
                  Submit Failed Attempt
                </button>
              </div>
            )}
          </div>
        )}

        {/* Completed Terminal View */}
        {parcel.currentStatus === 'DELIVERED' && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h3 className="font-bold text-emerald-900 text-lg">Delivery Completed</h3>
            <p className="text-xs text-emerald-700">
              Proof of delivery has been uploaded to cloud storage and verified.
            </p>
            <Link
              href={backRunsheetHref}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Active Runsheet
            </Link>
          </div>
        )}

        {parcel.currentStatus === 'RETURNED_TO_SENDER' && (
          <div className="bg-slate-100 border border-slate-300 rounded-2xl p-5 sm:p-6 text-center space-y-3">
            <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto" />
            <h3 className="font-bold text-slate-900 text-lg">Returning to Sender</h3>
            <p className="text-xs text-slate-600">
              Maximum delivery attempts reached (3/3). Parcel has been handed over at the hub to be
              sent back to the sender.
            </p>
            {parcel.lastFailureReason && (
              <div className="bg-white border border-rose-200 rounded-xl p-3 text-left text-xs space-y-1 max-w-md mx-auto">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                  Final Failure Reason
                </span>
                <p className="font-semibold text-slate-800 break-words">
                  {formatFailureReason(parcel.lastFailureReason)}
                </p>
                {parcel.lastFailureNote &&
                  parcel.lastFailureNote !== `Delivery failed: ${parcel.lastFailureReason}` && (
                    <p className="text-[11px] text-slate-600 break-words">
                      Note: {parcel.lastFailureNote}
                    </p>
                  )}
              </div>
            )}
            <Link
              href={backRunsheetHref}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition-colors shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Runsheet
            </Link>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CourierDeliverPage() {
  

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold text-slate-500">Loading delivery details...</p>
          </div>
        </div>
      }
    >
      <CourierDeliverPageContent />
    </Suspense>
  );
}
