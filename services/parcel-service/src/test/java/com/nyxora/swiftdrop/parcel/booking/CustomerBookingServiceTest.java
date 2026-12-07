package com.nyxora.swiftdrop.parcel.booking;

import com.nyxora.swiftdrop.parcel.booking.config.RabbitMqConfig;
import com.nyxora.swiftdrop.parcel.booking.dto.BookingResponse;
import com.nyxora.swiftdrop.parcel.booking.dto.CustomerBookingRequest;
import com.nyxora.swiftdrop.parcel.booking.event.ParcelCreatedEvent;
import com.nyxora.swiftdrop.parcel.courier.event.ParcelStatusUpdatedEvent;
import com.nyxora.swiftdrop.parcel.domain.entity.DeliveryZone;
import com.nyxora.swiftdrop.parcel.domain.entity.Parcel;
import com.nyxora.swiftdrop.parcel.domain.entity.ParcelStatusHistory;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelSize;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("CustomerBookingService Unit Tests")
class CustomerBookingServiceTest {

    @Mock
    private PricingEngine pricingEngine;

    @Mock
    private DeliveryZoneRepository deliveryZoneRepository;

    @Mock
    private ParcelRepository parcelRepository;

    @Mock
    private ParcelStatusHistoryRepository parcelStatusHistoryRepository;

    @Mock
    private TrackingNumberGenerator trackingNumberGenerator;

    @Mock
    private RabbitTemplate rabbitTemplate;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private CustomerBookingServiceImpl customerBookingService;

    private DeliveryZone originZone;
    private DeliveryZone destZone;
    private CustomerBookingRequest validRequest;
    private UUID senderUserId;
    private ParcelQuoteResponse mockQuote;

    @BeforeEach
    void setUp() {
        senderUserId = UUID.randomUUID();

        originZone = DeliveryZone.builder()
                .id(1)
                .zoneCode("WP-COL-01")
                .zoneName("Colombo Central")
                .district("Colombo")
                .baseSurcharge(BigDecimal.ZERO)
                .isActive(true)
                .build();

        destZone = DeliveryZone.builder()
                .id(2)
                .zoneCode("CP-KAN-01")
                .zoneName("Kandy Metro")
                .district("Kandy")
                .baseSurcharge(new BigDecimal("50.00"))
                .isActive(true)
                .build();

        validRequest = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("No. 128, Kandy Road, Peradeniya")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.STANDARD)
                .build();

