package com.nyxora.swiftdrop.parcel.websocket.broadcaster;

import com.nyxora.swiftdrop.parcel.websocket.dto.ParcelTrackingUpdateDTO;
import com.nyxora.swiftdrop.parcel.websocket.dto.PortalParcelUpdateDTO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ParcelWebSocketBroadcasterTest {

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private ParcelWebSocketBroadcaster broadcaster;

    @BeforeEach
    void setUp() {
        broadcaster = new ParcelWebSocketBroadcaster(messagingTemplate);
    }

    private ParcelTrackingUpdateDTO createSampleUpdate(String trackingNumber) {
        return ParcelTrackingUpdateDTO.builder()
                .trackingNumber(trackingNumber)
                .currentStatus("OUT_FOR_DELIVERY")
                .statusDescription("Courier is heading to delivery address")
                .currentZone("Colombo Zone 03")
                .recipientNameMasked("A***e P***a")
                .deliveryNote("Leave at the security post")
                .proofPhotoUrl(null)
                .timestamp(Instant.now())
                .build();
    }

    @Test
    @DisplayName("Should broadcast status update to /topic/parcels/{trackingNumber} successfully")
    void shouldBroadcastStatusUpdateSuccessfully() {
        ParcelTrackingUpdateDTO update = createSampleUpdate("SWIFT-WS-100-LK");

        boolean result = broadcaster.broadcastStatusUpdate(update);

        assertTrue(result);
        verify(messagingTemplate).convertAndSend(eq("/topic/parcels/SWIFT-WS-100-LK"), eq(update));
    }

    @Test
    @DisplayName("Should return false when update payload is null")
    void shouldReturnFalseWhenUpdateIsNull() {
        boolean result = broadcaster.broadcastStatusUpdate(null);

        assertFalse(result);
        verify(messagingTemplate, never()).convertAndSend(anyString(), any(Object.class));
    }

    @Test
    @DisplayName("Should return false when trackingNumber is null")
    void shouldReturnFalseWhenTrackingNumberIsNull() {
        ParcelTrackingUpdateDTO update = createSampleUpdate(null);

        boolean result = broadcaster.broadcastStatusUpdate(update);

        assertFalse(result);
        verify(messagingTemplate, never()).convertAndSend(anyString(), any(Object.class));
    }

    @Test
    @DisplayName("Should return false when trackingNumber is blank")
    void shouldReturnFalseWhenTrackingNumberIsBlank() {
        ParcelTrackingUpdateDTO update = createSampleUpdate("   ");

        boolean result = broadcaster.broadcastStatusUpdate(update);

        assertFalse(result);
        verify(messagingTemplate, never()).convertAndSend(anyString(), any(Object.class));
    }

    @Test
    @DisplayName("Should handle messaging exceptions gracefully and return false without throwing")
    void shouldHandleMessagingExceptionGracefully() {
        ParcelTrackingUpdateDTO update = createSampleUpdate("SWIFT-ERR-001");

        doThrow(new MessagingException("In-memory broker buffer full"))
                .when(messagingTemplate).convertAndSend(anyString(), any(Object.class));

        boolean result = broadcaster.broadcastStatusUpdate(update);

        assertFalse(result);
        verify(messagingTemplate).convertAndSend(eq("/topic/parcels/SWIFT-ERR-001"), eq(update));
    }

    private PortalParcelUpdateDTO createSamplePortalUpdate(String trackingNumber) {
        return PortalParcelUpdateDTO.builder()
                .eventType("PARCEL_ASSIGNED")
                .parcelId(UUID.randomUUID())
                .trackingNumber(trackingNumber)
                .previousStatus("CREATED")
                .currentStatus("ASSIGNED")
                .currentZone("Colombo Central Hub")
                .timestamp(Instant.now())
                .build();
    }

    @Test
    @DisplayName("Should fan out portal update to admin, courier, and merchant topics when all IDs present")
    void shouldBroadcastPortalUpdateToAllRoleTopics() {
        PortalParcelUpdateDTO update = createSamplePortalUpdate("SWIFT-PORTAL-001");
        UUID courierId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();

        boolean result = broadcaster.broadcastPortalUpdate(update, courierId, merchantId);

        assertTrue(result);
        verify(messagingTemplate).convertAndSend(eq("/topic/admin/parcels"), eq(update));
        verify(messagingTemplate).convertAndSend(eq("/topic/couriers/" + courierId), eq(update));
        verify(messagingTemplate).convertAndSend(eq("/topic/merchants/" + merchantId), eq(update));
    }

    @Test
    @DisplayName("Should broadcast portal update only to admin topic when courier and merchant IDs are null")
    void shouldBroadcastPortalUpdateOnlyToAdminWhenIdsNull() {
        PortalParcelUpdateDTO update = createSamplePortalUpdate("SWIFT-PORTAL-002");

        boolean result = broadcaster.broadcastPortalUpdate(update, null, null);

        assertTrue(result);
        verify(messagingTemplate).convertAndSend(eq("/topic/admin/parcels"), eq(update));
    }

    @Test
    @DisplayName("Should reject null or missing trackingNumber in portal update broadcast")
    void shouldRejectInvalidPortalUpdates() {
        assertFalse(broadcaster.broadcastPortalUpdate(null, UUID.randomUUID(), UUID.randomUUID()));
        assertFalse(broadcaster.broadcastPortalUpdate(createSamplePortalUpdate(null), null, null));
        assertFalse(broadcaster.broadcastPortalUpdate(createSamplePortalUpdate("   "), null, null));
        verify(messagingTemplate, never()).convertAndSend(anyString(), any(Object.class));
    }

    @Test
    @DisplayName("Should isolate portal broadcast failures and still deliver to other topics")
    void shouldIsolatePortalBroadcastFailuresPerTopic() {
        PortalParcelUpdateDTO update = createSamplePortalUpdate("SWIFT-PORTAL-ERR");
        UUID courierId = UUID.randomUUID();

        doThrow(new MessagingException("Admin channel busy"))
                .when(messagingTemplate).convertAndSend(eq("/topic/admin/parcels"), eq(update));

        boolean result = broadcaster.broadcastPortalUpdate(update, courierId, null);

        assertTrue(result);
        verify(messagingTemplate).convertAndSend(eq("/topic/couriers/" + courierId), eq(update));
    }

    @Test
    @DisplayName("Should return false when all portal topic broadcasts fail")
    void shouldReturnFalseWhenAllPortalBroadcastsFail() {
        PortalParcelUpdateDTO update = createSamplePortalUpdate("SWIFT-PORTAL-FAIL");

        doThrow(new MessagingException("Broker down"))
                .when(messagingTemplate).convertAndSend(anyString(), any(Object.class));

        boolean result = broadcaster.broadcastPortalUpdate(update, null, null);

        assertFalse(result);
    }
}

