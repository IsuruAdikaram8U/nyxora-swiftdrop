'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Clock,
  FileText,
  MapPin,
  Search,
  Truck,
} from 'lucide-react';
import { useUserSession } from '@/lib/auth';
import { useToast } from '@/components/layout/ToastContext';
import { getTrackingNumberError } from '@/constants/booking';
import AiDeliveryAssistantWidget from '@/components/AiDeliveryAssistantWidget';

export default function HomePage() {
  const user = useUserSession();
  const router = useRouter();
  const toast = useToast();
  const [trackingNumber, setTrackingNumber] = React.useState('');
  const [trackingError, setTrackingError] = React.useState<string | null>(null);

  const getPortalLink = () => {
    if (!user) return '/login';
    switch (user.role) {
      case 'ROLE_ADMIN':
        return '/admin/pricing';
      case 'ROLE_MERCHANT':
        return '/merchant/dashboard';
      case 'ROLE_COURIER':
        return '/courier/runsheet';
      default:
        return '/customer/book';
    }
  };

  const handleTrackingSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedTrackingNumber = trackingNumber.trim().toUpperCase();
    const validationError = getTrackingNumberError(normalizedTrackingNumber);

    if (validationError) {
      setTrackingError(validationError);
      toast.error(validationError);
      return;
    }

    setTrackingError(null);
    router.push(`/track/${encodeURIComponent(normalizedTrackingNumber)}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-6 sm:px-12">
        <div className="max-w-6xl h-full mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/images/swiftdrop-logo.png"
              alt="SwiftDrop logo"
              width={36}
              height={36}
              unoptimized
              className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-sm ring-1 ring-slate-900/10"
            />
            <span className="font-extrabold text-slate-900 tracking-tight text-lg">
              SwiftDrop
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#track" className="hover:text-blue-600 transition-colors">
              Track Parcel
            </a>
            <a href="#services" className="hover:text-blue-600 transition-colors">
              Services
            </a>
            <a href="#how-it-works" className="hover:text-blue-600 transition-colors">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                href={getPortalLink()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-sm shadow-blue-600/20 transition-all"
              >
                <span>Open Portal</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-sm shadow-blue-600/20 transition-all"
              >
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section with Brand Dark Navy Theme & Live Tracking */}
        <section
          id="track"
          className="relative overflow-hidden bg-slate-950 text-white px-6 py-16 sm:py-24"
        >
          {/* Subtle Brand Glow Accents matching Logo Blue & Orange */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[46rem] h-[22rem] rounded-full bg-blue-600/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-1/4 w-[24rem] h-[16rem] rounded-full bg-orange-500/10 blur-3xl"
          />

          <div className="relative max-w-4xl mx-auto text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1] text-white">
              Fast, Reliable Delivery{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-blue-400">
                Across Sri Lanka
              </span>
            </h1>

            <p className="mt-5 text-slate-300 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
              Send parcels across all 25 districts with upfront pricing, doorstep pickup,
              and live tracking from dispatch to delivery.
            </p>

            {/* Primary Tracking Search Bar */}
            <div className="mt-9 max-w-2xl mx-auto">
              <form
                onSubmit={handleTrackingSubmit}
                className="bg-white p-2 rounded-2xl shadow-2xl shadow-slate-950/60 flex flex-col sm:flex-row gap-2"
                noValidate
              >
                <label htmlFor="tracking-number" className="sr-only">
                  Tracking number
                </label>
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="tracking-number"
                    name="trackingNumber"
                    value={trackingNumber}
                    onChange={(event) => {
                      setTrackingNumber(event.target.value);
                      if (trackingError) {
                        setTrackingError(null);
                      }
                    }}
                    placeholder="Enter tracking number (e.g. SD-20261205-7K9P2X)"
                    autoComplete="off"
                    className="w-full rounded-xl bg-transparent py-3 pl-10 pr-3.5 text-sm font-mono uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
                    aria-invalid={Boolean(trackingError)}
                    aria-describedby={trackingError ? 'tracking-number-error' : undefined}
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-sm shadow-blue-600/30 transition-all hover:bg-blue-700 cursor-pointer shrink-0"
                >
                  <span>Track Parcel</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {trackingError && (
                <p
                  id="tracking-number-error"
                  className="mt-2.5 text-left pl-2 text-xs font-medium text-rose-400"
                >
                  {trackingError}
                </p>
              )}
            </div>

            {/* Secondary Action & Quick Highlights */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href={user ? getPortalLink() : '/login'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-white/10 text-white border border-white/15 hover:bg-white/15 transition-all"
              >
                <span>{user ? 'Go to Your Portal' : 'Book a Delivery'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

              <div className="mt-10 pt-8 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm font-medium text-slate-400 max-w-2xl mx-auto">
                <span>25 District Hubs Island-Wide</span>
                <span>Standard &amp; Express Delivery</span>
                <span>Instant Digital Waybills</span>
              </div>
            </div>
        </section>

        {/* Customer-Focused Services Grid */}
        <section id="services" className="max-w-6xl mx-auto px-6 py-16">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Built for Everyday Senders &amp; Growing Businesses
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-500">
              Everything you need to ship across Sri Lanka with speed, clarity, and peace of mind.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-base text-slate-900 mb-2">
                    Island-Wide Coverage
                  </h3>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    Seamless pickup and delivery across all 25 Sri Lankan districts with clear,
                    distance-based pricing and zero hidden charges.
                  </p>
                </div>

                    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                        <Clock className="w-5 h-5" />
                      </div>
                      <h3 className="font-bold text-base text-slate-900 mb-2">
                        Real-Time Tracking
                      </h3>
                      <p className="text-sm text-slate-500 leading-relaxed">
                        Follow every shipment from collection through transit to doorstep delivery
                        using your unique SwiftDrop tracking code.
                      </p>
                    </div>

                        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all">
                          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                            <Truck className="w-5 h-5" />
                          </div>
                          <h3 className="font-bold text-base text-slate-900 mb-2">
                            Flexible Delivery Speeds
                          </h3>
                          <p className="text-sm text-slate-500 leading-relaxed">
                            Choose economical Standard shipping or priority Express delivery for
                            urgent personal parcels and business orders.
                          </p>
                        </div>
                      </div>
                    </section>

                    {/* How It Works */}
                    <section id="how-it-works" className="max-w-6xl mx-auto px-6 pb-16">
                      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 sm:p-10 shadow-2xs">
                        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                          <div>
                            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                              Send a Parcel in 3 Simple Steps
                            </h2>
                            <p className="text-sm text-slate-500 mt-1">
                              Book online in under a minute with instant receipts.
                            </p>
                          </div>
                          <Link
                            href={user ? getPortalLink() : '/login'}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700"
                          >
                            <span>Start Booking</span>
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-5">
                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 text-white text-xs font-bold mb-3">
                              1
                            </span>
                            <h3 className="font-bold text-sm text-slate-900 mb-1">
                              Enter Route &amp; Parcel Details
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Choose pickup and delivery zones, enter parcel weight, and review your
                              exact LKR rate before confirming.
                            </p>
                          </div>

                          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-5">
                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 text-white text-xs font-bold mb-3">
                              2
                            </span>
                            <h3 className="font-bold text-sm text-slate-900 mb-1">
                              Download Barcode Receipt
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Receive an instant tracking number and downloadable PDF receipt with a
                              scannable barcode and QR code.
                            </p>
                          </div>

                          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-5">
                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 text-white text-xs font-bold mb-3">
                              3
                            </span>
                            <h3 className="font-bold text-sm text-slate-900 mb-1">
                              Track Until Delivered
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Our courier picks up at your doorstep and updates every milestone live
                              until safe delivery.
                            </p>
                          </div>
                        </div>
                      </div>
                    </section>
                  </main>

                  {/* Clean Brand Footer */}
                  <footer className="border-t border-slate-200 bg-white px-6 sm:px-12 py-6">
                    <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
                      <div className="flex items-center gap-2.5">
                        <Image
                          src="/images/swiftdrop-logo.png"
                          alt="SwiftDrop logo"
                          width={24}
                          height={24}
                          unoptimized
                          className="w-6 h-6 rounded-md object-cover"
                        />
                        <span className="font-semibold text-slate-700">SwiftDrop Logistics</span>
                        <span>&bull;</span>
                        <span>&copy; 2026 All rights reserved.</span>
                      </div>

                      <div className="flex items-center gap-5">
                        <Link href="/track" className="hover:text-blue-600 transition-colors inline-flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" />
                          <span>Track Parcel</span>
                        </Link>
                        <Link href="/login" className="hover:text-blue-600 transition-colors">
                          Sign In
                        </Link>
                        <span>support@swiftdrop.lk</span>
                      </div>
                    </div>
                  </footer>

                  <AiDeliveryAssistantWidget />
                </div>
                );
}
