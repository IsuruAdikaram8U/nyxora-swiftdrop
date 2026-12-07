package com.nyxora.swiftdrop.parcel.websocket.listener;

import com.nyxora.swiftdrop.common.security.util.PiiMaskingUtil;
import com.nyxora.swiftdrop.parcel.websocket.broadcaster.ParcelWebSocketBroadcaster;
import com.nyxora.swiftdrop.parcel.websocket.dto.ParcelTrackingUpdateDTO;
import com.nyxora.swiftdrop.parcel.websocket.dto.PortalParcelUpdateDTO;
import com.nyxora.swiftdrop.parcel.websocket.event.ParcelStatusChangedLocalEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Instant;

/**
 * Transactional Event Listener for Parcel Lifecycle Transitions.
 *
 * Enforces transactional consistency:
 * Listens for {@link ParcelStatusChangedLocalEvent} strictly during
 * {@link TransactionPhase#AFTER_COMMIT}. If the database transaction
 * encounters an error or rolls back, this listener is never executed,
 * guaranteeing zero phantom WebSocket broadcasts.
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class ParcelStatusEventListener {

    private static final String DEFAULT_EVENT_TYPE = "PARCEL_STATUS_UPDATED";

    private final ParcelWebSocketBroadcaster broadcaster;

    /**
     * Handles post-commit status changes by transforming internal events into:
     * 1. A privacy-safe {@link ParcelTrackingUpdateDTO} for public/customer tracking topics.
     * 2. A PII-free {@link PortalParcelUpdateDTO} for Admin, Courier, and Merchant live dashboards.
     *
     * @param event The parcel status changed local domain event
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onParcelStatusChanged(ParcelStatusChangedLocalEvent event) {
        if (event == null) {
            log.warn("Discarding null ParcelStatusChangedLocalEvent in post-commit listener.");
            return;
        }

        if (event.trackingNumber() == null || event.trackingNumber().isBlank()) {
            log.warn("Discarding ParcelStatusChangedLocalEvent: missing trackingNumber.");
            return;
        }

        Instant resolvedTimestamp = event.timestamp() != null ? event.timestamp() : Instant.now();
        String currentStatus = event.newStatus() != null ? event.newStatus().name() : null;
        String previousStatus = event.previousStatus() != null ? event.previousStatus().name() : null;
        String eventType = (event.eventType() != null && !event.eventType().isBlank())
                ? event.eventType()
                : DEFAULT_EVENT_TYPE;

        String maskedRecipient = maskRecipientName(event.recipientName());

        ParcelTrackingUpdateDTO updateDTO = ParcelTrackingUpdateDTO.builder()
                .trackingNumber(event.trackingNumber())
                .currentStatus(currentStatus)
                .statusDescription(event.statusDescription())
                .currentZone(event.currentZone())
                .recipientNameMasked(maskedRecipient)
                .deliveryNote(event.deliveryNote())
                .proofPhotoUrl(event.proofPhotoUrl())
                .timestamp(resolvedTimestamp)
                .build();

        PortalParcelUpdateDTO portalUpdateDTO = PortalParcelUpdateDTO.builder()
                .eventType(eventType)
                .parcelId(event.parcelId())
                .trackingNumber(event.trackingNumber())
                .previousStatus(previousStatus)
                .currentStatus(currentStatus)
                .currentZone(event.currentZone())
                .timestamp(resolvedTimestamp)
                .build();

        log.info("Database transaction committed. Broadcasting live tracking update: trackingNumber='{}', status='{}'",
                event.trackingNumber(),
                event.newStatus());

        broadcaster.broadcastStatusUpdate(updateDTO);
        broadcaster.broadcastPortalUpdate(portalUpdateDTO, event.assignedCourierId(), event.merchantId());
    }

    /**
     * Masks recipient full name into privacy-preserving format (e.g. "Kamal Perera" -> "K***l P***a")
     * using centralized {@link PiiMaskingUtil#maskName(String)}.
     *
     * @param fullName Raw recipient full name
     * @return Masked name, or "Customer" if input is null or blank
     */
    public String maskRecipientName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return "Customer";
        }
        return PiiMaskingUtil.maskName(fullName);
    }
}
