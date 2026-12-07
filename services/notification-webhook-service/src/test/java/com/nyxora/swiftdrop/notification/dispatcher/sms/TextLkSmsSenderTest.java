package com.nyxora.swiftdrop.notification.dispatcher.sms;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TextLkSmsSenderTest {

    private static final String API_URL = "https://app.text.lk/api/v3/sms/send";
    private static final String API_TOKEN = "test-textlk-token";
    private static final String SENDER_ID = "SwiftDrop";

    private MockRestServiceServer mockServer;
    private TextLkSmsSender smsSender;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        mockServer = MockRestServiceServer.bindTo(builder).build();
        smsSender = new TextLkSmsSender(builder, API_URL, API_TOKEN, SENDER_ID);
    }

    @Test
    @DisplayName("Should dispatch SMS via Text.lk API v3 with Bearer token and normalized E.164 recipient")
    void shouldDispatchSmsSuccessfullyWithE164Number() {
        mockServer.expect(requestTo(API_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer " + API_TOKEN))
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.recipient").value("94771234567"))
                .andExpect(jsonPath("$.sender_id").value(SENDER_ID))
                .andExpect(jsonPath("$.type").value("plain"))
                .andExpect(jsonPath("$.message").value("Your parcel SWIFT-001 is out for delivery."))
                .andRespond(withSuccess("{\"status\":\"success\",\"data\":{\"uid\":\"sms-123\"}}", MediaType.APPLICATION_JSON));

        boolean result = smsSender.sendSms("+94 77-123-4567", "Your parcel SWIFT-001 is out for delivery.");

        assertTrue(result);
        mockServer.verify();
    }

    @Test
    @DisplayName("Should normalize Sri Lankan local 07XXXXXXXX format to 947XXXXXXXX")
    void shouldNormalizeSriLankanLocalNumber() {
        mockServer.expect(requestTo(API_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.recipient").value("94771234567"))
                .andRespond(withSuccess("{\"status\":\"success\"}", MediaType.APPLICATION_JSON));

        boolean result = smsSender.sendSms("0771234567", "Parcel delivered!");

        assertTrue(result);
        mockServer.verify();
    }

    @Test
    @DisplayName("Should succeed when Text.lk returns HTTP 200 with empty body")
    void shouldSucceedOnEmptySuccessBody() {
        mockServer.expect(requestTo(API_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess());

        boolean result = smsSender.sendSms("94771234567", "Parcel delivered!");

        assertTrue(result);
        mockServer.verify();
    }

    @Test
    @DisplayName("Should return false when Text.lk responds with status=error JSON payload")
    void shouldReturnFalseWhenProviderReturnsErrorStatus() {
        mockServer.expect(requestTo(API_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"error\",\"message\":\"Invalid sender ID\"}", MediaType.APPLICATION_JSON));

        boolean result = smsSender.sendSms("+94771234567", "Test SMS");

        assertFalse(result);
        mockServer.verify();
    }

    @Test
    @DisplayName("Should catch HTTP errors cleanly and return false")
    void shouldReturnFalseOnHttpFailure() {
        mockServer.expect(requestTo(API_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        boolean result = smsSender.sendSms("+94771234567", "Test SMS");

        assertFalse(result);
        mockServer.verify();
    }

    @Test
    @DisplayName("Should fallback to default API URL and sender ID when blank or null")
    void shouldUseDefaultsWhenUrlAndSenderIdBlankOrNull() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        TextLkSmsSender defaultSender = new TextLkSmsSender(builder, "   ", API_TOKEN, null);

        server.expect(requestTo(API_URL))
                .andExpect(jsonPath("$.sender_id").value("TextLKDemo"))
                .andRespond(withSuccess("{\"status\":\"success\"}", MediaType.APPLICATION_JSON));

        assertTrue(defaultSender.sendSms("+94771234567", "Default test"));
        server.verify();

        RestClient.Builder builder2 = RestClient.builder();
        MockRestServiceServer server2 = MockRestServiceServer.bindTo(builder2).build();
        TextLkSmsSender nullUrlSender = new TextLkSmsSender(builder2, null, API_TOKEN, "  ");

        server2.expect(requestTo(API_URL))
                .andExpect(jsonPath("$.sender_id").value("TextLKDemo"))
                .andRespond(withSuccess("{\"status\":\"success\"}", MediaType.APPLICATION_JSON));

        assertTrue(nullUrlSender.sendSms("+94771234567", "Default test 2"));
        server2.verify();
    }

    @Test
    @DisplayName("Should return false without HTTP call when API token is missing or blank")
    void shouldReturnFalseWhenApiTokenMissing() {
        TextLkSmsSender noTokenSender = new TextLkSmsSender(RestClient.builder(), API_URL, null, SENDER_ID);
        TextLkSmsSender blankTokenSender = new TextLkSmsSender(RestClient.builder(), API_URL, "   ", SENDER_ID);

        assertFalse(noTokenSender.sendSms("+94771234567", "Hello"));
        assertFalse(blankTokenSender.sendSms("+94771234567", "Hello"));
    }

    @Test
    @DisplayName("Should return false without HTTP call when recipient phone or message is null/blank/invalid")
    void shouldValidateRecipientAndMessageDefensively() {
        assertFalse(smsSender.sendSms(null, "Hello"));
        assertFalse(smsSender.sendSms("   ", "Hello"));
        assertFalse(smsSender.sendSms("+94771234567", null));
        assertFalse(smsSender.sendSms("+94771234567", "   "));
        assertFalse(smsSender.sendSms("invalid-phone", "Hello"));
        assertFalse(smsSender.sendSms("01234", "Hello"));
    }

    @Test
    @DisplayName("Should normalize phone formats accurately")
    void shouldNormalizeRecipientFormats() {
        assertEquals("94771234567", TextLkSmsSender.normalizeRecipient("+94 77 123 4567"));
        assertEquals("94771234567", TextLkSmsSender.normalizeRecipient("077-123-4567"));
        assertEquals("07712345678", TextLkSmsSender.normalizeRecipient("07712345678"));
        assertNull(TextLkSmsSender.normalizeRecipient("abc"));
    }
}

