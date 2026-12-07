package com.nyxora.swiftdrop.parcel.booking;

import com.nyxora.swiftdrop.parcel.booking.config.RabbitMqConfig;
import com.nyxora.swiftdrop.parcel.booking.dto.BookingResponse;
import com.nyxora.swiftdrop.parcel.booking.dto.CustomerBookingRequest;
import com.nyxora.swiftdrop.parcel.booking.event.ParcelCreatedEvent;
import com.nyxora.swiftdrop.parcel.courier.event.ParcelStatusUpdatedEvent;
import com.nyxora.swiftdrop.parcel.domain.entity.DeliveryZone;
import com.nyxora.swiftdrop.parcel.domain.entity.Parcel;
import com.nyxora.swiftdrop.parcel.domain.entity.ParcelStatusHistory;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import com.nyxora.swiftdrop.parcel.domain.repository.DeliveryZoneRepository;
import com.nyxora.swiftdrop.parcel.domain.repository.ParcelRepository;
import com.nyxora.swiftdrop.parcel.domain.repository.ParcelStatusHistoryRepository;
import com.nyxora.swiftdrop.parcel.exception.ResourceConflictException;
import com.nyxora.swiftdrop.parcel.exception.ResourceNotFoundException;
import com.nyxora.swiftdrop.parcel.pricing.ParcelQuoteRequest;
import com.nyxora.swiftdrop.parcel.pricing.ParcelQuoteResponse;
import com.nyxora.swiftdrop.parcel.pricing.PricingEngine;
import com.nyxora.swiftdrop.parcel.pricing.QuoteTier;
import com.nyxora.swiftdrop.parcel.websocket.event.ParcelStatusChangedLocalEvent;
import com.nyxora.swiftdrop.common.security.util.PiiMaskingUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.UUID;

