package com.nyxora.swiftdrop.parcel.proof;

import com.nyxora.swiftdrop.parcel.domain.entity.Parcel;
import com.nyxora.swiftdrop.parcel.domain.entity.ParcelStatusHistory;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import com.nyxora.swiftdrop.parcel.domain.repository.ParcelRepository;
import com.nyxora.swiftdrop.parcel.domain.repository.ParcelStatusHistoryRepository;
import com.nyxora.swiftdrop.parcel.exception.ResourceNotFoundException;
import com.nyxora.swiftdrop.parcel.proof.dto.DeliveryProofResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.UUID;

/**
 * Implementation of {@link DeliveryProofService}.
 * Applies the same ownership rules as PDF receipts so proof is never exposed to other customers.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DeliveryProofServiceImpl implements DeliveryProofService {

    private final ParcelRepository parcelRepository;
    private final ParcelStatusHistoryRepository parcelStatusHistoryRepository;

    @Override
    @Transactional(readOnly = true)
    public DeliveryProofResponse getDeliveryProof(UUID parcelId, UUID requesterUserId, UUID requesterMerchantId,
                                                  Collection<? extends GrantedAuthority> authorities) {
        if (parcelId == null) {
            throw new IllegalArgumentException("Parcel ID cannot be null.");
        }
        if (requesterUserId == null) {
            throw new IllegalArgumentException("Requester user ID cannot be null.");
        }

        Parcel parcel = parcelRepository.findById(parcelId)
                .orElseThrow(() -> new ResourceNotFoundException("Parcel with ID " + parcelId + " was not found."));

        boolean isAdmin = authorities != null && authorities.stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));

        if (!isAdmin) {
            boolean isSender = requesterUserId.equals(parcel.getSenderUserId());
            boolean isMerchant = parcel.getMerchantId() != null
                    && ((requesterMerchantId != null && requesterMerchantId.equals(parcel.getMerchantId()))
                        || requesterUserId.equals(parcel.getMerchantId()));

            if (!isSender && !isMerchant) {
                log.warn("Unauthorized delivery proof request: user {} does not own parcel {}", requesterUserId, parcelId);
                throw new AccessDeniedException("You do not have permission to view the delivery proof for this parcel.");
            }
        }

        ParcelStatusHistory delivered = parcelStatusHistoryRepository
                .findFirstByParcel_IdAndStatusOrderByCreatedAtDesc(parcelId, ParcelStatus.DELIVERED)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Delivery proof is not available until the parcel has been delivered."));

        return DeliveryProofResponse.builder()
                .parcelId(parcel.getId())
                .trackingNumber(parcel.getTrackingNumber())
                .currentStatus(parcel.getCurrentStatus())
                .deliveredAt(delivered.getCreatedAt())
                .recipientSignatureName(delivered.getRecipientSignatureName())
                .proofPhotoUrl(delivered.getProofPhotoUrl())
                .signatureImageUrl(delivered.getSignatureImageUrl())
                .deliveryNote(delivered.getDeliveryNote())
                .build();
    }
}
