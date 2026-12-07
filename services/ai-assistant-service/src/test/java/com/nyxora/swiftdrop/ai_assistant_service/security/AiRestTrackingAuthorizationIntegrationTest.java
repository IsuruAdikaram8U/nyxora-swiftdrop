package com.nyxora.swiftdrop.ai_assistant_service.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nyxora.swiftdrop.ai_assistant_service.client.ParcelServiceClient;
import com.nyxora.swiftdrop.ai_assistant_service.dto.PublicDeliveryZoneResponse;
import com.nyxora.swiftdrop.ai_assistant_service.dto.quote.ParcelQuoteResponse;
import com.nyxora.swiftdrop.ai_assistant_service.dto.request.ChatRequest;
import com.nyxora.swiftdrop.ai_assistant_service.dto.response.ChatResponse;
import com.nyxora.swiftdrop.ai_assistant_service.dto.tracking.ParcelTrackingResponseDto;
import com.nyxora.swiftdrop.ai_assistant_service.service.AiChatService;
import com.nyxora.swiftdrop.ai_assistant_service.tool.ParcelTrackingResult;
import com.nyxora.swiftdrop.ai_assistant_service.tool.ParcelTrackingTool;
import com.nyxora.swiftdrop.ai_assistant_service.tool.RateQuoteResult;
import com.nyxora.swiftdrop.ai_assistant_service.tool.RateQuoteTool;
import com.nyxora.swiftdrop.ai_assistant_service.tool.ToolResultStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "app.security.gateway-shared-secret=integration-gateway-secret"
})
@AutoConfigureMockMvc
class AiRestTrackingAuthorizationIntegrationTest {

    private static final String GATEWAY_SECRET = "integration-gateway-secret";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ParcelTrackingTool parcelTrackingTool;

    @Autowired
    private RateQuoteTool rateQuoteTool;

    @MockitoBean
    private ParcelServiceClient parcelServiceClient;

