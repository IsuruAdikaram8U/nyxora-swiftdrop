'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Camera, Clock, ImageOff, Maximize2, PenLine, UserCheck, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import { getDeliveryProof, loadProofImageSource } from '@/services/parcelService';
import type { DeliveryProof } from '@/types/order';

interface DeliveryProofPanelProps {
  parcelId: string;
}

type PanelState = 'idle' | 'loading' | 'ready' | 'error';

interface LightboxImage {
  src: string;
  alt: string;
  caption: string;
}

function revokeIfBlob(url: string | null) {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

/**
 * On-demand viewer of the courier's proof of delivery (photo, signature, receiver, time).
 * Nothing is requested until the customer asks to view it.
 */
export default function DeliveryProofPanel({ parcelId }: DeliveryProofPanelProps) {
  const [state, setState] = useState<PanelState>('idle');
  const [proof, setProof] = useState<DeliveryProof | null>(null);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [signatureSrc, setSignatureSrc] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState<boolean>(false);
  const [signatureFailed, setSignatureFailed] = useState<boolean>(false);
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => () => revokeIfBlob(photoSrc), [photoSrc]);
  useEffect(() => () => revokeIfBlob(signatureSrc), [signatureSrc]);

  useEffect(() => {
    if (!lightbox) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setLightbox(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [lightbox]);

  const handleLoad = async () => {
    setState('loading');
    setErrorMessage('');
    setPhotoFailed(false);
    setSignatureFailed(false);

    try {
      const data = await getDeliveryProof(parcelId);
      let nextPhotoFailed = false;
      let nextSignatureFailed = false;

      const [photo, signature] = await Promise.all([
        data.proofPhotoUrl
          ? loadProofImageSource(data.proofPhotoUrl).catch(() => {
              nextPhotoFailed = true;
              return null;
            })
          : Promise.resolve(null),
        data.signatureImageUrl
          ? loadProofImageSource(data.signatureImageUrl).catch(() => {
              nextSignatureFailed = true;
              return null;
            })
          : Promise.resolve(null),
      ]);

      if (!mountedRef.current) {
        revokeIfBlob(photo);
        revokeIfBlob(signature);
        return;
      }

      setProof(data);
      setPhotoSrc(photo);
      setSignatureSrc(signature);
      setPhotoFailed(nextPhotoFailed);
      setSignatureFailed(nextSignatureFailed);
      setState('ready');
    } catch {
      if (!mountedRef.current) return;
      setErrorMessage('Delivery proof could not be loaded right now. Please try again.');
      setState('error');
    }
  };

  if (state === 'idle' || state === 'error') {
    return (
      <div className="space-y-2.5">
        <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase block">
          Proof of Delivery
        </span>
        <div className="flex items-center justify-between gap-3 bg-slate-50/80 rounded-xl p-3.5 border border-slate-100">
          <p className="text-xs text-slate-600">
            {state === 'error'
              ? errorMessage
              : 'See who received your parcel, with the photo and signature captured at the door.'}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleLoad}
            leftIcon={<Camera className="w-4 h-4" />}
          >
            {state === 'error' ? 'Retry' : 'View Proof'}
          </Button>
        </div>
      </div>
    );
  }

  if (state === 'loading' || !proof) {
    return (
      <div className="space-y-2.5">
        <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase block">
          Proof of Delivery
        </span>
        <div className="bg-slate-50/80 rounded-xl p-6 border border-slate-100 text-center text-xs font-semibold text-slate-500">
          Loading delivery proof...
        </div>
      </div>
    );
  }

  const deliveredAt = proof.deliveredAt
    ? new Date(proof.deliveredAt).toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'N/A';

  const hasAnyAttachment = Boolean(proof.proofPhotoUrl || proof.signatureImageUrl);

  return (
    <div className="space-y-2.5">
      <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase block">
        Proof of Delivery
      </span>

      <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-100 space-y-3.5">
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="flex items-start gap-2">
            <UserCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <span className="text-[10px] text-slate-400 block">Received by</span>
              <span className="font-bold text-slate-800 block truncate">
                {proof.recipientSignatureName || 'Not recorded'}
              </span>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <span className="text-[10px] text-slate-400 block">Delivered on</span>
              <span className="font-bold text-slate-800 block">{deliveredAt}</span>
            </div>
          </div>
        </div>

        {proof.deliveryNote && (
          <p className="text-xs text-slate-600 border-t border-slate-200/60 pt-3">
            <span className="font-semibold text-slate-700">Courier note: </span>
            {proof.deliveryNote}
          </p>
        )}

        {photoSrc || signatureSrc ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {photoSrc && (
              <figure className="space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      src: photoSrc,
                      alt: 'Photo of the delivered parcel',
                      caption: 'Delivery photo',
                    })
                  }
                  className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 bg-white cursor-zoom-in"
                >
                  <Image
                    src={photoSrc}
                    alt="Photo of the delivered parcel"
                    width={600}
                    height={400}
                    unoptimized
                    className="w-full max-h-48 object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <span className="absolute right-2 top-2 rounded-md bg-slate-900/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
                <figcaption className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Camera className="w-3 h-3" aria-hidden="true" /> Delivery photo (click to enlarge)
                </figcaption>
              </figure>
            )}
            {signatureSrc && (
              <figure className="space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      src: signatureSrc,
                      alt: 'Recipient signature',
                      caption: 'Recipient signature',
                    })
                  }
                  className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 bg-white cursor-zoom-in"
                >
                  <Image
                    src={signatureSrc}
                    alt="Recipient signature"
                    width={600}
                    height={400}
                    unoptimized
                    className="w-full max-h-48 object-contain"
                  />
                  <span className="absolute right-2 top-2 rounded-md bg-slate-900/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
                <figcaption className="flex items-center gap-1 text-[10px] text-slate-400">
                  <PenLine className="w-3 h-3" aria-hidden="true" /> Recipient signature (click to enlarge)
                </figcaption>
              </figure>
            )}
          </div>
        ) : hasAnyAttachment && (photoFailed || signatureFailed) ? (
          <div className="flex items-center justify-between gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-2">
            <span className="flex items-center gap-1.5">
              <ImageOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Proof image is unavailable right now.</span>
            </span>
            <button
              type="button"
              onClick={handleLoad}
              className="font-semibold underline hover:text-amber-900 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-500 border-t border-slate-200/60 pt-3">
            <ImageOff className="w-4 h-4 text-slate-400" aria-hidden="true" />
            <span>The courier did not attach a photo or signature for this delivery.</span>
          </div>
        )}
      </div>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.caption}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 px-1">
              <span className="text-xs font-bold text-slate-700">{lightbox.caption}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                title="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <Image
              src={lightbox.src}
              alt={lightbox.alt}
              width={1200}
              height={900}
              unoptimized
              className="max-h-[75vh] w-full rounded-xl object-contain bg-slate-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}
