'use client';

import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { BookingFormData, RateQuoteResponse } from '@/types/booking';
import { getRateQuote } from '@/services/parcelService';
import { useToast } from '@/components/layout/ToastContext';

export function useRateQuote(formData: BookingFormData, currentStep: number) {
  const toast = useToast();
  const [quoteResult, setQuoteResult] = useState<RateQuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState<boolean>(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const fetchQuote = useCallback(async () => {
    // Only fetch if origin and destination are selected
    if (!formData.originZoneId || !formData.destinationZoneId) {
      const missingZoneMsg =
        'Origin and destination delivery zones must be selected to calculate a rate quote.';
      setQuoteResult(null);
      setQuoteError(missingZoneMsg);
      toast.error(missingZoneMsg);
      return;
    }

    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const quote = await getRateQuote(formData);
      setQuoteResult(quote);
    } catch (error: unknown) {
      console.error('API quote request error:', error);
      const errorData = axios.isAxiosError(error)
        ? (error.response?.data as
            | {
                fieldErrors?: Record<string, unknown>;
                detail?: string;
                message?: string;
              }
            | undefined)
        : undefined;
      const fieldErrorText = errorData?.fieldErrors
        ? Object.entries(errorData.fieldErrors)
            .map(([field, msg]) => `${field}: ${String(msg)}`)
            .join(', ')
        : undefined;
      const errorMsg =
        fieldErrorText ||
        errorData?.detail ||
        errorData?.message ||
        (axios.isAxiosError(error)
          ? 'Unable to calculate real-time delivery quote from dispatch engine.'
          : 'Unable to calculate real-time delivery quote. Please check your network and try again.');
      setQuoteResult(null);
      setQuoteError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setQuoteLoading(false);
    }
  }, [formData, toast]);

  // Trigger quote calculation whenever entering Step 3 or when quote parameters update
  useEffect(() => {
    if (currentStep !== 3) return;

    const timeoutId = window.setTimeout(() => {
      void fetchQuote();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [currentStep, fetchQuote]);

  const clearQuote = useCallback(() => {
    setQuoteResult(null);
    setQuoteError(null);
  }, []);

  return {
    quoteResult,
    quoteLoading,
    quoteError,
    fetchQuote,
    clearQuote,
  };
}
