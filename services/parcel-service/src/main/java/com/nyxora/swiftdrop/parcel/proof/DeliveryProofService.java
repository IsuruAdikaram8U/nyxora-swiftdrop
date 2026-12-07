package com.nyxora.swiftdrop.parcel.proof;

import com.nyxora.swiftdrop.parcel.proof.dto.DeliveryProofResponse;
import org.springframework.security.core.GrantedAuthority;

import java.util.Collection;
import java.util.UUID;

/**
 * Service contract for letting a parcel's owner view the courier's delivery proof.
 */
public interface DeliveryProofService {

    /**
     * Returns the delivery proof of a delivered parcel after verifying that the requester
     * is the sender, the owning merchant, or an administrator.
     *
     * @throws org.springframework.security.access.AccessDeniedException when the requester does not own the parcel
     * @throws com.nyxora.swiftdrop.parcel.exception.ResourceNotFoundException when the parcel does not exist
     *         or has not been delivered yet
     */
    DeliveryProofResponse getDeliveryProof(UUID parcelId, UUID requesterUserId, UUID requesterMerchantId,
                                           Collection<? extends GrantedAuthority> authorities);
}
