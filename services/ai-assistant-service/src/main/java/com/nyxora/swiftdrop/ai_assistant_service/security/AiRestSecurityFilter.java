package com.nyxora.swiftdrop.ai_assistant_service.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.crypto.SecretKey;
import java.io.IOException;

/**
 * Establishes request-scoped {@link UserContextHolder} for AI REST endpoints (/api/v1/ai/**)
 * using verified JWTs or gateway-secret-authenticated identity headers, and clears
 * the thread-local context unconditionally on completion.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 11)
public class AiRestSecurityFilter extends OncePerRequestFilter {

    private final SecretKey signingKey;
    private final byte[] gatewaySecretBytes;

    @Autowired
    public AiRestSecurityFilter(
            @Value("${jwt.secret:defaultSecretKeyForTestingAndLocalDevelopmentOnly1234567890!}") String jwtSecret,
            @Value("${app.security.gateway-shared-secret:}") String gatewaySharedSecret) {
        this.signingKey = IdentityResolverSupport.buildSigningKey(jwtSecret);
        this.gatewaySecretBytes = IdentityResolverSupport.toSecretBytes(gatewaySharedSecret);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !path.startsWith("/api/v1/ai/") || "/api/v1/ai/info".equals(path);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        try {
            UserIdentity identity = IdentityResolverSupport.resolveIdentity(request, signingKey, gatewaySecretBytes);
            if (identity != null) {
                UserContextHolder.setContext(identity);
            }
            filterChain.doFilter(request, response);
        } finally {
            UserContextHolder.clear();
        }
    }
}
