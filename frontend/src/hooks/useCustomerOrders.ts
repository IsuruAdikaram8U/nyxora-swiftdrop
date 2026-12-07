'use client';

import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  CustomerOrderQuery,
  OrderStatusFilter,
  OrderSummary,
  PagedOrderResponse,
  ParcelStatus,
} from '@/types/order';
import {
  getCustomerOrders,
  downloadReceiptPdf,
  cancelParcelBooking,
} from '@/services/parcelService';
import { useToast } from '@/components/layout/ToastContext';

/**
 * Maps UI status filter tabs to backend ParcelStatus values.
 */
function mapFilterToBackendStatus(filter: OrderStatusFilter): ParcelStatus | undefined {
  switch (filter) {
    case 'IN_TRANSIT':
      return 'IN_TRANSIT';
    case 'OUT_FOR_DELIVERY':
      return 'OUT_FOR_DELIVERY';
    case 'DELIVERED':
      return 'DELIVERED';
    case 'CREATED':
      return 'CREATED';
    case 'FAILED_OR_RETURNED':
      return 'FAILED';
    case 'ALL':
    default:
      return undefined;
  }
}

export function useCustomerOrders() {
  const toast = useToast();

  // Pagination & Filtering State
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');

  // Data & Lifecycle State
  const [pagedData, setPagedData] = useState<PagedOrderResponse<OrderSummary>>({
    content: [],
    pageNumber: 0,
    pageSize: 10,
    totalElements: 0,
    totalPages: 0,
    isFirst: true,
    isLast: true,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Per-order receipt download loading tracker
  const [receiptLoadingMap, setReceiptLoadingMap] = useState<Record<string, boolean>>({});
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);

  // Detail Modal inspection state
  const [selectedOrder, setSelectedOrder] = useState<OrderSummary | null>(null);

  // Debounce search query input (350ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Reset page when filter or search changes
  const handleStatusFilterChange = useCallback((newFilter: OrderStatusFilter) => {
    setStatusFilter(newFilter);
    setPage(0);
  }, []);

  const handlePageSizeChange = useCallback((newSize: number) => {
    setPageSize(newSize);
    setPage(0);
  }, []);

  const handleSearchChange = useCallback((text: string) => {
    setSearchQuery(text);
    setPage(0);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchQuery('');
    setDebouncedSearch('');
    setPage(0);
  }, []);

  // Fetch orders from parcel service
  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query: CustomerOrderQuery = {
        page,
        size: pageSize,
        status: mapFilterToBackendStatus(statusFilter),
        search: debouncedSearch.trim() || undefined,
      };

      const result = await getCustomerOrders(query);
      setPagedData(result);
    } catch (err: unknown) {
      const apiDetail = axios.isAxiosError(err)
        ? (err.response?.data as { detail?: string; message?: string } | undefined)?.detail ||
          (err.response?.data as { detail?: string; message?: string } | undefined)?.message
        : undefined;
      const errMsg =
        apiDetail ||
        (err instanceof Error
          ? err.message
          : 'Unable to retrieve shipment history. Please try again.');
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, debouncedSearch, toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOrders();
  }, [fetchOrders]);

  // Copy tracking number to clipboard with feedback toast
  const copyTrackingNumber = useCallback(
    async (trackingNumber: string) => {
      if (!trackingNumber) return;
      try {
        await navigator.clipboard.writeText(trackingNumber);
        toast.success(`Copied tracking number ${trackingNumber} to clipboard`);
      } catch {
        toast.error('Failed to copy tracking number');
      }
    },
    [toast]
  );

  // Download official PDF receipt
  const downloadReceipt = useCallback(
    async (order: OrderSummary) => {
      const parcelId = order.parcelId;
      if (!parcelId || receiptLoadingMap[parcelId]) return;

      setReceiptLoadingMap((prev) => ({ ...prev, [parcelId]: true }));
      try {
        const blob = await downloadReceiptPdf(parcelId);
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `SwiftDrop-Receipt-${order.trackingNumber || parcelId}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);

        toast.success(`Receipt for ${order.trackingNumber} downloaded successfully.`);
      } catch (err: unknown) {
        const apiDetail = axios.isAxiosError(err) && !(err.response?.data instanceof Blob)
          ? (err.response?.data as { detail?: string; message?: string } | undefined)?.detail ||
            (err.response?.data as { detail?: string; message?: string } | undefined)?.message
          : undefined;
        const msg =
          apiDetail ||
          (err instanceof Error ? err.message : 'Failed to download receipt PDF.');
        toast.error(msg);
      } finally {
        setReceiptLoadingMap((prev) => ({ ...prev, [parcelId]: false }));
      }
    },
    [receiptLoadingMap, toast]
  );

  // Cancel unassigned CREATED booking
  const cancelOrder = useCallback(
    async (order: OrderSummary): Promise<boolean> => {
      const parcelId = order.parcelId;
      if (!parcelId || cancellingOrderId) return false;

      setCancellingOrderId(parcelId);
      try {
        await cancelParcelBooking(parcelId);
        toast.success(`Booking ${order.trackingNumber} has been cancelled.`);
        setSelectedOrder((current) =>
          current?.parcelId === parcelId ? null : current
        );
        await fetchOrders();
        return true;
      } catch (err: unknown) {
        const apiDetail = axios.isAxiosError(err)
          ? (err.response?.data as { detail?: string; message?: string } | undefined)?.detail ||
            (err.response?.data as { detail?: string; message?: string } | undefined)?.message
          : undefined;
        const msg =
          apiDetail ||
          (err instanceof Error ? err.message : 'Unable to cancel booking.');
        toast.error(msg);
        return false;
      } finally {
        setCancellingOrderId(null);
      }
    },
    [cancellingOrderId, fetchOrders, toast]
  );

  const handlePageChange = useCallback(
    (newPage: number) => {
      const minClamped = Math.max(0, newPage);
      const maxClamped =
        pagedData.totalPages > 0
          ? Math.min(minClamped, pagedData.totalPages - 1)
          : 0;
      setPage(maxClamped);
    },
    [pagedData.totalPages]
  );

  return {
    orders: pagedData.content,
    rawOrders: pagedData.content,
    page,
    pageSize,
    totalElements: pagedData.totalElements,
    totalPages: pagedData.totalPages,
    isFirst: pagedData.isFirst,
    isLast: pagedData.isLast,
    statusFilter,
    searchQuery,
    debouncedSearch,
    loading,
    error,
    receiptLoadingMap,
    cancellingOrderId,
    selectedOrder,
    setPage: handlePageChange,
    setPageSize: handlePageSizeChange,
    setStatusFilter: handleStatusFilterChange,
    setSearchQuery: handleSearchChange,
    clearSearch,
    refetchOrders: fetchOrders,
    copyTrackingNumber,
    downloadReceipt,
    cancelOrder,
    openOrderDetail: setSelectedOrder,
    closeOrderDetail: () => setSelectedOrder(null),
  };
}
