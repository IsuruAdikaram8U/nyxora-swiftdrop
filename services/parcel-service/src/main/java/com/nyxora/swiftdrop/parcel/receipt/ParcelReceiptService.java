package com.nyxora.swiftdrop.parcel.receipt;

import org.springframework.security.core.GrantedAuthority;

import java.util.Collection;
import java.util.UUID;

/**
 * Service contract for generating digital PDF delivery receipts.
 */
public interface ParcelReceiptService {

    /**
     * Verifies user authorization and renders an official digital PDF receipt
     * with embedded Code-128 linear barcode.
     *
     * @param parcelId        target parcel UUID
     * @param requesterUserId authenticated user UUID requesting the download
     * @param authorities     granted Spring Security authorities (roles)
     * @return raw PDF document byte array
     * @throws IllegalArgumentException if the parcel does not exist
     * @throws org.springframework.security.access.AccessDeniedException if the requester is not authorized
     */
    default byte[] generateReceiptPdf(UUID parcelId, UUID requesterUserId, Collection<? extends GrantedAuthority> authorities) {
        return generateReceiptPdf(parcelId, requesterUserId, null, authorities);
    }

    /**
     * Verifies user or merchant ownership and renders an official digital PDF receipt
     * with embedded Code-128 linear barcode.
     *
     * @param parcelId            target parcel UUID
     * @param requesterUserId     authenticated user UUID requesting the download
     * @param requesterMerchantId optional merchant entity UUID from verified JWT header
     * @param authorities         granted Spring Security authorities (roles)
     * @return raw PDF document byte array
     */
    byte[] generateReceiptPdf(UUID parcelId, UUID requesterUserId, UUID requesterMerchantId,
                              Collection<? extends GrantedAuthority> authorities);
}

