package com.nyxora.swiftdrop.parcel.booking;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nyxora.swiftdrop.parcel.booking.dto.BookingResponse;
import com.nyxora.swiftdrop.parcel.booking.dto.CustomerBookingRequest;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelSize;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import com.nyxora.swiftdrop.parcel.exception.ResourceConflictException;
import com.nyxora.swiftdrop.parcel.exception.ResourceNotFoundException;
import com.nyxora.swiftdrop.parcel.pricing.ParcelQuoteRequest;
import com.nyxora.swiftdrop.parcel.pricing.ParcelQuoteResponse;
import com.nyxora.swiftdrop.parcel.pricing.QuoteTier;
import com.nyxora.swiftdrop.parcel.tracking.ParcelTrackingService;
import com.nyxora.swiftdrop.parcel.tracking.dto.ParcelTrackingResponse;
import com.nyxora.swiftdrop.parcel.tracking.dto.TrackingTimelineEventDto;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("CustomerParcelController MockMvc Tests")
class CustomerParcelControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private CustomerBookingService customerBookingService;

    @MockBean
    private ParcelTrackingService parcelTrackingService;

    @MockBean
    private com.nyxora.swiftdrop.parcel.receipt.ParcelReceiptService parcelReceiptService;

    @MockBean
    private com.nyxora.swiftdrop.parcel.history.ParcelHistoryService parcelHistoryService;

    @MockBean
    private com.nyxora.swiftdrop.parcel.proof.DeliveryProofService deliveryProofService;

    // ─────────────────────────────────────────────
    //  QUOTE ENDPOINT: POST /api/v1/parcels/quote
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("POST /api/v1/parcels/quote succeeds publicly without auth headers (permitAll)")
    void calculateQuote_publicAccess_returns200() throws Exception {
        ParcelQuoteRequest request = ParcelQuoteRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.STANDARD)
                .build();

        ParcelQuoteResponse response = ParcelQuoteResponse.builder()
                .appliedTier(QuoteTier.STANDARD)
                .baseFee(new BigDecimal("300.00"))
                .weightCharge(new BigDecimal("100.00"))
                .sizeMultiplier(new BigDecimal("1.20"))
                .zoneSurcharge(new BigDecimal("50.00"))
                .discountAmount(BigDecimal.ZERO)
                .expressSurcharge(BigDecimal.ZERO)
                .totalFee(new BigDecimal("530.00"))
                .build();

        when(customerBookingService.calculateQuote(any(ParcelQuoteRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/parcels/quote")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appliedTier").value("STANDARD"))
                .andExpect(jsonPath("$.totalFee").value(530.00))
                .andExpect(jsonPath("$.baseFee").value(300.00));
    }

    @Test
    @DisplayName("POST /api/v1/parcels/quote returns 422 when validation fails (missing origin zone)")
    void calculateQuote_invalidPayload_returns422() throws Exception {
        ParcelQuoteRequest invalidRequest = ParcelQuoteRequest.builder()
                .destinationZoneId(2)
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.STANDARD)
                .build();

        mockMvc.perform(post("/api/v1/parcels/quote")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidRequest)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.fieldErrors.originZoneId").exists());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/quote returns 400 Bad Request when enum or JSON payload is malformed")
    void calculateQuote_invalidEnum_returns400() throws Exception {
        String malformedJson = "{\"originZoneId\":1,\"destinationZoneId\":2,\"weightKg\":1.0,\"parcelSize\":\"HUGE\"}";

        mockMvc.perform(post("/api/v1/parcels/quote")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(malformedJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Malformed Request Body"));
    }

    // ─────────────────────────────────────────────
    //  BOOK ENDPOINT: POST /api/v1/parcels/book
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("POST /api/v1/parcels/book returns 403 Forbidden when unauthenticated (no role header)")
    void bookParcel_unauthenticated_returns403() throws Exception {
        CustomerBookingRequest request = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("Colombo 03")
                .dropoffAddress("Kandy")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.00"))
                .parcelSize(ParcelSize.SMALL)
                .tier(QuoteTier.STANDARD)
                .build();

        mockMvc.perform(post("/api/v1/parcels/book")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book returns 403 Forbidden when X-User-Id header is missing")
    void bookParcel_missingUserIdHeader_returns403() throws Exception {
        CustomerBookingRequest request = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("Colombo 03")
                .dropoffAddress("Kandy")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.00"))
                .parcelSize(ParcelSize.SMALL)
                .tier(QuoteTier.STANDARD)
                .build();

        // Without X-User-Id, GatewayHeaderAuthFilter cannot establish auth, so Spring Security denies with 403
        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book returns 400 Bad Request when X-User-Id header is not a valid UUID")
    void bookParcel_invalidUserIdFormat_returns400() throws Exception {
        CustomerBookingRequest request = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("Colombo 03")
                .dropoffAddress("Kandy")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.00"))
                .parcelSize(ParcelSize.SMALL)
                .tier(QuoteTier.STANDARD)
                .build();

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", "not-a-valid-uuid")
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Type Mismatch"))
                .andExpect(jsonPath("$.detail").value("Invalid format for parameter or header 'X-User-Id'."));
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book returns 201 Created with valid customer request")
    void bookParcel_validCustomerRequest_returns201() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID parcelId = UUID.randomUUID();

        CustomerBookingRequest request = CustomerBookingRequest.builder()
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

        BookingResponse response = BookingResponse.builder()
                .parcelId(parcelId)
                .trackingNumber("SD-20261107-7K9P2X")
                .currentStatus(ParcelStatus.CREATED)
                .senderUserId(userId)
                .originZoneId(1)
                .originZoneCode("WP-COL-01")
                .originZoneName("Colombo Central")
                .destinationZoneId(2)
                .destinationZoneCode("CP-KAN-01")
                .destinationZoneName("Kandy Metro")
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("No. 128, Kandy Road, Peradeniya")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .appliedTier(QuoteTier.STANDARD)
                .estimatedFee(new BigDecimal("530.00"))
                .currency("LKR")
                .createdAt(Instant.now())
                .build();

        when(customerBookingService.bookParcel(any(CustomerBookingRequest.class), eq(userId))).thenReturn(response);

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.trackingNumber").value("SD-20261107-7K9P2X"))
                .andExpect(jsonPath("$.currentStatus").value("CREATED"))
                .andExpect(jsonPath("$.estimatedFee").value(530.00))
                .andExpect(jsonPath("$.currency").value("LKR"));
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book returns 422 when recipient phone format is invalid")
    void bookParcel_invalidPhone_returns422() throws Exception {
        UUID userId = UUID.randomUUID();

        CustomerBookingRequest invalidPhoneRequest = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("No. 128, Kandy Road, Peradeniya")
                .recipientName("Kamal Perera")
                .recipientPhone("12345") // Invalid phone number
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.STANDARD)
                .build();

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidPhoneRequest)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.fieldErrors.recipientPhone").exists());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book returns 403 Forbidden when ROLE_CUSTOMER requests MERCHANT tier")
    void bookParcel_customerRequestingMerchantTier_returns403() throws Exception {
        UUID userId = UUID.randomUUID();

        CustomerBookingRequest merchantTierRequest = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("No. 128, Kandy Road, Peradeniya")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.MERCHANT)
                .build();

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(merchantTierRequest)))
                .andExpect(status().isForbidden());

        verify(customerBookingService, never()).bookParcel(any(), any());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book strips arbitrary merchantId when called by ROLE_CUSTOMER")
    void bookParcel_customerSpoofingMerchantId_stripsMerchantId() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID spoofedMerchantId = UUID.randomUUID();

        CustomerBookingRequest spoofedRequest = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("No. 128, Kandy Road, Peradeniya")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.STANDARD)
                .merchantId(spoofedMerchantId)
                .build();

        BookingResponse response = BookingResponse.builder()
                .parcelId(UUID.randomUUID())
                .trackingNumber("SD-20261107-7K9P2X")
                .currentStatus(ParcelStatus.CREATED)
                .senderUserId(userId)
                .estimatedFee(new BigDecimal("530.00"))
                .currency("LKR")
                .createdAt(Instant.now())
                .build();

        org.mockito.ArgumentCaptor<CustomerBookingRequest> requestCaptor =
                org.mockito.ArgumentCaptor.forClass(CustomerBookingRequest.class);
        when(customerBookingService.bookParcel(requestCaptor.capture(), eq(userId))).thenReturn(response);

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(spoofedRequest)))
                .andExpect(status().isCreated());

        org.junit.jupiter.api.Assertions.assertNull(requestCaptor.getValue().getMerchantId());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book binds verified X-Merchant-Id for ROLE_MERCHANT")
    void bookParcel_merchantWithHeader_bindsVerifiedMerchantId() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();

        CustomerBookingRequest merchantRequest = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("Colombo 03")
                .dropoffAddress("Kandy")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.MERCHANT)
                .build();

        BookingResponse response = BookingResponse.builder()
                .parcelId(UUID.randomUUID())
                .trackingNumber("SD-20261203-MER001")
                .currentStatus(ParcelStatus.CREATED)
                .senderUserId(userId)
                .merchantId(merchantId)
                .estimatedFee(new BigDecimal("450.00"))
                .currency("LKR")
                .createdAt(Instant.now())
                .build();

        org.mockito.ArgumentCaptor<CustomerBookingRequest> requestCaptor =
                org.mockito.ArgumentCaptor.forClass(CustomerBookingRequest.class);
        when(customerBookingService.bookParcel(requestCaptor.capture(), eq(userId))).thenReturn(response);

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_MERCHANT")
                        .header("X-Merchant-Id", merchantId.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(merchantRequest)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.merchantId").value(merchantId.toString()));

        org.junit.jupiter.api.Assertions.assertEquals(merchantId, requestCaptor.getValue().getMerchantId());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book allows ROLE_MERCHANT with MERCHANT tier even when X-Merchant-Id header is absent")
    void bookParcel_merchantWithoutHeader_allowsBooking() throws Exception {
        UUID userId = UUID.randomUUID();

        CustomerBookingRequest merchantRequest = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("Colombo 03")
                .dropoffAddress("Kandy")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.MERCHANT)
                .build();

        BookingResponse response = BookingResponse.builder()
                .parcelId(UUID.randomUUID())
                .trackingNumber("SD-20261203-MER002")
                .currentStatus(ParcelStatus.CREATED)
                .senderUserId(userId)
                .estimatedFee(new BigDecimal("450.00"))
                .currency("LKR")
                .createdAt(Instant.now())
                .build();

        when(customerBookingService.bookParcel(any(CustomerBookingRequest.class), eq(userId))).thenReturn(response);

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_MERCHANT")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(merchantRequest)))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book allows ROLE_ADMIN to book with MERCHANT tier")
    void bookParcel_adminRole_allowsBookingWithMerchantTier() throws Exception {
        UUID userId = UUID.randomUUID();

        CustomerBookingRequest adminRequest = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("Colombo 03")
                .dropoffAddress("Kandy")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.MERCHANT)
                .build();

        BookingResponse response = BookingResponse.builder()
                .parcelId(UUID.randomUUID())
                .trackingNumber("SD-20261203-ADM001")
                .currentStatus(ParcelStatus.CREATED)
                .senderUserId(userId)
                .estimatedFee(new BigDecimal("450.00"))
                .currency("LKR")
                .createdAt(Instant.now())
                .build();

        when(customerBookingService.bookParcel(any(CustomerBookingRequest.class), eq(userId))).thenReturn(response);

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_ADMIN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(adminRequest)))
                .andExpect(status().isCreated());
    }

    // ─────────────────────────────────────────────
    //  TRACKING ENDPOINT: GET /api/v1/parcels/track/{trackingNumber}
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("GET /api/v1/parcels/track/{trackingNumber} succeeds publicly without authentication")
    void trackParcel_publicAccess_returns200() throws Exception {
        String code = "SD-20261107-7K9P2X";

        ParcelTrackingResponse trackingResponse = ParcelTrackingResponse.builder()
                .trackingNumber(code)
                .currentStatus(ParcelStatus.IN_TRANSIT)
                .originZoneCode("WP-COL-01")
                .originZoneName("Colombo Central")
                .destinationZoneCode("CP-KAN-01")
                .destinationZoneName("Kandy Metro")
                .maskedRecipientName("K***l P***a")
                .maskedRecipientPhone("07****4567")
                .maskedDropoffAddress("No. ***, Kandy Road, Peradeniya")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .createdAt(Instant.now())
                .timeline(List.of(
                        TrackingTimelineEventDto.builder()
                                .status(ParcelStatus.CREATED)
                                .timestamp(Instant.now().minusSeconds(1800))
                                .deliveryNote("Booking confirmed.")
                                .build(),
                        TrackingTimelineEventDto.builder()
                                .status(ParcelStatus.IN_TRANSIT)
                                .timestamp(Instant.now())
                                .deliveryNote("Departed distribution hub.")
                                .build()
                ))
                .build();

        when(parcelTrackingService.trackParcel(code)).thenReturn(trackingResponse);

        mockMvc.perform(get("/api/v1/parcels/track/" + code))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trackingNumber").value(code))
                .andExpect(jsonPath("$.currentStatus").value("IN_TRANSIT"))
                .andExpect(jsonPath("$.maskedRecipientName").value("K***l P***a"))
                .andExpect(jsonPath("$.maskedRecipientPhone").value("07****4567"))
                .andExpect(jsonPath("$.timeline[0].status").value("CREATED"))
                .andExpect(jsonPath("$.timeline[1].status").value("IN_TRANSIT"));
    }

    @Test
    @DisplayName("GET /api/v1/parcels/track/{trackingNumber} returns 404 when parcel is not found")
    void trackParcel_notFound_returns404() throws Exception {
        String code = "SD-UNKNOWN-000000";
        when(parcelTrackingService.trackParcel(code))
                .thenThrow(new ResourceNotFoundException("Parcel with tracking number '" + code + "' was not found."));

        mockMvc.perform(get("/api/v1/parcels/track/" + code))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Resource Not Found"))
                .andExpect(jsonPath("$.detail").value("Parcel with tracking number 'SD-UNKNOWN-000000' was not found."));
    }

    // ─────────────────────────────────────────────
    //  RECEIPT PDF ENDPOINT: GET /api/v1/parcels/{id}/receipt/pdf
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/receipt/pdf returns 403 when unauthenticated")
    void downloadReceiptPdf_unauthenticated_returns403() throws Exception {
        UUID parcelId = UUID.randomUUID();

        mockMvc.perform(get("/api/v1/parcels/" + parcelId + "/receipt/pdf"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/receipt/pdf returns 200 OK and PDF bytes when authorized")
    void downloadReceiptPdf_authorized_returnsPdfBytes() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        byte[] mockPdf = "%PDF-1.4 Mock Invoice Data".getBytes();

        when(parcelReceiptService.generateReceiptPdf(eq(parcelId), eq(userId), any(), any())).thenReturn(mockPdf);

        mockMvc.perform(get("/api/v1/parcels/" + parcelId + "/receipt/pdf")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string(
                        org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"SwiftDrop_Receipt_" + parcelId + ".pdf\""))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().bytes(mockPdf));
    }

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/receipt/pdf passes X-Merchant-Id header to receipt service")
    void downloadReceiptPdf_merchantHeader_passesMerchantIdToService() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        byte[] mockPdf = "%PDF-1.4 Merchant Invoice".getBytes();

        when(parcelReceiptService.generateReceiptPdf(eq(parcelId), eq(userId), eq(merchantId), any())).thenReturn(mockPdf);

        mockMvc.perform(get("/api/v1/parcels/" + parcelId + "/receipt/pdf")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_MERCHANT")
                        .header("X-Merchant-Id", merchantId.toString()))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().bytes(mockPdf));

        verify(parcelReceiptService).generateReceiptPdf(eq(parcelId), eq(userId), eq(merchantId), any());
    }

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/receipt/pdf treats blank X-Merchant-Id header as null")
    void downloadReceiptPdf_blankMerchantHeader_passesNullMerchantId() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        byte[] mockPdf = "%PDF-1.4 Customer Invoice".getBytes();

        when(parcelReceiptService.generateReceiptPdf(eq(parcelId), eq(userId), isNull(), any())).thenReturn(mockPdf);

        mockMvc.perform(get("/api/v1/parcels/" + parcelId + "/receipt/pdf")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .header("X-Merchant-Id", "   "))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().bytes(mockPdf));

        verify(parcelReceiptService).generateReceiptPdf(eq(parcelId), eq(userId), isNull(), any());
    }

    // ─────────────────────────────────────────────
    //  DELIVERY PROOF ENDPOINT: GET /api/v1/parcels/{id}/delivery-proof
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/delivery-proof returns 403 when unauthenticated")
    void getDeliveryProof_unauthenticated_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/parcels/" + UUID.randomUUID() + "/delivery-proof"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/delivery-proof returns proof details for the owning customer")
    void getDeliveryProof_authorized_returnsProof() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        com.nyxora.swiftdrop.parcel.proof.dto.DeliveryProofResponse proof =
                com.nyxora.swiftdrop.parcel.proof.dto.DeliveryProofResponse.builder()
                        .parcelId(parcelId)
                        .trackingNumber("SD-20261107-7K9P2X")
                        .currentStatus(ParcelStatus.DELIVERED)
                        .deliveredAt(Instant.parse("2026-11-08T10:15:00Z"))
                        .recipientSignatureName("Kamal Perera")
                        .proofPhotoUrl("/api/v1/parcels/proofs/photo.png")
                        .build();

        when(deliveryProofService.getDeliveryProof(eq(parcelId), eq(userId), isNull(), any())).thenReturn(proof);

        mockMvc.perform(get("/api/v1/parcels/" + parcelId + "/delivery-proof")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trackingNumber").value("SD-20261107-7K9P2X"))
                .andExpect(jsonPath("$.recipientSignatureName").value("Kamal Perera"))
                .andExpect(jsonPath("$.proofPhotoUrl").value("/api/v1/parcels/proofs/photo.png"));
    }

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/delivery-proof passes X-Merchant-Id header to the service")
    void getDeliveryProof_merchantHeader_passesMerchantId() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();

        when(deliveryProofService.getDeliveryProof(eq(parcelId), eq(userId), eq(merchantId), any()))
                .thenReturn(com.nyxora.swiftdrop.parcel.proof.dto.DeliveryProofResponse.builder()
                        .parcelId(parcelId).currentStatus(ParcelStatus.DELIVERED).build());

        mockMvc.perform(get("/api/v1/parcels/" + parcelId + "/delivery-proof")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_MERCHANT")
                        .header("X-Merchant-Id", merchantId.toString()))
                .andExpect(status().isOk());

        verify(deliveryProofService).getDeliveryProof(eq(parcelId), eq(userId), eq(merchantId), any());
    }

    @Test
    @DisplayName("GET /api/v1/parcels/{id}/delivery-proof returns 404 when parcel is not delivered yet")
    void getDeliveryProof_notDelivered_returns404() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        when(deliveryProofService.getDeliveryProof(eq(parcelId), eq(userId), any(), any()))
                .thenThrow(new ResourceNotFoundException("Delivery proof is not available until the parcel has been delivered."));

        mockMvc.perform(get("/api/v1/parcels/" + parcelId + "/delivery-proof")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isNotFound());
    }

    // ─────────────────────────────────────────────
    //  CUSTOMER ORDER HISTORY: GET /api/v1/parcels/customer/orders
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("GET /api/v1/parcels/customer/orders returns 403 when unauthenticated")
    void getCustomerOrders_unauthenticated_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/parcels/customer/orders"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/parcels/customer/orders returns 200 OK with paginated orders when authorized")
    void getCustomerOrders_authorized_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        com.nyxora.swiftdrop.parcel.history.dto.PagedOrderResponse<com.nyxora.swiftdrop.parcel.history.dto.OrderSummaryDto> pagedResponse =
                com.nyxora.swiftdrop.parcel.history.dto.PagedOrderResponse.<com.nyxora.swiftdrop.parcel.history.dto.OrderSummaryDto>builder()
                        .content(List.of(
                                com.nyxora.swiftdrop.parcel.history.dto.OrderSummaryDto.builder()
                                        .parcelId(UUID.randomUUID())
                                        .trackingNumber("SD-20261107-7K9P2X")
                                        .currentStatus(ParcelStatus.CREATED)
                                        .recipientName("Kamal Perera")
                                        .estimatedFee(new BigDecimal("530.00"))
                                        .currency("LKR")
                                        .build()
                        ))
                        .pageNumber(0)
                        .pageSize(10)
                        .totalElements(1)
                        .totalPages(1)
                        .isFirst(true)
                        .isLast(true)
                        .build();

        when(parcelHistoryService.getCustomerOrders(eq(userId), any(), any(), any())).thenReturn(pagedResponse);

        mockMvc.perform(get("/api/v1/parcels/customer/orders")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].trackingNumber").value("SD-20261107-7K9P2X"))
                .andExpect(jsonPath("$.content[0].currency").value("LKR"));
    }

    @Test
    @DisplayName("GET /api/v1/parcels/customer/orders clamps page size to maximum 50 and page index to at least 0")
    void getCustomerOrders_clampsOversizedPageSize() throws Exception {
        UUID userId = UUID.randomUUID();
        org.mockito.ArgumentCaptor<org.springframework.data.domain.Pageable> pageableCaptor =
                org.mockito.ArgumentCaptor.forClass(org.springframework.data.domain.Pageable.class);

        when(parcelHistoryService.getCustomerOrders(eq(userId), any(), any(), pageableCaptor.capture()))
                .thenReturn(com.nyxora.swiftdrop.parcel.history.dto.PagedOrderResponse.<com.nyxora.swiftdrop.parcel.history.dto.OrderSummaryDto>builder()
                        .content(Collections.emptyList())
                        .pageNumber(0)
                        .pageSize(50)
                        .totalElements(0)
                        .totalPages(0)
                        .isFirst(true)
                        .isLast(true)
                        .build());

        mockMvc.perform(get("/api/v1/parcels/customer/orders?page=-2&size=200")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isOk());

        org.springframework.data.domain.Pageable captured = pageableCaptor.getValue();
        org.junit.jupiter.api.Assertions.assertEquals(0, captured.getPageNumber());
        org.junit.jupiter.api.Assertions.assertEquals(50, captured.getPageSize());
    }

    @Test
    @DisplayName("GET /api/v1/parcels/customer/orders forwards optional search parameter")
    void getCustomerOrders_withSearch_forwardsSearchParam() throws Exception {
        UUID userId = UUID.randomUUID();
        when(parcelHistoryService.getCustomerOrders(eq(userId), isNull(), eq("Kamal"), any()))
                .thenReturn(com.nyxora.swiftdrop.parcel.history.dto.PagedOrderResponse.<com.nyxora.swiftdrop.parcel.history.dto.OrderSummaryDto>builder()
                        .content(Collections.emptyList())
                        .pageNumber(0).pageSize(10).totalElements(0).totalPages(0).isFirst(true).isLast(true)
                        .build());

        mockMvc.perform(get("/api/v1/parcels/customer/orders?search=Kamal")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isOk());

        verify(parcelHistoryService).getCustomerOrders(eq(userId), isNull(), eq("Kamal"), any());
    }

    // ─────────────────────────────────────────────
    //  CANCEL BOOKING: DELETE /api/v1/parcels/{id}
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("DELETE /api/v1/parcels/{id} returns 403 when unauthenticated")
    void cancelParcel_unauthenticated_returns403() throws Exception {
        mockMvc.perform(delete("/api/v1/parcels/" + UUID.randomUUID()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("DELETE /api/v1/parcels/{id} returns 204 No Content when authorized customer cancels")
    void cancelParcel_authorizedCustomer_returns204() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        doNothing().when(customerBookingService).cancelParcel(eq(parcelId), eq(userId), isNull(), any());

        mockMvc.perform(delete("/api/v1/parcels/" + parcelId)
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isNoContent());

        verify(customerBookingService).cancelParcel(eq(parcelId), eq(userId), isNull(), any());
    }

    @Test
    @DisplayName("DELETE /api/v1/parcels/{id} forwards X-Merchant-Id for merchant cancellation")
    void cancelParcel_merchant_forwardsMerchantId() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        doNothing().when(customerBookingService).cancelParcel(eq(parcelId), eq(userId), eq(merchantId), any());

        mockMvc.perform(delete("/api/v1/parcels/" + parcelId)
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_MERCHANT")
                        .header("X-Merchant-Id", merchantId.toString()))
                .andExpect(status().isNoContent());

        verify(customerBookingService).cancelParcel(eq(parcelId), eq(userId), eq(merchantId), any());
    }

    @Test
    @DisplayName("DELETE /api/v1/parcels/{id} returns 409 Conflict when parcel is already dispatched")
    void cancelParcel_dispatched_returns409() throws Exception {
        UUID parcelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        doThrow(new ResourceConflictException("Only unassigned bookings in CREATED status can be cancelled."))
                .when(customerBookingService).cancelParcel(eq(parcelId), eq(userId), isNull(), any());

        mockMvc.perform(delete("/api/v1/parcels/" + parcelId)
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER"))
                .andExpect(status().isConflict());
    }

    // ─────────────────────────────────────────────
    //  MERCHANT ORDER HISTORY: GET /api/v1/parcels/merchant/orders
    // ─────────────────────────────────────────────

    @Test
    @DisplayName("GET /api/v1/parcels/merchant/orders returns 403 when unauthenticated")
    void getMerchantOrders_unauthenticated_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/parcels/merchant/orders"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/parcels/merchant/orders returns 200 OK with KPI counters and orders")
    void getMerchantOrders_authorized_returns200() throws Exception {
        UUID merchantId = UUID.randomUUID();
        com.nyxora.swiftdrop.parcel.history.dto.MerchantOrderHistoryResponse merchantResponse =
                com.nyxora.swiftdrop.parcel.history.dto.MerchantOrderHistoryResponse.builder()
                        .totalOrders(50)
                        .inTransitCount(10)
                        .deliveredCount(38)
                        .failedCount(2)
                        .orders(com.nyxora.swiftdrop.parcel.history.dto.PagedOrderResponse.<com.nyxora.swiftdrop.parcel.history.dto.OrderSummaryDto>builder()
                                .content(Collections.emptyList())
                                .pageNumber(0)
                                .pageSize(10)
                                .totalElements(0)
                                .totalPages(0)
                                .isFirst(true)
                                .isLast(true)
                                .build())
                        .build();

        when(parcelHistoryService.getMerchantOrders(eq(merchantId), any(), any())).thenReturn(merchantResponse);

        // History is scoped by the merchant entity UUID (X-Merchant-Id), not the user account UUID.
        mockMvc.perform(get("/api/v1/parcels/merchant/orders")
                        .header("X-User-Id", UUID.randomUUID().toString())
                        .header("X-User-Role", "ROLE_MERCHANT")
                        .header("X-Merchant-Id", merchantId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrders").value(50))
                .andExpect(jsonPath("$.inTransitCount").value(10))
                .andExpect(jsonPath("$.deliveredCount").value(38))
                .andExpect(jsonPath("$.failedCount").value(2));
    }

    @Test
    @DisplayName("GET /api/v1/parcels/merchant/orders returns 403 when no verified merchant identity is present")
    void getMerchantOrders_withoutMerchantId_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/parcels/merchant/orders")
                        .header("X-User-Id", UUID.randomUUID().toString())
                        .header("X-User-Role", "ROLE_MERCHANT"))
                .andExpect(status().isForbidden());

        verify(parcelHistoryService, never()).getMerchantOrders(any(), any(), any());
    }

    @Test
    @DisplayName("POST /api/v1/parcels/book returns 422 with fieldErrors for digits-only name, zeroed phone, short address, and overweight parcel")
    void bookParcel_strictFieldValidations_returns422WithAllFieldErrors() throws Exception {
        UUID userId = UUID.randomUUID();

        CustomerBookingRequest invalidPayload = CustomerBookingRequest.builder()
                .originZoneId(1)
                .destinationZoneId(2)
                .pickupAddress("abc")
                .dropoffAddress("xy")
                .recipientName("123123")
                .recipientPhone("0000000000")
                .weightKg(new BigDecimal("45.00"))
                .parcelSize(ParcelSize.MEDIUM)
                .tier(QuoteTier.STANDARD)
                .build();

        mockMvc.perform(post("/api/v1/parcels/book")
                        .header("X-User-Id", userId.toString())
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidPayload)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.fieldErrors.pickupAddress").exists())
                .andExpect(jsonPath("$.fieldErrors.dropoffAddress").exists())
                .andExpect(jsonPath("$.fieldErrors.recipientName").exists())
                .andExpect(jsonPath("$.fieldErrors.recipientPhone").exists())
                .andExpect(jsonPath("$.fieldErrors.weightKg").exists());
    }
}
