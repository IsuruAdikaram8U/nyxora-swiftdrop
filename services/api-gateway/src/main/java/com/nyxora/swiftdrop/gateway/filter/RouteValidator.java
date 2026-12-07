package com.nyxora.swiftdrop.gateway.filter;

import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.function.Predicate;

/**
 * Route validator determining whether an incoming request targets a public or secured resource.
 * Secure by default: Any route not explicitly whitelisted requires authenticated Bearer tokens.
 */
@Component
public class RouteValidator {

    /**
     * Whitelist of public endpoints that bypass perimeter JWT validation.
     * Task 4.2 additions: /api/v1/parcels/quote, /api/v1/webhooks/demo-receiver.
     */
    public static final List<String> OPEN_API_ENDPOINTS = List.of(
            "/api/v1/auth/login",
            "/api/v1/auth/register",
            "/api/v1/auth/oauth/token",
            "/api/v1/auth/refresh",
            "/api/v1/auth/google",
            "/api/v1/auth/apple",
            "/api/v1/auth/facebook",
            "/api/v1/parcels/quote",
            "/api/v1/parcels/track",
            "/api/v1/parcels/proofs",
            "/api/v1/public/zones",
            "/api/v1/ai/chat",
            "/api/v1/webhooks/demo-receiver",
            "/ws-swiftdrop",
            "/api/v1/parcels/quote",
            "/api/v1/webhooks/demo-receiver",
            "/actuator/health",
            "/actuator/info",
            "/v3/api-docs",
            "/swagger-ui"
    );

    /**
     * Predicate evaluating whether an HTTP request requires authentication.
     */
    public Predicate<ServerHttpRequest> isSecured = request -> {
        String path = request.getPath().pathWithinApplication().value();
        return OPEN_API_ENDPOINTS.stream()
                .noneMatch(endpoint -> path.equals(endpoint) || path.startsWith(endpoint + "/"));
    };
}
