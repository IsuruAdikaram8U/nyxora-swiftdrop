package com.nyxora.swiftdrop.parcel.proof.dto;

import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * Customer-facing proof of delivery captured by the courier at the doorstep.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Delivery proof (photo, signature and hand-over details) for a delivered parcel")
public class DeliveryProofResponse {

    @Schema(description = "Parcel UUID")
    private UUID parcelId;

    @Schema(description = "Linear tracking number", example = "SD-20261107-7K9P2X")
    private String trackingNumber;

    @Schema(description = "Current lifecycle status", example = "DELIVERED")
    private ParcelStatus currentStatus;

    @Schema(description = "Moment the parcel was handed over (UTC)")
    private Instant deliveredAt;

    @Schema(description = "Name of the person who received the parcel", example = "Kamal Perera")
    private String recipientSignatureName;

    @Schema(description = "Photo of the delivered parcel; null if the courier did not capture one")
    private String proofPhotoUrl;

    @Schema(description = "Drawn recipient signature image; null if not captured")
    private String signatureImageUrl;

    @Schema(description = "Free-text hand-over note left by the courier")
    private String deliveryNote;
}
