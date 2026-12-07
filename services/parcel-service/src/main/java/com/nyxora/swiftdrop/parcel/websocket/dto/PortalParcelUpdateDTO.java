package com.nyxora.swiftdrop.parcel.websocket.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/**
 * Privacy-Safe Portal Live Signal DTO.
 *
 * Broadcast to role-scoped STOMP topics:
 * - {@code /topic/admin/parcels}
 * - {@code /topic/couriers/{courierId}}
 * - {@code /topic/merchants/{merchantId}}
 *
 * Privacy Enforcement:
 * - Intentionally carries zero customer PII (no names, phones, emails, or addresses).
 * - Authenticated Admin, Courier, and Merchant dashboards use this signal to trigger
 *   a debounced refresh against their JWT-protected REST APIs.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
public class PortalParcelUpdateDTO {

    private String eventType;
    private UUID parcelId;
    private String trackingNumber;
    private String previousStatus;
    private String currentStatus;
    private String currentZone;
    private Instant timestamp;
}

