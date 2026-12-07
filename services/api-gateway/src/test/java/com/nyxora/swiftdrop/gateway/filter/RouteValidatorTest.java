package com.nyxora.swiftdrop.gateway.filter;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("RouteValidator Unit Tests")
class RouteValidatorTest {

    private RouteValidator routeValidator;

    @BeforeEach
    void setUp() {
        routeValidator = new RouteValidator();
    }

    @Test
    @DisplayName("Public auth endpoints are recognized as not secured")
    void openEndpoints_ReturnNotSecured() {
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/auth/login").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/register/customer").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/register/merchant").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/register/courier").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/refresh").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/google").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/apple").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/facebook").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/parcels/quote").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/parcels/track/SD-20261101-0001").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/public/zones").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/public/zones?search=Colombo").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/webhooks/demo-receiver").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/actuator/health").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/actuator/info").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/v3/api-docs").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/swagger-ui/index.html").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/ws-swiftdrop").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/ws-swiftdrop/info").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.get("/ws-swiftdrop/websocket").build()));
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/ai/chat").build()));
    }

    @Test
    @DisplayName("Protected endpoints require authentication")
    void protectedEndpoints_ReturnSecured() {
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/auth/me").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/logout").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/parcels/book").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/parcels").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/couriers/available").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/admin/users").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.get("/api/v1/notifications").build()));
    }

    // ─── Task 4.2: Public Whitelist Additions ─────────────────────────────────

    @Test
    @DisplayName("Task 4.2: /api/v1/parcels/quote is recognized as public (not secured)")
    void parcelsQuote_ReturnsNotSecured() {
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/parcels/quote").build()));
    }

    @Test
    @DisplayName("Task 4.2: /api/v1/webhooks/demo-receiver is recognized as public (not secured)")
    void webhooksDemoReceiver_ReturnsNotSecured() {
        assertFalse(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/webhooks/demo-receiver").build()));
    }

    @Test
    @DisplayName("Task 4.2: /api/v1/webhooks/other is secured (only demo-receiver is whitelisted)")
    void otherWebhooks_ReturnSecured() {
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/webhooks/merchant-payload").build()));
    }

    @Test
    @DisplayName("Paths that only share a public endpoint prefix remain secured")
    void lookalikePublicEndpointPrefixes_ReturnSecured() {
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/auth/login-callback").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/parcels/quote-preview").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.get("/actuator/healthcheck").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/ai/generate").build()));
        assertTrue(routeValidator.isSecured.test(MockServerHttpRequest.post("/api/v1/ai/chat-admin").build()));
    }
}
