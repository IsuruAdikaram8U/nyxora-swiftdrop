package com.nyxora.swiftdrop.ai_assistant_service.security;

import com.nyxora.swiftdrop.common.security.util.PiiMaskingUtil;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Shared helper for extracting verified {@link UserIdentity} from either
 * a signed JWT Bearer token or gateway-forwarded identity headers authenticated
 * with {@code X-Gateway-Secret}.
 */
final class IdentityResolverSupport {

    static final String HEADER_USER_ID = "X-User-Id";
    static final String HEADER_USER_ROLE = "X-User-Role";
    static final String HEADER_USER_EMAIL = "X-User-Email";
    static final String HEADER_MERCHANT_ID = "X-Merchant-Id";
    static final String HEADER_GATEWAY_SECRET = "X-Gateway-Secret";

    private static final Logger log = LoggerFactory.getLogger(IdentityResolverSupport.class);

    private IdentityResolverSupport() {}

    static SecretKey buildSigningKey(String jwtSecret) {
        byte[] keyBytes;
        try {
            keyBytes = Decoders.BASE64.decode(jwtSecret);
        } catch (Exception e) {
            keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        }
        return Keys.hmacShaKeyFor(keyBytes);
    }

    static byte[] toSecretBytes(String gatewaySharedSecret) {
        return gatewaySharedSecret == null
                ? new byte[0]
                : gatewaySharedSecret.trim().getBytes(StandardCharsets.UTF_8);
    }

    static UserIdentity resolveIdentity(HttpServletRequest request, SecretKey signingKey, byte[] gatewaySecretBytes) {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7).trim();
            try {
                Claims claims = Jwts.parser()
                        .verifyWith(signingKey)
                        .build()
                        .parseSignedClaims(token)
                        .getPayload();

                String userId = claims.getSubject();
                String role = claims.get("role", String.class);
                String email = claims.get("email", String.class);
                String merchantId = claims.get("merchantId", String.class);

                if (userId != null && !userId.isBlank()) {
                    return new UserIdentity(
                            userId.trim(),
                            role != null && !role.isBlank() ? role.trim() : "USER",
                            email != null && !email.isBlank() ? email.trim() : null,
                            merchantId != null && !merchantId.isBlank() ? merchantId.trim() : null
                    );
                }
            } catch (JwtException ex) {
                log.warn("Invalid JWT presented: {}", PiiMaskingUtil.maskText(ex.getMessage()));
                return null;
            }
        }

        String gatewayUserId = request.getHeader(HEADER_USER_ID);
        if (gatewayUserId != null && !gatewayUserId.isBlank()) {
            if (!isFromTrustedGateway(request, gatewaySecretBytes)) {
                log.warn("Ignoring identity headers without a valid gateway secret: {} {}",
                        request.getMethod(), request.getRequestURI());
                return null;
            }
            String gatewayRole = request.getHeader(HEADER_USER_ROLE);
            String gatewayEmail = request.getHeader(HEADER_USER_EMAIL);
            String gatewayMerchantId = request.getHeader(HEADER_MERCHANT_ID);
            return new UserIdentity(
                    gatewayUserId.trim(),
                    gatewayRole != null && !gatewayRole.isBlank() ? gatewayRole.trim() : "USER",
                    gatewayEmail != null && !gatewayEmail.isBlank() ? gatewayEmail.trim() : null,
                    gatewayMerchantId != null && !gatewayMerchantId.isBlank() ? gatewayMerchantId.trim() : null
            );
        }

        return null;
    }

    static boolean isFromTrustedGateway(HttpServletRequest request, byte[] gatewaySecretBytes) {
        if (gatewaySecretBytes.length == 0) {
            return true;
        }
        String provided = request.getHeader(HEADER_GATEWAY_SECRET);
        return provided != null
                && MessageDigest.isEqual(gatewaySecretBytes, provided.trim().getBytes(StandardCharsets.UTF_8));
    }
}
