'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import Link from 'next/link';
import AppShell from '@/components/layout/AppShell';
import { getCourierHistory } from '@/services/courierService';
import {
  CourierDeliveryHistoryItem,
  CourierHistoryResponse,
  ParcelStatus,
  formatFailureReason,
} from '@/types/courier';
import { useToast } from '@/components/layout/ToastContext';
import {
  History,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Search,
  RefreshCw,
  Package,
  MapPin,
  Phone,
  Calendar,
  Camera,
  FileCheck2,
  X,
  ExternalLink,
  ArrowLeft,
  DollarSign,
  TrendingUp,
} from 'lucide-react';

function CourierHistoryContent() {
  const toast = useToast();

  const [historyData, setHistoryData] = useState<CourierHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'ALL' | 'DELIVERED' | 'FAILED' | 'RETURNED_TO_SENDER'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const historyTabOrder: Array<'ALL' | 'DELIVERED' | 'FAILED' | 'RETURNED_TO_SENDER'> = [
    'ALL',
    'DELIVERED',
    'FAILED',
    'RETURNED_TO_SENDER',
  ];
  const historyTabBarRef = useRef<HTMLDivElement | null>(null);
  const historyTabRefs = useRef<
    Partial<Record<'ALL' | 'DELIVERED' | 'FAILED' | 'RETURNED_TO_SENDER', HTMLButtonElement | null>>
  >({});
  const prevHistoryTabIndexRef = useRef<number | null>(null);

  // Selected proof for image lightbox modal
  const [selectedProof, setSelectedProof] = useState<CourierDeliveryHistoryItem | null>(null);

  // Direction-aware auto-scroll on narrow screens so moving forward reveals right tabs
  // and moving backward reveals left tabs
  useEffect(() => {
    const currentIndex = historyTabOrder.indexOf(activeTab);
    const prevIndex = prevHistoryTabIndexRef.current;
    prevHistoryTabIndexRef.current = currentIndex;

    const container = historyTabBarRef.current;
    const activeButton = historyTabRefs.current[activeTab];
    if (!container || !activeButton) return;

    const maxScroll = container.scrollWidth - container.clientWidth;
    if (maxScroll <= 0) return;

    const buttonRect = activeButton.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const buttonLeft = buttonRect.left - containerRect.left + container.scrollLeft;
    const buttonRight = buttonLeft + buttonRect.width;
    const edgePeek = Math.min(72, container.clientWidth * 0.22);

    let desiredLeft: number;
    if (prevIndex !== null && currentIndex > prevIndex) {
      desiredLeft = buttonLeft - edgePeek;
    } else if (prevIndex !== null && currentIndex < prevIndex) {
      desiredLeft = buttonRight - (container.clientWidth - edgePeek);
    } else {
      desiredLeft = buttonLeft - (container.clientWidth - buttonRect.width) / 2;
    }

    const targetLeft = Math.max(0, Math.min(desiredLeft, maxScroll));

    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ left: targetLeft, behavior: 'smooth' });
    } else {
      container.scrollLeft = targetLeft;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const fetchHistory = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const data = await getCourierHistory();
      setHistoryData(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load delivery history.';
      toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void fetchHistory();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [fetchHistory]);

  // Filter items by status tab and search query
  const filteredItems = useMemo(() => {
    if (!historyData?.history) return [];

    return historyData.history.filter((item) => {
      // Tab filter
      if (activeTab !== 'ALL' && item.finalStatus !== activeTab) {
        return false;
      }

      // Search filter across all visible card fields
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const searchableFields = [
          item.trackingNumber,
          item.recipientName,
          item.recipientPhone,
          item.pickupAddress,
          item.dropoffAddress,
          item.originZoneName,
          item.originHubLocation,
          item.destinationZoneName,
          item.destinationHubLocation,
          item.deliveryNote,
          item.recipientSignatureName,
          item.failureReason,
          formatFailureReason(item.failureReason),
        ];
        return searchableFields.some((field) => field?.toLowerCase().includes(q));
      }

      return true;
    });
  }, [historyData, activeTab, searchQuery]);

  const successRate = useMemo(() => {
    if (!historyData || historyData.totalCompleted === 0) return 0;
    return Math.round((historyData.deliveredCount / historyData.totalCompleted) * 100);
  }, [historyData]);

  const formatTimestamp = (ts?: string | null) => {
    if (!ts) return 'N/A';
    try {
      const d = new Date(ts);
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return ts;
    }
  };

  const getStatusBadge = (status: ParcelStatus) => {
    switch (status) {
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" /> Delivered
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap shrink-0">
            <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" /> Delivery Failed
          </span>
        );
      case 'RETURNED_TO_SENDER':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap shrink-0">
            <ShieldAlert className="w-3 h-3 text-slate-600 shrink-0" /> Returning to Sender
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-50 text-slate-600 border border-slate-200 whitespace-nowrap shrink-0">
            {status}
          </span>
        );
    }
  };

  // Resolve proof photo full URL for browser rendering
  const getProofImageSrc = (url?: string | null) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    // Relative local fallback URL (e.g. /api/v1/parcels/proofs/...)
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
    return `${baseUrl}${url}`;
  };

  return (
    <AppShell>
      <div className="space-y-6 pb-12 max-w-5xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 shadow-2xs">
              <History className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Delivery History</h1>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap shrink-0">
                  Audit Log
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Past completed deliveries, verified digital signatures, and doorstep proof photos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/courier/runsheet"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              Active Runsheet
            </Link>

            <button
              type="button"
              onClick={() => fetchHistory(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200 transition-colors shadow-2xs disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              title="Refresh delivery history"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* KPI Metrics Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1 text-slate-400 mb-1">
              <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider truncate">Total Completed</span>
              <Package className="w-4 h-4 text-indigo-500 shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-900">{historyData?.totalCompleted ?? 0}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Archived courier deliveries</p>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1 text-slate-400 mb-1">
              <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider truncate">Delivered</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-emerald-600">{historyData?.deliveredCount ?? 0}</p>
            <div className="flex items-center gap-1 text-[10px] text-emerald-700 font-semibold mt-0.5">
              <TrendingUp className="w-3 h-3 shrink-0" />
              <span className="truncate">{successRate}% Success Rate</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1 text-slate-400 mb-1">
              <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider truncate">Delivery Failed</span>
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-rose-600">{historyData?.failedCount ?? 0}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Logged failure attempts</p>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1 text-slate-400 mb-1">
              <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider truncate">Returning</span>
              <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-700">{historyData?.returnedCount ?? 0}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Handed over at hub for return</p>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          {/* Partition Tabs */}
          <div
            ref={historyTabBarRef}
            className="relative flex border-b border-slate-100 pb-2 overflow-x-auto scroll-smooth gap-1"
          >
            <button
              ref={(el) => {
                historyTabRefs.current.ALL = el;
              }}
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              All ({historyData?.totalCompleted ?? 0})
            </button>

            <button
              ref={(el) => {
                historyTabRefs.current.DELIVERED = el;
              }}
              type="button"
              onClick={() => setActiveTab('DELIVERED')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'DELIVERED'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Delivered ({historyData?.deliveredCount ?? 0})
            </button>

            <button
              ref={(el) => {
                historyTabRefs.current.FAILED = el;
              }}
              type="button"
              onClick={() => setActiveTab('FAILED')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'FAILED'
                  ? 'bg-rose-600 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Failed ({historyData?.failedCount ?? 0})
            </button>

            <button
              ref={(el) => {
                historyTabRefs.current.RETURNED_TO_SENDER = el;
              }}
              type="button"
              onClick={() => setActiveTab('RETURNED_TO_SENDER')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'RETURNED_TO_SENDER'
                  ? 'bg-slate-700 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Returning ({historyData?.returnedCount ?? 0})
            </button>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by tracking #, recipient name, address, or note..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
            />
          </div>
        </div>

        {/* Content List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200 animate-pulse space-y-3">
                <div className="flex justify-between items-center">
                  <div className="h-4 w-32 bg-slate-200 rounded" />
                  <div className="h-4 w-20 bg-slate-200 rounded-full" />
                </div>
                <div className="h-3 w-48 bg-slate-100 rounded" />
                <div className="h-3 w-full bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs">
            <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
              <Package className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">No delivery records found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {searchQuery
                ? 'No deliveries matched your search filter. Try clearing the search query.'
                : 'You have not completed any deliveries in this category yet.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => (
              <div
                key={item.parcelId}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-slate-300 transition-all space-y-3.5 overflow-hidden"
              >
                {/* Top Row: Tracking & Status */}
                <div className="flex items-start sm:items-center justify-between flex-wrap gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded-md">
                      {item.trackingNumber}
                    </span>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 whitespace-nowrap">
                      <Calendar className="w-3 h-3 shrink-0" />
                      {formatTimestamp(item.completedAt)}
                    </span>
                  </div>

                  <div className="shrink-0">{getStatusBadge(item.finalStatus)}</div>
                </div>

                {/* Recipient, Pickup & Dropoff Info */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Recipient
                    </span>
                    <p className="font-bold text-slate-800 text-sm mt-0.5 break-words">{item.recipientName}</p>
                    {item.recipientPhone && (
                      <a
                        href={`tel:${item.recipientPhone}`}
                        className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:text-indigo-800 font-medium mt-0.5"
                      >
                        <Phone className="w-3 h-3 shrink-0" />
                        {item.recipientPhone}
                      </a>
                    )}
                  </div>

                  {item.pickupAddress && (
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Pickup Address
                      </span>
                      <p className="text-slate-700 font-medium mt-0.5 flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                        <span className="min-w-0 flex-1 break-words">
                          {item.pickupAddress}
                          {item.originZoneName && (
                            <span className="text-[10px] text-slate-400 block break-words">
                              ({item.originZoneName}{item.originHubLocation ? ` • ${item.originHubLocation}` : ''})
                            </span>
                          )}
                        </span>
                      </p>
                    </div>
                  )}

                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Delivery Address
                    </span>
                    <p className="text-slate-700 font-medium mt-0.5 flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="min-w-0 flex-1 break-words">
                        {item.dropoffAddress}
                        {item.destinationZoneName && (
                          <span className="text-[10px] text-slate-400 block break-words">
                            ({item.destinationZoneName}{item.destinationHubLocation ? ` • ${item.destinationHubLocation}` : ''})
                          </span>
                        )}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Package Metrics & Verification Proof Summary */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pt-1 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-4 text-slate-500 text-[11px]">
                    <span className="whitespace-nowrap">
                      <strong className="text-slate-700">{item.weightKg}</strong> kg
                    </span>
                    <span>•</span>
                    <span className="whitespace-nowrap">
                      Size: <strong className="text-slate-700">{item.parcelSize}</strong>
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-emerald-700 inline-flex items-center whitespace-nowrap">
                      <DollarSign className="w-3 h-3 shrink-0" />
                      LKR {Number(item.estimatedFee).toFixed(2)}
                    </span>
                  </div>

                  {/* Proof Actions */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.recipientSignatureName && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-lg text-[11px] font-semibold max-w-full break-words">
                        <FileCheck2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        Signed by: {item.recipientSignatureName}
                      </span>
                    )}

                    {(item.proofPhotoUrl || item.signatureImageUrl) && (
                      <button
                        type="button"
                        onClick={() => setSelectedProof(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-lg text-[11px] font-semibold transition-colors shadow-2xs whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        {item.signatureImageUrl && item.proofPhotoUrl && item.signatureImageUrl !== item.proofPhotoUrl
                          ? 'View Proof & Signature'
                          : item.signatureImageUrl
                            ? 'View Signature'
                            : 'View Proof Photo'}
                      </button>
                    )}

                    {item.failureReason && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-[11px] font-semibold max-w-full break-words">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        Reason: {formatFailureReason(item.failureReason)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Delivery Note if present */}
                {item.deliveryNote && (
                  <div className="text-[11px] text-slate-600 bg-slate-100/70 p-2.5 rounded-lg border border-slate-200/60 break-words">
                    <span className="font-semibold text-slate-700">Courier Note:</span> {item.deliveryNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Proof Photo Lightbox Modal */}
        {selectedProof && (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
              {/* Modal Header */}
              <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-slate-900 text-sm">Delivery Proof Verification</h3>
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    {selectedProof.trackingNumber} • {selectedProof.recipientName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProof(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body / Proof Photo & Signature */}
              <div className="p-4 space-y-3 flex-1 overflow-y-auto">
                {selectedProof.proofPhotoUrl &&
                  selectedProof.proofPhotoUrl !== selectedProof.signatureImageUrl && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Doorstep Proof Photo
                      </span>
                      <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center min-h-[180px] sm:min-h-[200px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getProofImageSrc(selectedProof.proofPhotoUrl)}
                          alt={`Proof for ${selectedProof.trackingNumber}`}
                          className="max-h-[280px] sm:max-h-[300px] w-full object-contain"
                        />
                      </div>
                    </div>
                  )}

                {selectedProof.signatureImageUrl && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Recipient Digital Signature
                    </span>
                    <div className="relative rounded-xl overflow-hidden bg-white border border-dashed border-slate-300 flex items-center justify-center p-3 min-h-[110px] sm:min-h-[120px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getProofImageSrc(selectedProof.signatureImageUrl)}
                        alt={`Signature for ${selectedProof.trackingNumber}`}
                        className="max-h-[140px] w-full object-contain"
                      />
                    </div>
                  </div>
                )}

                {/* Details Footer */}
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1.5">
                  {selectedProof.recipientSignatureName && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 shrink-0">Recipient Signature:</span>
                      <span className="font-semibold text-slate-800 text-right break-words">
                        {selectedProof.recipientSignatureName}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Completed At:</span>
                    <span className="font-medium text-slate-700 text-right">
                      {formatTimestamp(selectedProof.completedAt)}
                    </span>
                  </div>

                  {selectedProof.deliveryNote && (
                    <div className="pt-1.5 text-slate-600 border-t border-slate-200/60 break-words">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Note:</span>
                      {selectedProof.deliveryNote}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="p-3.5 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
                <a
                  href={getProofImageSrc(selectedProof.proofPhotoUrl || selectedProof.signatureImageUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
                >
                  Open Full Image <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>

                <button
                  type="button"
                  onClick={() => setSelectedProof(null)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CourierHistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold text-slate-500">Loading delivery history...</p>
          </div>
        </div>
      }
    >
      <CourierHistoryContent />
    </Suspense>
  );
}

