package com.nyxora.swiftdrop.ai_assistant_service.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.crypto.SecretKey;
import java.io.IOException;

/**
 * Perimeter security filter enforcing client authentication on MCP endpoints (/mcp/**).
 * Validates cryptographic JWT tokens or gateway-secret-verified identity headers,
 * populating {@link UserContextHolder} and rejecting untrusted callers.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class McpSecurityFilter extends OncePerRequestFilter {

    private static final Logger log =
            LoggerFactory.getLogger(McpSecurityFilter.class);

    private final SecretKey signingKey;
    private final byte[] gatewaySecretBytes;

    public McpSecurityFilter(String jwtSecret) {
        this(jwtSecret, "");
    }

    @Autowired
    public McpSecurityFilter(
            @Value("${jwt.secret:defaultSecretKeyForTestingAndLocalDevelopmentOnly1234567890!}") String jwtSecret,
            @Value("${app.security.gateway-shared-secret:}") String gatewaySharedSecret) {
        this.signingKey = IdentityResolverSupport.buildSigningKey(jwtSecret);
        this.gatewaySecretBytes = IdentityResolverSupport.toSecretBytes(gatewaySharedSecret);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        // Only enforce authentication on MCP endpoints
        return !path.startsWith("/mcp");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        try {
            UserIdentity identity = IdentityResolverSupport.resolveIdentity(request, signingKey, gatewaySecretBytes);

            if (identity == null) {
                log.warn("Unauthorized access attempt to MCP endpoint: {}", request.getRequestURI());
                sendUnauthorizedError(response, "Unauthorized MCP access. Valid token or trusted identity required.");
                return;
            }

            UserContextHolder.setContext(identity);
            filterChain.doFilter(request, response);

        } finally {
            UserContextHolder.clear();
        }
    }

    private void sendUnauthorizedError(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write("{\"error\": \"" + message + "\"}");
    }
}

