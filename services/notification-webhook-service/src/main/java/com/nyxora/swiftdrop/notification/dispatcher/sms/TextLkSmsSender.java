package com.nyxora.swiftdrop.notification.dispatcher.sms;

import com.nyxora.swiftdrop.common.security.util.PiiMaskingUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

/**
 * Production SMS dispatcher backed by the Text.lk SMS API v3.
 *
 * Activated when {@code app.notification.sms.provider=textlk}.
 * - Authenticates with an OAuth 2.0 Bearer token ({@code app.notification.sms.textlk.api-token}).
 * - Normalizes Sri Lankan local numbers (e.g., 0771234567) and E.164 numbers (+94771234567)
 *   into Text.lk's expected digit-only international format (94771234567).
 * - Masks recipient phone numbers and sanitized error text in all logs via {@link PiiMaskingUtil}.
 * - Isolates transport/API exceptions so SMS outages never fail RabbitMQ event consumption.
 */
@Service
@ConditionalOnProperty(name = "app.notification.sms.provider", havingValue = "textlk")
@Slf4j
public class TextLkSmsSender implements SmsSender {

    private static final String DEFAULT_API_URL = "https://app.text.lk/api/v3/sms/send";
    private static final String DEFAULT_SENDER_ID = "TextLKDemo";

    private final RestClient restClient;
    private final String apiUrl;
    private final String apiToken;
    private final String senderId;

    public TextLkSmsSender(
            RestClient.Builder restClientBuilder,
            @Value("${app.notification.sms.textlk.api-url:" + DEFAULT_API_URL + "}") String apiUrl,
            @Value("${app.notification.sms.textlk.api-token:}") String apiToken,
            @Value("${app.notification.sms.textlk.sender-id:" + DEFAULT_SENDER_ID + "}") String senderId) {
        this.restClient = restClientBuilder.build();
        this.apiUrl = (apiUrl == null || apiUrl.isBlank()) ? DEFAULT_API_URL : apiUrl.trim();
        this.apiToken = apiToken == null ? "" : apiToken.trim();
        this.senderId = (senderId == null || senderId.isBlank()) ? DEFAULT_SENDER_ID : senderId.trim();
    }

    @Override
    public boolean sendSms(String recipientPhone, String message) {
        if (apiToken.isBlank()) {
            log.warn("[TEXT.LK SMS] Cannot dispatch SMS: TEXTLK_API_TOKEN is not configured.");
            return false;
        }

        if (recipientPhone == null || recipientPhone.isBlank()) {
            log.warn("[TEXT.LK SMS] Cannot dispatch SMS: recipientPhone is null or empty.");
            return false;
        }

        String maskedPhone = PiiMaskingUtil.maskPhoneNumber(recipientPhone);

        if (message == null || message.isBlank()) {
            log.warn("[TEXT.LK SMS] Cannot dispatch SMS: message content is null or empty for recipient={}",
                    maskedPhone);
            return false;
        }

        String normalizedRecipient = normalizeRecipient(recipientPhone);
        if (normalizedRecipient == null) {
            log.warn("[TEXT.LK SMS] Cannot dispatch SMS: invalid phone number format for recipient={}",
                    maskedPhone);
            return false;
        }

        Map<String, String> payload = Map.of(
                "recipient", normalizedRecipient,
                "sender_id", senderId,
                "type", "plain",
                "message", message
        );

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> responseBody = restClient.post()
                    .uri(apiUrl)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + apiToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(Map.class);

            if (responseBody != null && "error".equalsIgnoreCase(String.valueOf(responseBody.get("status")))) {
                log.error("[TEXT.LK SMS] Provider rejected SMS for recipient={}: {}",
                        maskedPhone,
                        PiiMaskingUtil.maskText(String.valueOf(responseBody.get("message"))));
                return false;
            }

            log.info("[TEXT.LK SMS] Message dispatched successfully: recipient={}, senderId='{}', length={} chars",
                    maskedPhone,
                    senderId,
                    message.length());
            return true;
        } catch (Exception ex) {
            log.error("[TEXT.LK SMS] Failed to dispatch SMS to recipient={}: {}",
                    maskedPhone,
                    PiiMaskingUtil.maskText(ex.getMessage()));
            return false;
        }
    }

    /**
     * Normalizes Sri Lankan local numbers (07XXXXXXXX) and E.164 numbers (+947XXXXXXXX)
     * into Text.lk's expected digits-only international format (947XXXXXXXX).
     */
    static String normalizeRecipient(String rawPhone) {
        String cleaned = rawPhone.replaceAll("[\\s\\-()]", "");
        if (cleaned.startsWith("+")) {
            cleaned = cleaned.substring(1);
        } else if (cleaned.startsWith("0") && cleaned.length() == 10) {
            cleaned = "94" + cleaned.substring(1);
        }

        return cleaned.matches("\\d{9,15}") ? cleaned : null;
    }
}

