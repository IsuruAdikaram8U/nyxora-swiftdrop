'use client';

import React, { useState } from 'react';
import { MapPin } from 'lucide-react';

interface HubAddressToggleProps {
  address?: string | null;
}

/**
 * Compact on-demand reveal of a hub's street address, so forms stay uncluttered
 * until the customer actually asks where a hub is.
 */
export default function HubAddressToggle({ address }: HubAddressToggleProps) {
  const [open, setOpen] = useState(false);

  if (!address || !address.trim()) {
    return null;
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
      >
        <MapPin className="w-3 h-3" aria-hidden="true" />
        <span>{open ? 'Hide hub address' : 'View hub address'}</span>
      </button>

      {open && (
        <p className="mt-1.5 rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-2 text-xs text-slate-600 leading-relaxed">
          {address}
        </p>
      )}
    </div>
  );
}
