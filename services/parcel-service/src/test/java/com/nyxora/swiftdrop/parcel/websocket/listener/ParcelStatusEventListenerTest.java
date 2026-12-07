package com.nyxora.swiftdrop.parcel.websocket.listener;

import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import com.nyxora.swiftdrop.parcel.websocket.broadcaster.ParcelWebSocketBroadcaster;
import com.nyxora.swiftdrop.parcel.websocket.dto.ParcelTrackingUpdateDTO;
import com.nyxora.swiftdrop.parcel.websocket.dto.PortalParcelUpdateDTO;
import com.nyxora.swiftdrop.parcel.websocket.event.ParcelStatusChangedLocalEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ParcelStatusEventListenerTest {

    @Mock
    private ParcelWebSocketBroadcaster broadcaster;

    private ParcelStatusEventListener listener;

    @BeforeEach
    void setUp() {
        listener = new ParcelStatusEventListener(broadcaster);
    }

    private ParcelStatusChangedLocalEvent buildSampleEvent(String trackingNumber, ParcelStatus status, String recipientName) {
        return ParcelStatusChangedLocalEvent.builder()
                .parcelId(UUID.randomUUID())
                .trackingNumber(trackingNumber)
                .previousStatus(ParcelStatus.IN_TRANSIT)
                .newStatus(status)
                .statusDescription("Courier is heading to delivery location")
                .currentZone("Colombo Zone 07")
                .recipientName(recipientName)
                .deliveryNote("Call before arrival")
                .proofPhotoUrl("https://swiftdrop.lk/proofs/123.jpg")
                .timestamp(Instant.now())
                .build();
    }

    @Test
    @DisplayName("Should transform event and delegate to broadcaster on valid status update")
    void shouldTransformAndBroadcastValidEvent() {
        ParcelStatusChangedLocalEvent event = buildSampleEvent(
                "SWIFT-EVT-200-LK",
                ParcelStatus.OUT_FOR_DELIVERY,
                "Kamal Perera"
        );

        assertDoesNotThrow(() -> listener.onParcelStatusChanged(event));

        ArgumentCaptor<ParcelTrackingUpdateDTO> captor = ArgumentCaptor.forClass(ParcelTrackingUpdateDTO.class);
        verify(broadcaster).broadcastStatusUpdate(captor.capture());

        ParcelTrackingUpdateDTO captured = captor.getValue();
        assertEquals("SWIFT-EVT-200-LK", captured.getTrackingNumber());
        assertEquals("OUT_FOR_DELIVERY", captured.getCurrentStatus());
        assertEquals("Courier is heading to delivery location", captured.getStatusDescription());
        assertEquals("Colombo Zone 07", captured.getCurrentZone());
        assertEquals("K***l P***a", captured.getRecipientNameMasked());
        assertEquals("Call before arrival", captured.getDeliveryNote());
        assertEquals("https://swiftdrop.lk/proofs/123.jpg", captured.getProofPhotoUrl());
        assertNotNull(captured.getTimestamp());
    }

    @Test
    @DisplayName("Should safely discard null event without invoking broadcaster")
    void shouldDiscardNullEvent() {
        assertDoesNotThrow(() -> listener.onParcelStatusChanged(null));

        verify(broadcaster, never()).broadcastStatusUpdate(any());
    }

    @Test
    @DisplayName("Should safely discard event when trackingNumber is null")
    void shouldDiscardEventWhenTrackingNumberIsNull() {
        ParcelStatusChangedLocalEvent event = buildSampleEvent(null, ParcelStatus.DELIVERED, "Alice");

        assertDoesNotThrow(() -> listener.onParcelStatusChanged(event));

        verify(broadcaster, never()).broadcastStatusUpdate(any());
    }

    @Test
    @DisplayName("Should safely discard event when trackingNumber is blank")
    void shouldDiscardEventWhenTrackingNumberIsBlank() {
        ParcelStatusChangedLocalEvent event = buildSampleEvent("   ", ParcelStatus.DELIVERED, "Alice");

        assertDoesNotThrow(() -> listener.onParcelStatusChanged(event));

        verify(broadcaster, never()).broadcastStatusUpdate(any());
    }

    @Test
    @DisplayName("Should fallback timestamp to Instant.now() when event timestamp is null")
    void shouldFallbackTimestampWhenNull() {
        ParcelStatusChangedLocalEvent event = ParcelStatusChangedLocalEvent.builder()
                .trackingNumber("SWIFT-TIME-001")
                .newStatus(ParcelStatus.DELIVERED)
                .timestamp(null)
                .build();

        listener.onParcelStatusChanged(event);

        ArgumentCaptor<ParcelTrackingUpdateDTO> captor = ArgumentCaptor.forClass(ParcelTrackingUpdateDTO.class);
        verify(broadcaster).broadcastStatusUpdate(captor.capture());
        assertNotNull(captor.getValue().getTimestamp());
    }

    @Test
    @DisplayName("Should mask short, standard, and blank recipient names appropriately")
    void shouldMaskRecipientNamesCorrectly() {
        assertEquals("Customer", listener.maskRecipientName(null));
        assertEquals("Customer", listener.maskRecipientName("   "));
        assertEquals("A*", listener.maskRecipientName("Al"));
        assertEquals("A***e", listener.maskRecipientName("Alice"));
        assertEquals("K***l S***a", listener.maskRecipientName("Kamal Silva"));
    }

    @Test
    @DisplayName("Should broadcast portal signal with courier/merchant IDs and custom eventType")
    void shouldBroadcastPortalSignalWithRoleIdsAndCustomEventType() {
        UUID parcelId = UUID.randomUUID();
        UUID courierId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        ParcelStatusChangedLocalEvent event = ParcelStatusChangedLocalEvent.builder()
                .parcelId(parcelId)
                .trackingNumber("SWIFT-PORTAL-EVT-01")
                .previousStatus(ParcelStatus.CREATED)
                .newStatus(ParcelStatus.ASSIGNED)
                .currentZone("Colombo Central Hub")
                .recipientName("Nimal Silva")
                .timestamp(Instant.now())
                .assignedCourierId(courierId)
                .merchantId(merchantId)
                .eventType("PARCEL_ASSIGNED")
                .build();

        listener.onParcelStatusChanged(event);

        ArgumentCaptor<PortalParcelUpdateDTO> portalCaptor = ArgumentCaptor.forClass(PortalParcelUpdateDTO.class);
        verify(broadcaster).broadcastPortalUpdate(portalCaptor.capture(), eq(courierId), eq(merchantId));

        PortalParcelUpdateDTO captured = portalCaptor.getValue();
        assertEquals("PARCEL_ASSIGNED", captured.getEventType());
        assertEquals(parcelId, captured.getParcelId());
        assertEquals("SWIFT-PORTAL-EVT-01", captured.getTrackingNumber());
        assertEquals("CREATED", captured.getPreviousStatus());
        assertEquals("ASSIGNED", captured.getCurrentStatus());
        assertEquals("Colombo Central Hub", captured.getCurrentZone());
        assertNotNull(captured.getTimestamp());
    }

    @Test
    @DisplayName("Should default eventType to PARCEL_STATUS_UPDATED when blank and handle null statuses")
    void shouldDefaultEventTypeWhenBlankAndHandleNullStatuses() {
        ParcelStatusChangedLocalEvent event = ParcelStatusChangedLocalEvent.builder()
                .trackingNumber("SWIFT-PORTAL-EVT-02")
                .previousStatus(null)
                .newStatus(null)
                .eventType("   ")
                .build();

        listener.onParcelStatusChanged(event);

        ArgumentCaptor<PortalParcelUpdateDTO> portalCaptor = ArgumentCaptor.forClass(PortalParcelUpdateDTO.class);
        verify(broadcaster).broadcastPortalUpdate(portalCaptor.capture(), isNull(), isNull());

        assertEquals("PARCEL_STATUS_UPDATED", portalCaptor.getValue().getEventType());
        assertNull(portalCaptor.getValue().getPreviousStatus());
        assertNull(portalCaptor.getValue().getCurrentStatus());
    }
}

