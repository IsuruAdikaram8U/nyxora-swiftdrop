package com.nyxora.swiftdrop.notification.dispatcher.sms;

/**
 * Strategy interface for outbound SMS notification delivery.
 *
 * Implementations are selected at runtime via {@code app.notification.sms.provider}:
 * - {@code mock} (default): {@link MockSmsSender} for local development and CI tests.
 * - {@code textlk}: {@link TextLkSmsSender} for real SMS delivery via Text.lk API v3.
 */
public interface SmsSender {

    /**
     * Dispatches an SMS message to the specified recipient phone number.
     *
     * @param recipientPhone The recipient's phone number (e.g., +94771234567 or 0771234567)
     * @param message        The plain-text SMS body
     * @return true if the SMS was accepted/dispatched successfully; false otherwise
     */
    boolean sendSms(String recipientPhone, String message);
}