        mockQuote = ParcelQuoteResponse.builder()
                .appliedTier(QuoteTier.STANDARD)
                .baseFee(new BigDecimal("300.00"))
                .weightCharge(new BigDecimal("100.00"))
                .sizeMultiplier(new BigDecimal("1.20"))
                .zoneSurcharge(new BigDecimal("50.00"))
                .discountAmount(BigDecimal.ZERO)
                .expressSurcharge(BigDecimal.ZERO)
                .totalFee(new BigDecimal("530.00"))
                .build();
    }

    @Test
    @DisplayName("calculateQuote delegates directly to PricingEngine")
    void calculateQuote_delegatesToPricingEngine() {
        ParcelQuoteRequest request = ParcelQuoteRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .weightKg(new BigDecimal("1.50"))
                .parcelSize(ParcelSize.SMALL)
                .tier(QuoteTier.STANDARD)
                .build();

        when(pricingEngine.calculateQuote(request)).thenReturn(mockQuote);

        ParcelQuoteResponse response = customerBookingService.calculateQuote(request);

        assertThat(response).isNotNull();
        assertThat(response.getTotalFee()).isEqualTo(new BigDecimal("530.00"));
        verify(pricingEngine, times(1)).calculateQuote(request);
    }

    @Test
    @DisplayName("bookParcel throws IllegalArgumentException when senderUserId is null")
    void bookParcel_nullSenderUserId_throwsException() {
        assertThatThrownBy(() -> customerBookingService.bookParcel(validRequest, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Authenticated sender user ID must be provided.");
    }

    @Test
    @DisplayName("bookParcel throws IllegalArgumentException when origin zone does not exist")
    void bookParcel_originZoneNotFound_throwsException() {
        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> customerBookingService.bookParcel(validRequest, senderUserId))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Origin delivery zone with ID 1 does not exist.");
    }

    @Test
    @DisplayName("bookParcel throws IllegalArgumentException when origin zone is inactive")
    void bookParcel_originZoneInactive_throwsException() {
        originZone.setIsActive(false);
        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.of(originZone));

        assertThatThrownBy(() -> customerBookingService.bookParcel(validRequest, senderUserId))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Origin delivery zone WP-COL-01 (Colombo Central) is currently inactive.");
    }

    @Test
    @DisplayName("bookParcel throws IllegalArgumentException when destination zone does not exist")
    void bookParcel_destZoneNotFound_throwsException() {
        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.of(originZone));
        when(deliveryZoneRepository.findById(2)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> customerBookingService.bookParcel(validRequest, senderUserId))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Destination delivery zone with ID 2 does not exist.");
    }

    @Test
    @DisplayName("bookParcel throws IllegalArgumentException when destination zone is inactive")
    void bookParcel_destZoneInactive_throwsException() {
        destZone.setIsActive(false);
        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.of(originZone));
        when(deliveryZoneRepository.findById(2)).thenReturn(Optional.of(destZone));

        assertThatThrownBy(() -> customerBookingService.bookParcel(validRequest, senderUserId))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Destination delivery zone CP-KAN-01 (Kandy Metro) is currently inactive.");
    }

    @Test
    @DisplayName("bookParcel succeeds: saves Parcel, creates history, publishes RabbitMQ event, and returns response")
    void bookParcel_success() {
        UUID parcelId = UUID.randomUUID();
        String trackingNumber = "SD-20261107-7K9P2X";
        validRequest.setRecipientEmail("  recipient@example.com  ");

        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.of(originZone));
        when(deliveryZoneRepository.findById(2)).thenReturn(Optional.of(destZone));
        when(pricingEngine.calculateQuote(any(ParcelQuoteRequest.class))).thenReturn(mockQuote);
        when(trackingNumberGenerator.generateUniqueTrackingNumber()).thenReturn(trackingNumber);

        Parcel savedParcel = Parcel.builder()
                .id(parcelId)
                .trackingNumber(trackingNumber)
                .senderUserId(senderUserId)
                .originZone(originZone)
                .destinationZone(destZone)
                .pickupAddress(validRequest.getPickupAddress())
                .dropoffAddress(validRequest.getDropoffAddress())
                .recipientName(validRequest.getRecipientName())
                .recipientPhone(validRequest.getRecipientPhone())
                .weightKg(validRequest.getWeightKg())
                .parcelSize(validRequest.getParcelSize())
                .estimatedFee(mockQuote.getTotalFee())
                .currentStatus(ParcelStatus.CREATED)
                .build();
        savedParcel.setCreatedAt(Instant.now());

        when(parcelRepository.save(any(Parcel.class))).thenReturn(savedParcel);

        BookingResponse response = customerBookingService.bookParcel(validRequest, senderUserId);

        assertThat(response).isNotNull();
        assertThat(response.getParcelId()).isEqualTo(parcelId);
        assertThat(response.getTrackingNumber()).isEqualTo(trackingNumber);
        assertThat(response.getCurrentStatus()).isEqualTo(ParcelStatus.CREATED);
        assertThat(response.getEstimatedFee()).isEqualTo(new BigDecimal("530.00"));
        assertThat(response.getOriginZoneCode()).isEqualTo("WP-COL-01");
        assertThat(response.getDestinationZoneCode()).isEqualTo("CP-KAN-01");
        assertThat(response.getCurrency()).isEqualTo("LKR");

        verify(parcelRepository, times(1)).save(any(Parcel.class));
        verify(parcelStatusHistoryRepository, times(1)).save(any(ParcelStatusHistory.class));
        verify(rabbitTemplate, times(1)).convertAndSend(
                eq(RabbitMqConfig.PARCEL_EVENTS_EXCHANGE),
                eq(RabbitMqConfig.ROUTING_KEY_PARCEL_CREATED),
                any(ParcelCreatedEvent.class)
        );
        verify(rabbitTemplate, times(1)).convertAndSend(
                eq(RabbitMqConfig.SWIFTDROP_EVENTS_TOPIC),
                eq(RabbitMqConfig.ROUTING_KEY_PARCEL_CREATED),
                any(ParcelStatusUpdatedEvent.class)
        );
    }

    @Test
    @DisplayName("bookParcel handles RabbitMQ publish failure gracefully without aborting booking")
    void bookParcel_rabbitMqFailure_isNonFatal() {
        UUID parcelId = UUID.randomUUID();
        String trackingNumber = "SD-20261107-ABC123";

        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.of(originZone));
        when(deliveryZoneRepository.findById(2)).thenReturn(Optional.of(destZone));
        when(pricingEngine.calculateQuote(any(ParcelQuoteRequest.class))).thenReturn(mockQuote);
        when(trackingNumberGenerator.generateUniqueTrackingNumber()).thenReturn(trackingNumber);

        Parcel savedParcel = Parcel.builder()
                .id(parcelId)
                .trackingNumber(trackingNumber)
                .senderUserId(senderUserId)
                .originZone(originZone)
                .destinationZone(destZone)
                .pickupAddress(validRequest.getPickupAddress())
                .dropoffAddress(validRequest.getDropoffAddress())
                .recipientName(validRequest.getRecipientName())
                .recipientPhone(validRequest.getRecipientPhone())
                .weightKg(validRequest.getWeightKg())
                .parcelSize(validRequest.getParcelSize())
                .estimatedFee(mockQuote.getTotalFee())
                .currentStatus(ParcelStatus.CREATED)
                .build();

        when(parcelRepository.save(any(Parcel.class))).thenReturn(savedParcel);
        doThrow(new AmqpException("Connection refused")).when(rabbitTemplate)
                .convertAndSend(anyString(), anyString(), any(Object.class));

        // Must succeed without throwing
        BookingResponse response = customerBookingService.bookParcel(validRequest, senderUserId);

        assertThat(response).isNotNull();
        assertThat(response.getTrackingNumber()).isEqualTo(trackingNumber);
        verify(parcelRepository, times(1)).save(any(Parcel.class));
        verify(parcelStatusHistoryRepository, times(1)).save(any(ParcelStatusHistory.class));
    }

    @Test
    @DisplayName("bookParcel defaults null tier to STANDARD, blank recipientEmail to null, and null createdAt to Instant.now")
    void bookParcel_withNullTierBlankEmailAndNullCreatedAt_defaultsCleanly() {
        UUID parcelId = UUID.randomUUID();
        String trackingNumber = "SD-20261203-DEF001";
        validRequest.setTier(null);
        validRequest.setRecipientEmail("   ");

        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.of(originZone));
        when(deliveryZoneRepository.findById(2)).thenReturn(Optional.of(destZone));
        when(pricingEngine.calculateQuote(any(ParcelQuoteRequest.class))).thenReturn(mockQuote);
        when(trackingNumberGenerator.generateUniqueTrackingNumber()).thenReturn(trackingNumber);

        Parcel savedParcel = Parcel.builder()
                .id(parcelId)
                .trackingNumber(trackingNumber)
                .senderUserId(senderUserId)
                .originZone(originZone)
                .destinationZone(destZone)
                .pickupAddress(validRequest.getPickupAddress())
                .dropoffAddress(validRequest.getDropoffAddress())
                .recipientName(validRequest.getRecipientName())
                .recipientEmail(null)
                .recipientPhone(validRequest.getRecipientPhone())
                .weightKg(validRequest.getWeightKg())
                .parcelSize(validRequest.getParcelSize())
                .estimatedFee(mockQuote.getTotalFee())
                .currentStatus(ParcelStatus.CREATED)
                .build();

        org.mockito.ArgumentCaptor<Parcel> parcelCaptor = org.mockito.ArgumentCaptor.forClass(Parcel.class);
        when(parcelRepository.save(parcelCaptor.capture())).thenReturn(savedParcel);

        BookingResponse response = customerBookingService.bookParcel(validRequest, senderUserId);

        assertThat(response).isNotNull();
        assertThat(response.getAppliedTier()).isEqualTo(QuoteTier.STANDARD);
        assertThat(response.getCreatedAt()).isNotNull();
        assertThat(parcelCaptor.getValue().getRecipientEmail()).isNull();
    }

    @Test
    @DisplayName("cancelParcel validates non-null parcelId and requesterUserId")
    void cancelParcel_nullIds_throws() {
        assertThatThrownBy(() -> customerBookingService.cancelParcel(null, senderUserId, null, Collections.emptyList()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Parcel ID cannot be null.");

        assertThatThrownBy(() -> customerBookingService.cancelParcel(UUID.randomUUID(), null, null, Collections.emptyList()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Requester user ID cannot be null.");
    }

    @Test
    @DisplayName("cancelParcel throws ResourceNotFoundException when parcel does not exist")
    void cancelParcel_notFound_throws() {
        UUID parcelId = UUID.randomUUID();
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> customerBookingService.cancelParcel(parcelId, senderUserId, null, Collections.emptyList()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("cancelParcel throws AccessDeniedException for stranger or wrong merchant")
    void cancelParcel_unauthorized_throwsAccessDenied() {
        UUID parcelId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        Parcel parcel = Parcel.builder()
                .id(parcelId)
                .senderUserId(senderUserId)
                .merchantId(merchantId)
                .currentStatus(ParcelStatus.CREATED)
                .build();
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));

        assertThatThrownBy(() -> customerBookingService.cancelParcel(parcelId, UUID.randomUUID(), null, null))
                .isInstanceOf(AccessDeniedException.class);

        assertThatThrownBy(() -> customerBookingService.cancelParcel(
                parcelId, UUID.randomUUID(), UUID.randomUUID(), List.of(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("cancelParcel throws ResourceConflictException when parcel is dispatched or assigned")
    void cancelParcel_dispatchedOrAssigned_throwsConflict() {
        UUID parcelId = UUID.randomUUID();
        Parcel inTransitParcel = Parcel.builder()
                .id(parcelId)
                .senderUserId(senderUserId)
                .currentStatus(ParcelStatus.ASSIGNED)
                .build();
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(inTransitParcel));

        assertThatThrownBy(() -> customerBookingService.cancelParcel(
                parcelId, senderUserId, null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .isInstanceOf(ResourceConflictException.class);

        Parcel assignedCourierParcel = Parcel.builder()
                .id(parcelId)
                .senderUserId(senderUserId)
                .assignedCourierId(UUID.randomUUID())
                .currentStatus(ParcelStatus.CREATED)
                .build();
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(assignedCourierParcel));

        assertThatThrownBy(() -> customerBookingService.cancelParcel(
                parcelId, senderUserId, null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .isInstanceOf(ResourceConflictException.class);
    }

    @Test
    @DisplayName("cancelParcel deletes history and parcel for owning sender, merchant (X-Merchant-Id or userId), and admin")
    void cancelParcel_authorizedRoles_deletesCleanly() {
        UUID parcelId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        Parcel parcel = Parcel.builder()
                .id(parcelId)
                .trackingNumber("SD-20261206-CAN001")
                .senderUserId(senderUserId)
                .merchantId(merchantId)
                .currentStatus(ParcelStatus.CREATED)
                .build();
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));

        customerBookingService.cancelParcel(
                parcelId, senderUserId, null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER")));
        customerBookingService.cancelParcel(
                parcelId, UUID.randomUUID(), merchantId, List.of(new SimpleGrantedAuthority("ROLE_MERCHANT")));
        customerBookingService.cancelParcel(
                parcelId, merchantId, null, List.of(new SimpleGrantedAuthority("ROLE_MERCHANT")));
        customerBookingService.cancelParcel(
                parcelId, UUID.randomUUID(), null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));

        verify(parcelStatusHistoryRepository, times(4)).deleteByParcel_Id(parcelId);
        verify(parcelRepository, times(4)).delete(parcel);
    }

    @Test
    @DisplayName("calculateQuote rejects Standard or Express parcels exceeding 30.0 kg while allowing Merchant bulk quotes")
    void calculateQuote_weightBoundsByTier_enforcedCleanly() {
        ParcelQuoteRequest overweightCustomerQuote = ParcelQuoteRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .weightKg(new BigDecimal("30.50"))
                .parcelSize(ParcelSize.LARGE)
                .tier(QuoteTier.STANDARD)
                .build();

        assertThatThrownBy(() -> customerBookingService.calculateQuote(overweightCustomerQuote))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot exceed 30.0 kg");

        ParcelQuoteRequest nullWeightQuote = ParcelQuoteRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .weightKg(null)
                .parcelSize(ParcelSize.LARGE)
                .tier(QuoteTier.STANDARD)
                .build();
        when(pricingEngine.calculateQuote(nullWeightQuote)).thenReturn(mockQuote);
        assertThat(customerBookingService.calculateQuote(nullWeightQuote)).isSameAs(mockQuote);

        ParcelQuoteRequest merchantBulkQuote = ParcelQuoteRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .weightKg(new BigDecimal("50.00"))
                .parcelSize(ParcelSize.LARGE)
                .tier(QuoteTier.MERCHANT)
                .build();
        when(pricingEngine.calculateQuote(merchantBulkQuote)).thenReturn(mockQuote);
        assertThat(customerBookingService.calculateQuote(merchantBulkQuote)).isSameAs(mockQuote);
    }

    @Test
    @DisplayName("bookParcel rejects identical pickup and dropoff addresses in the same zone, but allows distinct addresses in the same zone")
    void bookParcel_identicalSameZoneAddresses_throwsException() {
        CustomerBookingRequest identicalSameZone = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(1)
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("  no. 45, galle road, colombo 03 ")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.00"))
                .parcelSize(ParcelSize.SMALL)
                .tier(QuoteTier.STANDARD)
                .build();

        assertThatThrownBy(() -> customerBookingService.bookParcel(identicalSameZone, senderUserId))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot be identical to pickup address");

        CustomerBookingRequest distinctSameZone = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(1)
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("No. 99, Duplication Road, Colombo 04")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.00"))
                .parcelSize(ParcelSize.SMALL)
                .tier(QuoteTier.STANDARD)
                .build();

        when(deliveryZoneRepository.findById(1)).thenReturn(Optional.of(originZone));
        when(pricingEngine.calculateQuote(any(ParcelQuoteRequest.class))).thenReturn(mockQuote);
        when(trackingNumberGenerator.generateUniqueTrackingNumber()).thenReturn("SD-20261207-SAME01");
        when(parcelRepository.save(any(Parcel.class))).thenAnswer(inv -> {
            Parcel p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        BookingResponse resp = customerBookingService.bookParcel(distinctSameZone, senderUserId);
        assertThat(resp.getTrackingNumber()).isEqualTo("SD-20261207-SAME01");
    }
}

