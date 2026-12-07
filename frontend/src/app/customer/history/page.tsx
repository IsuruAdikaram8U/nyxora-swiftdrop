'use client';

import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import AppShell from '@/components/layout/AppShell';
import { useCustomerOrders } from '@/hooks/useCustomerOrders';
import {
  OrderHistoryHeader,
  OrderHistoryFilters,
  OrderHistoryTable,
  OrderDetailModal,
  OrderHistoryPagination,
  OrderHistorySkeleton,
  OrderHistoryEmptyState,
} from '@/components/customer/history';

export default function CustomerHistoryPage() {
  const {
    orders,
    page,
    pageSize,
    totalElements,
    totalPages,
    isFirst,
    isLast,
    statusFilter,
    searchQuery,
    debouncedSearch,
    loading,
    error,
    receiptLoadingMap,
    cancellingOrderId,
    selectedOrder,
    setPage,
    setPageSize,
    setStatusFilter,
    setSearchQuery,
    clearSearch,
    refetchOrders,
    copyTrackingNumber,
    downloadReceipt,
    cancelOrder,
    openOrderDetail,
    closeOrderDetail,
  } = useCustomerOrders();

  const isFiltered = statusFilter !== 'ALL' || !!debouncedSearch.trim();

  const handleClearFilters = () => {
    setStatusFilter('ALL');
    clearSearch();
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Page Title & Quick Actions */}
        <OrderHistoryHeader
          totalElements={totalElements}
          loading={loading}
          onRefresh={refetchOrders}
        />

        {/* Tab & Search Controls */}
        <OrderHistoryFilters
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onClearSearch={clearSearch}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          totalFiltered={orders.length}
        />

        {/* Main Content Area */}
        {loading ? (
          <OrderHistorySkeleton />
        ) : error && orders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center shadow-2xs space-y-4">
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Unable to load shipment history
              </h2>
              <p className="text-xs text-slate-500 mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={refetchOrders}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : orders.length === 0 ? (
          <OrderHistoryEmptyState
            isFiltered={isFiltered}
            onClearFilters={handleClearFilters}
          />
        ) : (
          <div className="space-y-4">
            <OrderHistoryTable
              orders={orders}
              onCopyTracking={copyTrackingNumber}
              onOpenDetail={openOrderDetail}
              onDownloadReceipt={downloadReceipt}
              receiptLoadingMap={receiptLoadingMap}
            />

            <OrderHistoryPagination
              page={page}
              pageSize={pageSize}
              totalElements={totalElements}
              totalPages={totalPages}
              isFirst={isFirst}
              isLast={isLast}
              onPageChange={setPage}
            />
          </div>
        )}

        {/* Order Detail Slide-Over Modal */}
        <OrderDetailModal
          order={selectedOrder}
          onClose={closeOrderDetail}
          onCopyTracking={copyTrackingNumber}
          onDownloadReceipt={downloadReceipt}
          isDownloadingReceipt={
            !!selectedOrder && !!receiptLoadingMap[selectedOrder.parcelId]
          }
          onCancelOrder={cancelOrder}
          isCancellingOrder={
            !!selectedOrder && cancellingOrderId === selectedOrder.parcelId
          }
        />
      </div>
    </AppShell>
  );
}