    @MockitoBean
    private AiChatService aiChatService;

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    @Test
    @DisplayName("REST /api/v1/ai/chat allows ROLE_CUSTOMER with trusted gateway headers to track parcel and clears ThreadLocal")
    void restChat_authenticatedCustomer_allowsTrackingAndClearsContext() throws Exception {
        ParcelTrackingResponseDto trackingDto = new ParcelTrackingResponseDto(
                "SD-20261107-7K9P2X", "IN_TRANSIT", "WP-COL-01", "Colombo Central",
                "CP-KAN-01", "Kandy Metro", "K***l P***a", "07*****4567",
                "No. ***, Kandy Road", new BigDecimal("2.50"), "MEDIUM",
                Instant.parse("2026-11-07T09:00:00Z"), List.of()
        );
        when(parcelServiceClient.getTracking("SD-20261107-7K9P2X")).thenReturn(Optional.of(trackingDto));
        when(aiChatService.chat(any(ChatRequest.class))).thenAnswer(inv -> {
            ParcelTrackingResult result = parcelTrackingTool.getParcelTracking("SD-20261107-7K9P2X");
            return new ChatResponse(result.status().name() + ":" + result.trackingNumber(), "conv-1");
        });

        mockMvc.perform(post("/api/v1/ai/chat")
                        .header("X-User-Id", "cust-123")
                        .header("X-User-Role", "ROLE_CUSTOMER")
                        .header("X-User-Email", "cust@swiftdrop.lk")
                        .header("X-Gateway-Secret", GATEWAY_SECRET)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChatRequest("Track SD-20261107-7K9P2X", "conv-1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("SUCCESS:SD-20261107-7K9P2X"));

        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("REST /api/v1/ai/chat allows unauthenticated public user to track parcel without JWT")
    void restChat_unauthenticated_allowsPublicTracking() throws Exception {
        ParcelTrackingResponseDto trackingDto = new ParcelTrackingResponseDto(
                "SD-20261107-7K9P2X", "IN_TRANSIT", "WP-COL-01", "Colombo Central",
                "CP-KAN-01", "Kandy Metro", "K***l P***a", "07*****4567",
                "No. ***, Kandy Road", new BigDecimal("2.50"), "MEDIUM",
                Instant.parse("2026-11-07T09:00:00Z"), List.of()
        );
        when(parcelServiceClient.getTracking("SD-20261107-7K9P2X")).thenReturn(Optional.of(trackingDto));
        when(aiChatService.chat(any(ChatRequest.class))).thenAnswer(inv -> {
            ParcelTrackingResult result = parcelTrackingTool.getParcelTracking("SD-20261107-7K9P2X");
            return new ChatResponse(result.status().name() + ":" + result.trackingNumber(), "conv-2");
        });

        mockMvc.perform(post("/api/v1/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChatRequest("Track SD-20261107-7K9P2X", "conv-2"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("SUCCESS:SD-20261107-7K9P2X"));

        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("REST /api/v1/ai/chat allows authenticated ADMIN, MERCHANT, and COURIER roles to track parcels")
    void restChat_otherAuthenticatedRoles_allowTracking() throws Exception {
        ParcelTrackingResponseDto trackingDto = new ParcelTrackingResponseDto(
                "SD-20261107-7K9P2X", "IN_TRANSIT", "WP-COL-01", "Colombo Central",
                "CP-KAN-01", "Kandy Metro", "K***l P***a", "07*****4567",
                "No. ***, Kandy Road", new BigDecimal("2.50"), "MEDIUM",
                Instant.parse("2026-11-07T09:00:00Z"), List.of()
        );
        when(parcelServiceClient.getTracking("SD-20261107-7K9P2X")).thenReturn(Optional.of(trackingDto));
        when(aiChatService.chat(any(ChatRequest.class))).thenAnswer(inv -> {
            ParcelTrackingResult result = parcelTrackingTool.getParcelTracking("SD-20261107-7K9P2X");
            return new ChatResponse(result.status().name() + ":" + result.trackingNumber(), "conv-3");
        });

        for (String role : List.of("ROLE_ADMIN", "ROLE_MERCHANT", "ROLE_COURIER")) {
            mockMvc.perform(post("/api/v1/ai/chat")
                            .header("X-User-Id", "user-" + role)
                            .header("X-User-Role", role)
                            .header("X-Gateway-Secret", GATEWAY_SECRET)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new ChatRequest("Track SD-20261107-7K9P2X", "conv-3"))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.reply").value("SUCCESS:SD-20261107-7K9P2X"));
            assertThat(UserContextHolder.getContext()).isNull();
        }
    }

    @Test
    @DisplayName("REST /api/v1/ai/chat ignores spoofed X-User-Id / X-User-Role without valid X-Gateway-Secret so privileged MERCHANT tier stays blocked")
    void restChat_spoofedHeadersWithoutGatewaySecret_blocksPrivilegedMerchantTier() throws Exception {
        when(aiChatService.chat(any(ChatRequest.class))).thenAnswer(inv -> {
            RateQuoteResult quote = rateQuoteTool.calculateRateQuote(2.0, "Colombo", "Kandy", "MEDIUM", "MERCHANT");
            return new ChatResponse(quote.status().name(), "conv-4");
        });

        mockMvc.perform(post("/api/v1/ai/chat")
                        .header("X-User-Id", "spoofed-merchant")
                        .header("X-User-Role", "ROLE_MERCHANT")
                        .header("X-Gateway-Secret", "forged-secret")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChatRequest("Merchant quote Colombo to Kandy", "conv-4"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("UNAUTHORIZED"));

        verifyNoInteractions(parcelServiceClient);
        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("REST /api/v1/ai/chat preserves existing rate-quote tool functionality")
    void restChat_rateQuoteTool_continuesWorking() throws Exception {
        when(parcelServiceClient.getPublicZones("Colombo", null))
                .thenReturn(List.of(new PublicDeliveryZoneResponse(1, "WP-COL-01", "Colombo Central", "Colombo")));
        when(parcelServiceClient.getPublicZones("Kandy", null))
                .thenReturn(List.of(new PublicDeliveryZoneResponse(2, "CP-KAN-01", "Kandy Metro", "Kandy")));
        when(parcelServiceClient.calculateQuote(any()))
                .thenReturn(new ParcelQuoteResponse(
                        "STANDARD", new BigDecimal("300.00"), new BigDecimal("100.00"),
                        new BigDecimal("1.20"), new BigDecimal("50.00"),
                        BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("530.00")));

        when(aiChatService.chat(any(ChatRequest.class))).thenAnswer(inv -> {
            RateQuoteResult quote = rateQuoteTool.calculateRateQuote(2.0, "Colombo", "Kandy", "MEDIUM", "STANDARD");
            return new ChatResponse(quote.status().name() + ":" + quote.estimatedFee(), "conv-5");
        });

        mockMvc.perform(post("/api/v1/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChatRequest("Quote Colombo to Kandy 2kg", "conv-5"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("SUCCESS:530.00"));
    }
}