/**
 * Implementation of {@link CustomerBookingService}.
 * Coordinates zone validation, dynamic pricing calculation, unique tracking number generation,
 * entity persistence, and asynchronous domain event notification.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CustomerBookingServiceImpl implements CustomerBookingService {

    private static final BigDecimal MAX_CUSTOMER_WEIGHT_KG = new BigDecimal("30.00");

    private final PricingEngine pricingEngine;
    private final DeliveryZoneRepository deliveryZoneRepository;
    private final ParcelRepository parcelRepository;
    private final ParcelStatusHistoryRepository parcelStatusHistoryRepository;
    private final TrackingNumberGenerator trackingNumberGenerator;
    private final RabbitTemplate rabbitTemplate;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    public ParcelQuoteResponse calculateQuote(ParcelQuoteRequest request) {
        log.debug("CustomerBookingService calculating quote for originZone={}, destZone={}, weight={}kg, tier={}",
                request.getOriginZoneId(), request.getDestinationZoneId(), request.getWeightKg(), request.getTier());
        if (request.getTier() != QuoteTier.MERCHANT
                && request.getWeightKg() != null
                && request.getWeightKg().compareTo(MAX_CUSTOMER_WEIGHT_KG) > 0) {
            throw new IllegalArgumentException(
                    "Parcel weight cannot exceed 30.0 kg for Standard or Express delivery.");
        }
        return pricingEngine.calculateQuote(request);
    }

    @Override
    @Transactional
    public BookingResponse bookParcel(CustomerBookingRequest request, UUID senderUserId) {
        if (senderUserId == null) {
            throw new IllegalArgumentException("Authenticated sender user ID must be provided.");
        }
        if (request.getOriginZoneId() != null
                && request.getOriginZoneId().equals(request.getDestinationZoneId())
                && request.getPickupAddress() != null
                && request.getDropoffAddress() != null
                && request.getPickupAddress().trim().equalsIgnoreCase(request.getDropoffAddress().trim())) {
            throw new IllegalArgumentException(
                    "Dropoff address cannot be identical to pickup address within the same delivery zone.");
        }

        log.info("Initiating parcel delivery booking for senderUserId={}, originZoneId={}, destZoneId={}, weight={}kg",
                senderUserId, request.getOriginZoneId(), request.getDestinationZoneId(), request.getWeightKg());

        // 1. Validate zones
        DeliveryZone originZone = deliveryZoneRepository.findById(request.getOriginZoneId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Origin delivery zone with ID " + request.getOriginZoneId() + " does not exist."));
        if (Boolean.FALSE.equals(originZone.getIsActive())) {
            throw new IllegalArgumentException("Origin delivery zone " + originZone.getZoneCode()
                    + " (" + originZone.getZoneName() + ") is currently inactive.");
        }

        DeliveryZone destZone = deliveryZoneRepository.findById(request.getDestinationZoneId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Destination delivery zone with ID " + request.getDestinationZoneId() + " does not exist."));
        if (Boolean.FALSE.equals(destZone.getIsActive())) {
            throw new IllegalArgumentException("Destination delivery zone " + destZone.getZoneCode()
                    + " (" + destZone.getZoneName() + ") is currently inactive.");
        }

        // 2. Calculate fee using PricingEngine
        QuoteTier tier = request.getTier() != null ? request.getTier() : QuoteTier.STANDARD;
        ParcelQuoteRequest quoteRequest = ParcelQuoteRequest.builder()
                .originZoneId(request.getOriginZoneId())
                .destinationZoneId(request.getDestinationZoneId())
                .weightKg(request.getWeightKg())
                .parcelSize(request.getParcelSize())
                .tier(tier)
                .build();
        ParcelQuoteResponse quote = pricingEngine.calculateQuote(quoteRequest);

        // 3. Generate collision-free tracking number
        String trackingNumber = trackingNumberGenerator.generateUniqueTrackingNumber();

        // 4. Persist Parcel entity
        Parcel parcel = Parcel.builder()
                .trackingNumber(trackingNumber)
                .senderUserId(senderUserId)
                .senderEmail(request.getSenderEmail())
                .merchantId(request.getMerchantId())
                .originZone(originZone)
                .destinationZone(destZone)
                .pickupAddress(request.getPickupAddress().trim())
                .dropoffAddress(request.getDropoffAddress().trim())
                .recipientName(request.getRecipientName().trim())
                .recipientEmail(normalizeOptional(request.getRecipientEmail()))
                .recipientPhone(request.getRecipientPhone().trim())
                .weightKg(request.getWeightKg())
                .parcelSize(request.getParcelSize())
                .estimatedFee(quote.getTotalFee())
                .discountAmount(quote.getDiscountAmount())
                .currentStatus(ParcelStatus.CREATED)
                .build();

        Parcel savedParcel = parcelRepository.save(parcel);

        // 5. Create initial ParcelStatusHistory audit entry
        ParcelStatusHistory statusHistory = ParcelStatusHistory.builder()
                .parcel(savedParcel)
                .status(ParcelStatus.CREATED)
                .updatedByUserId(senderUserId)
                .deliveryNote("Parcel delivery booking initiated by customer.")
                .build();
        parcelStatusHistoryRepository.save(statusHistory);

        log.info("Successfully booked parcel id={}, trackingNumber={}, fee=LKR {}",
                savedParcel.getId(), savedParcel.getTrackingNumber(), savedParcel.getEstimatedFee());

        // 6. Asynchronously publish parcel.created domain event to RabbitMQ & post-commit WebSocket signal
        publishParcelCreatedEvent(savedParcel, originZone.getId(), destZone.getId(), tier);
        publishLocalWebSocketEvent(savedParcel, null, ParcelStatus.CREATED, "PARCEL_CREATED",
                "Parcel booking confirmed and awaiting courier assignment.", originZone.getZoneName());

        // 7. Assemble response
        return BookingResponse.builder()
                .parcelId(savedParcel.getId())
                .trackingNumber(savedParcel.getTrackingNumber())
                .currentStatus(savedParcel.getCurrentStatus())
                .senderUserId(savedParcel.getSenderUserId())
                .merchantId(savedParcel.getMerchantId())
                .originZoneId(originZone.getId())
                .originZoneCode(originZone.getZoneCode())
                .originZoneName(originZone.getZoneName())
                .destinationZoneId(destZone.getId())
                .destinationZoneCode(destZone.getZoneCode())
                .destinationZoneName(destZone.getZoneName())
                .pickupAddress(savedParcel.getPickupAddress())
                .dropoffAddress(savedParcel.getDropoffAddress())
                .recipientName(savedParcel.getRecipientName())
                .recipientPhone(savedParcel.getRecipientPhone())
                .weightKg(savedParcel.getWeightKg())
                .parcelSize(savedParcel.getParcelSize())
                .appliedTier(tier)
                .estimatedFee(savedParcel.getEstimatedFee())
                .currency("LKR")
                .createdAt(savedParcel.getCreatedAt() != null ? savedParcel.getCreatedAt() : Instant.now())
                .build();
    }

    @Override
    @Transactional
    public void cancelParcel(UUID parcelId, UUID requesterUserId, UUID requesterMerchantId,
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
                log.warn("Unauthorized parcel cancellation attempt: user {} does not own parcel {}",
                        requesterUserId, parcelId);
                throw new AccessDeniedException("You do not have permission to cancel this parcel booking.");
            }
        }

        if (parcel.getCurrentStatus() != ParcelStatus.CREATED || parcel.getAssignedCourierId() != null) {
            throw new ResourceConflictException(
                    "Only unassigned bookings in CREATED status can be cancelled. Current status: "
                            + parcel.getCurrentStatus());
        }

        parcelStatusHistoryRepository.deleteByParcel_Id(parcelId);
        parcelRepository.delete(parcel);
        String originZoneName = parcel.getOriginZone() != null ? parcel.getOriginZone().getZoneName() : "";
        publishLocalWebSocketEvent(parcel, ParcelStatus.CREATED, ParcelStatus.RETURNED_TO_SENDER, "PARCEL_CANCELLED",
                "Unassigned parcel booking was cancelled.", originZoneName);
        log.info("Cancelled unassigned CREATED parcel id={}, trackingNumber={}, requestedBy={}",
                parcelId, parcel.getTrackingNumber(), requesterUserId);
    }

    private void publishLocalWebSocketEvent(Parcel parcel, ParcelStatus previousStatus, ParcelStatus newStatus,
                                            String eventType, String description, String zoneName) {
        if (eventPublisher == null) {
            return;
        }
        try {
            ParcelStatusChangedLocalEvent localEvent = ParcelStatusChangedLocalEvent.builder()
                    .parcelId(parcel.getId())
                    .trackingNumber(parcel.getTrackingNumber())
                    .previousStatus(previousStatus)
                    .newStatus(newStatus)
                    .statusDescription(description)
                    .currentZone(zoneName)
                    .recipientName(parcel.getRecipientName())
                    .deliveryNote(description)
                    .timestamp(Instant.now())
                    .assignedCourierId(parcel.getAssignedCourierId())
                    .merchantId(parcel.getMerchantId())
                    .eventType(eventType)
                    .build();
            eventPublisher.publishEvent(localEvent);
        } catch (Exception ex) {
            log.warn("Non-fatal: Failed to publish local WebSocket event for {}: {}",
                    parcel.getTrackingNumber(), PiiMaskingUtil.maskText(ex.getMessage()));
        }
    }

    private String normalizeOptional(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private void publishParcelCreatedEvent(Parcel parcel, Integer originZoneId, Integer destZoneId, QuoteTier tier) {
        try {
            ParcelCreatedEvent event = new ParcelCreatedEvent(
                    parcel.getId(),
                    parcel.getTrackingNumber(),
                    parcel.getSenderUserId(),
                    parcel.getMerchantId(),
                    originZoneId,
                    destZoneId,
                    parcel.getPickupAddress(),
                    parcel.getDropoffAddress(),
                    parcel.getRecipientName(),
                    parcel.getRecipientPhone(),
                    parcel.getWeightKg(),
                    parcel.getParcelSize().name(),
                    tier.name(),
                    parcel.getEstimatedFee(),
                    parcel.getCurrentStatus().name(),
                    parcel.getCreatedAt() != null ? parcel.getCreatedAt() : Instant.now()
            );

            rabbitTemplate.convertAndSend(
                    RabbitMqConfig.PARCEL_EVENTS_EXCHANGE,
                    RabbitMqConfig.ROUTING_KEY_PARCEL_CREATED,
                    event
            );

            ParcelStatusUpdatedEvent topicEvent = ParcelStatusUpdatedEvent.builder()
                    .eventId(UUID.randomUUID())
                    .eventType("PARCEL_CREATED")
                    .parcelId(parcel.getId())
                    .trackingNumber(parcel.getTrackingNumber())
                    .previousStatus(null)
                    .currentStatus(ParcelStatus.CREATED.name())
                    .status(ParcelStatus.CREATED.name())
                    .merchantId(parcel.getMerchantId())
                    .senderUserId(parcel.getSenderUserId())
                    .senderEmail(parcel.getSenderEmail())
                    .recipientName(parcel.getRecipientName())
                    .recipientEmail(parcel.getRecipientEmail())
                    .recipientPhone(parcel.getRecipientPhone())
                    .deliveryNote("Parcel delivery booking initiated by customer.")
                    .timestamp(parcel.getCreatedAt() != null ? parcel.getCreatedAt() : Instant.now())
                    .build();

            rabbitTemplate.convertAndSend(
                    RabbitMqConfig.SWIFTDROP_EVENTS_TOPIC,
                    RabbitMqConfig.ROUTING_KEY_PARCEL_CREATED,
                    topicEvent
            );
            log.debug("Published parcel.created domain event to RabbitMQ for trackingNumber={}", parcel.getTrackingNumber());
        } catch (Exception ex) {
            log.warn("Non-fatal: Failed to publish parcel.created event to RabbitMQ (broker may be unreachable): {}",
                    PiiMaskingUtil.maskText(ex.getMessage()));
        }
    }
}
