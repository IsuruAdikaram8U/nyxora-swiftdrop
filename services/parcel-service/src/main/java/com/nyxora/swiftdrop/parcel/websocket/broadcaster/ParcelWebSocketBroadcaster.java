package com.nyxora.swiftdrop.parcel.websocket.broadcaster;

import com.nyxora.swiftdrop.common.security.util.PiiMaskingUtil;
import com.nyxora.swiftdrop.parcel.websocket.dto.ParcelTrackingUpdateDTO;
import com.nyxora.swiftdrop.parcel.websocket.dto.PortalParcelUpdateDTO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Real-Time WebSocket Broadcaster.
 *
 * Utilizes {@link SimpMessagingTemplate} to publish live tracking updates to:
 * - Public & Customer tracker: {@code /topic/parcels/{trackingNumber}}
 * - Admin live operations feed: {@code /topic/admin/parcels}
 * - Courier-specific runsheet feed: {@code /topic/couriers/{courierId}}
 * - Merchant-specific orders feed: {@code /topic/merchants/{merchantId}}
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class ParcelWebSocketBroadcaster {

    public static final String TOPIC_PARCEL_PREFIX = "/topic/parcels/";
    public static final String TOPIC_ADMIN_PARCELS = "/topic/admin/parcels";
    public static final String TOPIC_COURIER_PREFIX = "/topic/couriers/";
    public static final String TOPIC_MERCHANT_PREFIX = "/topic/merchants/";

    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Broadcasts a parcel tracking update DTO to the parcel-specific STOMP topic.
     *
     * @param update The parcel tracking update DTO
     * @return true if successfully converted and dispatched to the broker; false if discarded due to invalid inputs or errors
     */
    public boolean broadcastStatusUpdate(ParcelTrackingUpdateDTO update) {
        if (update == null) {
            log.warn("Cannot broadcast real-time update: payload is null.");
            return false;
        }

        if (update.getTrackingNumber() == null || update.getTrackingNumber().isBlank()) {
            log.warn("Cannot broadcast real-time update: trackingNumber is missing.");
            return false;
        }

        String destination = TOPIC_PARCEL_PREFIX + update.getTrackingNumber().trim();

        try {
            messagingTemplate.convertAndSend(destination, update);
            log.info("Broadcast STOMP tracking update to destination='{}': status='{}', zone='{}'",
                    destination,
                    update.getCurrentStatus(),
                    update.getCurrentZone());
            return true;
        } catch (Exception ex) {
            log.error("Failed to broadcast STOMP update to destination='{}': {}",
                    destination,
                    PiiMaskingUtil.maskText(ex.getMessage()));
            return false;
        }
    }

    /**
     * Broadcasts a privacy-safe portal lifecycle signal to Admin, and when applicable,
     * the assigned Courier and owning Merchant STOMP topics.
     *
     * @param update            The lightweight portal update signal (no customer PII)
     * @param assignedCourierId Optional assigned courier UUID
     * @param merchantId        Optional owning merchant UUID
     * @return true if at least one destination broadcast succeeded; false otherwise
     */
    public boolean broadcastPortalUpdate(PortalParcelUpdateDTO update, UUID assignedCourierId, UUID merchantId) {
        if (update == null) {
            log.warn("Cannot broadcast portal update: payload is null.");
            return false;
        }

        if (update.getTrackingNumber() == null || update.getTrackingNumber().isBlank()) {
            log.warn("Cannot broadcast portal update: trackingNumber is missing.");
            return false;
        }

        boolean dispatched = sendPortalMessage(TOPIC_ADMIN_PARCELS, update);

        if (assignedCourierId != null) {
            dispatched = sendPortalMessage(TOPIC_COURIER_PREFIX + assignedCourierId, update) || dispatched;
        }

        if (merchantId != null) {
            dispatched = sendPortalMessage(TOPIC_MERCHANT_PREFIX + merchantId, update) || dispatched;
        }

        return dispatched;
    }

    private boolean sendPortalMessage(String destination, PortalParcelUpdateDTO update) {
        try {
            messagingTemplate.convertAndSend(destination, update);
            log.info("Broadcast STOMP portal signal to destination='{}': eventType='{}', trackingNumber='{}', status='{}'",
                    destination,
                    update.getEventType(),
                    update.getTrackingNumber(),
                    update.getCurrentStatus());
            return true;
        } catch (Exception ex) {
            log.error("Failed to broadcast STOMP portal signal to destination='{}': {}",
                    destination,
                    PiiMaskingUtil.maskText(ex.getMessage()));
            return false;
        }
    }
}
