'use client';

import React, { Suspense, useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import CourierShiftToggle from '@/components/courier/CourierShiftToggle';
import PwaInstallBanner from '@/components/courier/PwaInstallBanner';
import { getCourierRunsheet, updateParcelStatus } from '@/services/courierService';
import {
  CourierParcelCard,
  CourierRunsheetResponse,
  ParcelStatus,
  formatFailureReason,
} from '@/types/courier';
import { useToast } from '@/components/layout/ToastContext';
import LiveConnectionBadge from '@/components/tracking/LiveConnectionBadge';
import { useStompTopic } from '@/lib/websocket';
import type { PortalParcelUpdate } from '@/types/tracking';
import {
  Package,
  Truck,
  MapPin,
  Phone,
  ArrowRight,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ChevronRight,
  ShieldAlert,
  Inbox,
  Navigation,
} from 'lucide-react';

type RunsheetTab = 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'FAILED';

const ACTIVE_TAB_STORAGE_KEY = 'swiftdrop_courier_runsheet_tab';
const VALID_TABS: RunsheetTab[] = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'FAILED'];

function readSavedSessionTab(): RunsheetTab {
  if (typeof window === 'undefined') return 'ASSIGNED';
  try {
    const saved = window.sessionStorage.getItem(ACTIVE_TAB_STORAGE_KEY) as RunsheetTab | null;
    if (saved && VALID_TABS.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors in private browsing modes
  }
  return 'ASSIGNED';
}

function CourierRunsheetContent({ initialUrlTab }: { initialUrlTab: RunsheetTab | null }) {
  const toast = useToast();

  const [runsheet, setRunsheet] = useState<CourierRunsheetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTabState] = useState<RunsheetTab>(initialUrlTab ?? 'ASSIGNED');
  const [tabReady, setTabReady] = useState<boolean>(initialUrlTab !== null);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  const tabBarRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Partial<Record<RunsheetTab, HTMLButtonElement | null>>>({});
  const prevTabIndexRef = useRef<number | null>(null);

  // Sync URL tab into sessionStorage or restore saved tab before paint when no URL param is given
  const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
  useIsomorphicLayoutEffect(() => {
    if (initialUrlTab) {
      try {
        window.sessionStorage.setItem(ACTIVE_TAB_STORAGE_KEY, initialUrlTab);
      } catch {
        // Ignore storage errors
      }
      setActiveTabState(initialUrlTab);
      setTabReady(true);
      return;
    }
    const restoredTab = readSavedSessionTab();
    setActiveTabState(restoredTab);
    setTabReady(true);
  }, [initialUrlTab]);

  const setActiveTab = useCallback((tab: RunsheetTab) => {
    setActiveTabState(tab);
    try {
      window.sessionStorage.setItem(ACTIVE_TAB_STORAGE_KEY, tab);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Direction-aware auto-scroll for the horizontal stage tab bar on mobile:
  // - Moving forward shifts the active tab toward the left so upcoming tabs on the right appear.
  // - Moving backward shifts the active tab toward the right so previous tabs on the left appear.
  // - Initial load centers the active tab so both neighboring stages are reachable.
  useEffect(() => {
    if (!tabReady) return;
    const currentIndex = VALID_TABS.indexOf(activeTab);
    const prevIndex = prevTabIndexRef.current;
    prevTabIndexRef.current = currentIndex;

    const container = tabBarRef.current;
    const activeButton = tabButtonRefs.current[activeTab];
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
      // Navigating forward: shift active tab left to reveal next 1-2 tabs on the right
      desiredLeft = buttonLeft - edgePeek;
    } else if (prevIndex !== null && currentIndex < prevIndex) {
      // Navigating backward: shift active tab right to reveal previous 1-2 tabs on the left
      desiredLeft = buttonRight - (container.clientWidth - edgePeek);
    } else {
      // Initial mount / direct URL tab: center the active tab
      desiredLeft = buttonLeft - (container.clientWidth - buttonRect.width) / 2;
    }

    const targetLeft = Math.max(0, Math.min(desiredLeft, maxScroll));

    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ left: targetLeft, behavior: 'smooth' });
    } else {
      container.scrollLeft = targetLeft;
    }
  }, [activeTab, tabReady]);

  const fetchRunsheet = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const data = await getCourierRunsheet();
      setRunsheet(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load daily runsheet.';
      toast.error(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void fetchRunsheet();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [fetchRunsheet]);

  const handleLiveRunsheetUpdate = useCallback(
    (update: PortalParcelUpdate) => {
      void fetchRunsheet(false);
      if (update.eventType === 'PARCEL_ASSIGNED' && update.trackingNumber) {
        toast.success(`New parcel assigned to your runsheet: ${update.trackingNumber}`);
      }
    },
    [fetchRunsheet, toast]
  );

  const courierTopic = runsheet?.courierId
    ? `/topic/couriers/${encodeURIComponent(runsheet.courierId)}`
    : null;
  const liveConnectionStatus = useStompTopic(courierTopic, handleLiveRunsheetUpdate);

  // Quick action: Confirm pickup directly from runsheet
  const handleConfirmPickup = async (parcelId: string, trackingNumber: string) => {
    setActionInProgress(parcelId);
    try {
      await updateParcelStatus(parcelId, {
        targetStatus: 'PICKED_UP',
        deliveryNote: 'Picked up from sender via quick runsheet action',
      });
      toast.success(`Parcel ${trackingNumber} marked as PICKED UP!`);
      await fetchRunsheet();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update pickup status.';
      toast.error(msg);
    } finally {
      setActionInProgress(null);
    }
  };

  const getStatusBadge = (status: ParcelStatus) => {
    switch (status) {
      case 'ASSIGNED':
      case 'CREATED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap shrink-0">
            <Clock className="w-3 h-3 shrink-0" /> Ready for Pickup
          </span>
        );
      case 'PICKED_UP':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 whitespace-nowrap shrink-0">
            <Package className="w-3 h-3 shrink-0" /> Picked Up
          </span>
        );
      case 'IN_TRANSIT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap shrink-0">
            <Truck className="w-3 h-3 shrink-0" /> In Transit
          </span>
        );
      case 'OUT_FOR_DELIVERY':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
            <Navigation className="w-3 h-3 text-emerald-600 animate-pulse shrink-0" /> Out for Delivery
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap shrink-0">
            <AlertTriangle className="w-3 h-3 shrink-0" /> Attempt Failed
          </span>
        );
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap shrink-0">
            <CheckCircle2 className="w-3 h-3 shrink-0" /> Delivered
          </span>
        );
      case 'RETURNED_TO_SENDER':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap shrink-0">
            <ShieldAlert className="w-3 h-3 shrink-0" /> Returning to Sender
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 whitespace-nowrap shrink-0">
            {status}
          </span>
        );
    }
  };

  const filterParcels = (parcels: CourierParcelCard[]) => {
    if (!searchQuery.trim()) return parcels;
    const query = searchQuery.trim().toLowerCase();
    return parcels.filter((p) =>
      [
        p.trackingNumber,
        p.recipientName,
        p.recipientPhone,
        p.pickupAddress,
        p.dropoffAddress,
        p.originZoneName,
        p.originHubLocation,
        p.destinationZoneName,
        p.destinationHubLocation,
        p.lastFailureReason,
        formatFailureReason(p.lastFailureReason),
        p.lastFailureNote,
      ].some((field) => field?.toLowerCase().includes(query))
    );
  };

  const sortByOldestFirst = (parcels: CourierParcelCard[]) =>
    [...parcels].sort((a, b) => {
      const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return timeA - timeB;
    });

  const allParcels = runsheet ? sortByOldestFirst([...runsheet.pickups, ...runsheet.deliveries]) : [];
  const assignedAll = allParcels.filter((p) => p.currentStatus === 'ASSIGNED' || p.currentStatus === 'CREATED');
  const pickedUpAll = allParcels.filter((p) => p.currentStatus === 'PICKED_UP');
  const inTransitAll = allParcels.filter((p) => p.currentStatus === 'IN_TRANSIT');
  const outForDeliveryAll = allParcels.filter((p) => p.currentStatus === 'OUT_FOR_DELIVERY');
  const failedAll = allParcels.filter((p) => p.currentStatus === 'FAILED');

  const stageConfig: Record<
    RunsheetTab,
    {
      label: string;
      shortLabel: string;
      items: CourierParcelCard[];
      emptyTitle: string;
      emptyDesc: string;
      activeClass: string;
      metricActiveClass: string;
      metricLabelClass: string;
      metricValueClass: string;
      icon: React.ReactNode;
    }
  > = {
    ASSIGNED: {
      label: 'Assigned',
      shortLabel: 'Assigned',
      items: filterParcels(assignedAll),
      emptyTitle: 'No assigned pickups',
      emptyDesc: 'All assigned pickup requests have been collected or none assigned yet.',
      activeClass: 'bg-indigo-600 text-white shadow-sm',
      metricActiveClass: 'bg-indigo-50/80 border-indigo-200 shadow-xs',
      metricLabelClass: 'text-indigo-700',
      metricValueClass: 'text-indigo-900',
      icon: <Clock className="w-4 h-4" />,
    },
    PICKED_UP: {
      label: 'Picked Up',
      shortLabel: 'Picked Up',
      items: filterParcels(pickedUpAll),
      emptyTitle: 'No picked up parcels',
      emptyDesc: 'Confirm pickups from the Assigned tab to move them here.',
      activeClass: 'bg-sky-600 text-white shadow-sm',
      metricActiveClass: 'bg-sky-50/80 border-sky-200 shadow-xs',
      metricLabelClass: 'text-sky-700',
      metricValueClass: 'text-sky-900',
      icon: <Package className="w-4 h-4" />,
    },
    IN_TRANSIT: {
      label: 'In Transit',
      shortLabel: 'In Transit',
      items: filterParcels(inTransitAll),
      emptyTitle: 'No parcels in transit',
      emptyDesc: 'Parcels traveling between origin and destination hubs will appear here.',
      activeClass: 'bg-amber-600 text-white shadow-sm',
      metricActiveClass: 'bg-amber-50/80 border-amber-200 shadow-xs',
      metricLabelClass: 'text-amber-700',
      metricValueClass: 'text-amber-900',
      icon: <Truck className="w-4 h-4" />,
    },
    OUT_FOR_DELIVERY: {
      label: 'Out for Delivery',
      shortLabel: 'Out for Delivery',
      items: filterParcels(outForDeliveryAll),
      emptyTitle: 'No parcels out for delivery',
      emptyDesc: 'Parcels dispatched for final doorstep delivery will appear here.',
      activeClass: 'bg-emerald-600 text-white shadow-sm',
      metricActiveClass: 'bg-emerald-50/80 border-emerald-200 shadow-xs',
      metricLabelClass: 'text-emerald-700',
      metricValueClass: 'text-emerald-900',
      icon: <Navigation className="w-4 h-4" />,
    },
    FAILED: {
      label: 'Failed',
      shortLabel: 'Failed',
      items: filterParcels(failedAll),
      emptyTitle: 'No failed deliveries',
      emptyDesc: 'Any failed delivery attempts needing re-attempt or return will appear here.',
      activeClass: 'bg-rose-600 text-white shadow-sm',
      metricActiveClass: 'bg-rose-50/80 border-rose-200 shadow-xs',
      metricLabelClass: 'text-rose-700',
      metricValueClass: 'text-rose-900',
      icon: <AlertTriangle className="w-4 h-4" />,
    },
  };

  const tabOrder: RunsheetTab[] = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'FAILED'];
  const currentStage = stageConfig[activeTab];

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6 pb-12">
        {/* PWA Install Prompt Banner (Mobile & Desktop) */}
        <PwaInstallBanner />

        {/* Top Header Card */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm shadow-emerald-200 shrink-0">
                  <Truck className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
                      Courier Runsheet
                    </h1>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
                      Active Total: {runsheet ? runsheet.totalActiveParcels : 0}
                    </span>
                    <LiveConnectionBadge status={liveConnectionStatus} />
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    Daily Active Pickup & Delivery Tasks
                  </p>
                </div>
              </div>
            </div>

            {/* Shift Availability Toggle (hidden on mobile since Navbar already displays it) */}
            <div className="hidden sm:block sm:w-auto shrink-0">
              <CourierShiftToggle />
            </div>
          </div>

          {/* Quick Stage Metrics Bar (Read-only summary counters) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3 mt-4 pt-4 border-t border-slate-100">
            {tabOrder.map((tabKey) => {
              const cfg = stageConfig[tabKey];
              const rawCount =
                tabKey === 'ASSIGNED'
                  ? assignedAll.length
                  : tabKey === 'PICKED_UP'
                  ? pickedUpAll.length
                  : tabKey === 'IN_TRANSIT'
                  ? inTransitAll.length
                  : tabKey === 'OUT_FOR_DELIVERY'
                  ? outForDeliveryAll.length
                  : failedAll.length;
              return (
                <div
                  key={tabKey}
                  className={`rounded-xl p-2.5 sm:p-3 flex flex-col items-center justify-between border bg-slate-50 border-slate-200/60 ${
                    tabKey === 'FAILED' ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                >
                  <span className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap ${cfg.metricLabelClass}`}>
                    {cfg.shortLabel}
                  </span>
                  <p className={`text-xl sm:text-2xl font-extrabold mt-1 ${cfg.metricValueClass}`}>
                    {rawCount}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Search & Refresh Actions */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by tracking #, name, or address..."
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent shadow-2xs"
            />
          </div>

          <button
            onClick={() => fetchRunsheet(true)}
            disabled={refreshing}
            className="p-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-2xs shrink-0"
            title="Refresh Runsheet"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>

        {/* Stage Tab Navigation */}
        <div
          ref={tabBarRef}
          className="relative flex items-center gap-1.5 overflow-x-auto scroll-smooth border border-slate-200 bg-slate-100/90 p-1.5 rounded-xl"
        >
          {tabOrder.map((tabKey) => {
            const cfg = stageConfig[tabKey];
            const isActive = tabReady && activeTab === tabKey;
            const count = cfg.items.length;
            return (
              <button
                key={tabKey}
                ref={(el) => {
                  tabButtonRefs.current[tabKey] = el;
                }}
                onClick={() => setActiveTab(tabKey)}
                className={`flex-1 min-w-fit shrink-0 px-2.5 sm:px-3 py-2 text-center font-semibold text-xs sm:text-sm rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? cfg.activeClass
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                }`}
              >
                {cfg.icon}
                <span>{cfg.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold leading-none ${
                    isActive
                      ? 'bg-white/25 text-white'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Content Section */}
        {loading ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <RefreshCw className="w-8 h-8 mx-auto text-emerald-600 animate-spin mb-3" />
            <p className="text-sm font-medium text-slate-600">Loading daily runsheet...</p>
          </div>
        ) : activeTab === 'ASSIGNED' ? (
          /* Assigned (Pickups) List */
          <div className="space-y-3">
            {currentStage.items.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs">
                <Inbox className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <h3 className="font-semibold text-slate-700">{currentStage.emptyTitle}</h3>
                <p className="text-xs text-slate-500 mt-1">{currentStage.emptyDesc}</p>
              </div>
            ) : (
              currentStage.items.map((parcel) => (
                <div
                  key={parcel.id}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs hover:shadow-xs transition-shadow space-y-3 overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <span className="font-mono font-bold text-sm text-slate-900 tracking-wider block truncate">
                        {parcel.trackingNumber}
                      </span>
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-0.5">
                        <span>{parcel.originZoneName || 'Zone A'}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{parcel.destinationZoneName || 'Zone B'}</span>
                      </p>
                      {parcel.destinationHubLocation && (
                        <p className="text-[11px] text-indigo-600/80 mt-0.5 break-words sm:truncate sm:max-w-md">
                          Hub: {parcel.destinationHubLocation}
                        </p>
                      )}
                    </div>
                    {getStatusBadge(parcel.currentStatus)}
                  </div>

                  {/* Pickup Address */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1.5">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          Pickup Address
                        </span>
                        <p className="text-slate-800 font-medium break-words">{parcel.pickupAddress}</p>
                      </div>
                    </div>
                  </div>

                  {/* Parcel Specs & Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="text-xs text-slate-600 min-w-0">
                      <span className="font-medium text-slate-800">{parcel.weightKg} kg</span> •{' '}
                      <span className="text-slate-500">{parcel.parcelSize}</span> •{' '}
                      <span className="font-semibold text-emerald-700 whitespace-nowrap">
                        LKR {Number(parcel.estimatedFee).toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
                      <button
                        onClick={() => handleConfirmPickup(parcel.id, parcel.trackingNumber)}
                        disabled={actionInProgress === parcel.id}
                        className="px-3.5 py-2 sm:px-3 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
                      >
                        {actionInProgress === parcel.id ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        Confirm Pickup
                      </button>

                      <Link
                        href={`/courier/deliver/${parcel.id}`}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors shrink-0"
                        title="View Details"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* Stage Delivery / Transit List */
          <div className="space-y-3">
            {currentStage.items.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs">
                <Inbox className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <h3 className="font-semibold text-slate-700">{currentStage.emptyTitle}</h3>
                <p className="text-xs text-slate-500 mt-1">{currentStage.emptyDesc}</p>
              </div>
            ) : (
              currentStage.items.map((parcel) => (
                <div
                  key={parcel.id}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs hover:shadow-xs transition-shadow space-y-3 overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <span className="font-mono font-bold text-sm text-slate-900 tracking-wider block truncate">
                        {parcel.trackingNumber}
                      </span>
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-0.5">
                        <span>{parcel.originZoneName || 'Zone A'}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{parcel.destinationZoneName || 'Zone B'}</span>
                      </p>
                      {parcel.destinationHubLocation && (
                        <p className="text-[11px] text-indigo-600/80 mt-0.5 break-words sm:truncate sm:max-w-md">
                          Hub: {parcel.destinationHubLocation}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end sm:flex-row sm:items-center gap-1.5 shrink-0">
                      {parcel.failureCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap shrink-0">
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                          Attempt {parcel.failureCount}/3
                        </span>
                      )}
                      {getStatusBadge(parcel.currentStatus)}
                    </div>
                  </div>

                  {/* Recipient & Destination Details */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-2">
                    <div className="flex items-start gap-2 pb-2 border-b border-slate-200/60">
                      <MapPin className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          Pickup Address
                        </span>
                        <p className="text-slate-700 font-medium break-words">{parcel.pickupAddress}</p>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            Dropoff Address
                          </span>
                          <p className="text-slate-800 font-medium break-words">{parcel.dropoffAddress}</p>
                        </div>
                      </div>

                      {/* Click-to-call Phone Button */}
                      {parcel.recipientPhone && (
                        <a
                          href={`tel:${parcel.recipientPhone}`}
                          className="flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-semibold border border-emerald-200 transition-colors whitespace-nowrap shrink-0"
                          title="Call Recipient"
                        >
                          <Phone className="w-3 h-3 shrink-0" />
                          Call
                        </a>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 pl-6 break-words">
                      Recipient: <span className="font-semibold text-slate-700">{parcel.recipientName}</span>
                    </div>
                  </div>

                  {/* Last Failure Reason Banner (shown on failed or previously-failed parcels) */}
                  {parcel.failureCount > 0 && parcel.lastFailureReason && (
                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50/90 border border-rose-200/80 text-xs">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-semibold text-rose-900 break-words">
                          <span className="text-[10px] uppercase tracking-wider text-rose-600 block sm:inline sm:mr-1.5">
                            Last Failure Reason:
                          </span>
                          {formatFailureReason(parcel.lastFailureReason)}
                        </p>
                        {parcel.lastFailureNote &&
                          parcel.lastFailureNote !== `Delivery failed: ${parcel.lastFailureReason}` && (
                            <p className="text-[11px] text-rose-700 break-words">
                              Note: {parcel.lastFailureNote}
                            </p>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="text-xs text-slate-600 min-w-0">
                      <span className="font-medium text-slate-800">{parcel.weightKg} kg</span> •{' '}
                      <span className="font-semibold text-emerald-700 whitespace-nowrap">
                        LKR {Number(parcel.estimatedFee).toFixed(2)}
                      </span>
                    </div>

                    <Link
                      href={`/courier/deliver/${parcel.id}`}
                      className={`px-4 py-2 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ml-auto transition-colors shadow-2xs ${
                        parcel.currentStatus === 'PICKED_UP'
                          ? 'bg-sky-600 hover:bg-sky-700'
                          : parcel.currentStatus === 'IN_TRANSIT'
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : parcel.currentStatus === 'FAILED'
                          ? parcel.failureCount >= 3
                            ? 'bg-slate-800 hover:bg-slate-900'
                            : 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      {parcel.currentStatus === 'FAILED' && parcel.failureCount >= 3 ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {parcel.currentStatus === 'PICKED_UP'
                        ? 'Send to Transit'
                        : parcel.currentStatus === 'IN_TRANSIT'
                        ? 'Out for Delivery'
                        : parcel.currentStatus === 'FAILED'
                        ? parcel.failureCount >= 3
                          ? 'Return to Sender'
                          : 'Retry Delivery'
                        : 'Complete Delivery'}
                      <ChevronRight className="w-3.5 h-3.5 ml-0.5 shrink-0" />
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function CourierRunsheetWithSearchParams() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') as RunsheetTab | null;
  const validUrlTab = tabParam && VALID_TABS.includes(tabParam) ? tabParam : null;
  // Keying by validUrlTab guarantees Next.js never reuses a stale cached tab state on return navigation
  return <CourierRunsheetContent key={validUrlTab ?? 'default'} initialUrlTab={validUrlTab} />;
}

export default function CourierRunsheetPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="max-w-5xl mx-auto p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <RefreshCw className="w-8 h-8 mx-auto text-emerald-600 animate-spin mb-3" />
            <p className="text-sm font-medium text-slate-600">Loading daily runsheet...</p>
          </div>
        </AppShell>
      }
    >
      <CourierRunsheetWithSearchParams />
    </Suspense>
  );
}
