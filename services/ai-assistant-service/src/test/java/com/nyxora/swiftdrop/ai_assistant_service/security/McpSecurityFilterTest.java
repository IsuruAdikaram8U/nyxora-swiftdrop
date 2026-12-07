package com.nyxora.swiftdrop.ai_assistant_service.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import javax.crypto.SecretKey;
import java.io.IOException;
import java.util.Date;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class McpSecurityFilterTest {

    // 256-bit Base64-encoded secret key
    private static final String TEST_SECRET = "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";
    private McpSecurityFilter securityFilter;
    private SecretKey key;

    @BeforeEach
    void setUp() {
        securityFilter = new McpSecurityFilter(TEST_SECRET);
        key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(TEST_SECRET));
        UserContextHolder.clear();
    }

    @Test
    @DisplayName("Should bypass non-MCP endpoints without authentication")
    void shouldBypassNonMcpEndpoints() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/ai/info");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain filterChain = mock(FilterChain.class);

        securityFilter.doFilter(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        assertThat(response.getStatus()).isEqualTo(200);
    }

    @Test
    @DisplayName("Should return 401 Unauthorized when MCP endpoint is called without credentials")
    void shouldRejectUnauthenticatedMcpRequest() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain filterChain = mock(FilterChain.class);

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getContentAsString()).contains("Unauthorized MCP access");
    }

    @Test
    @DisplayName("Should return 401 Unauthorized when MCP endpoint is called with invalid JWT")
    void shouldRejectInvalidJwt() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        request.addHeader("Authorization", "Bearer invalid.jwt.token");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain filterChain = mock(FilterChain.class);

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getContentAsString()).contains("Unauthorized MCP access");
    }

    @Test
    @DisplayName("Should authenticate and populate UserContextHolder when valid JWT is provided")
    void shouldAuthenticateValidJwt() throws ServletException, IOException {
        String token = Jwts.builder()
                .subject("user-999")
                .claim("role", "CUSTOMER")
                .claim("email", "customer@swiftdrop.com")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60000))
                .signWith(key)
                .compact();

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UserIdentity> capturedIdentity = new AtomicReference<>();
        FilterChain filterChain = (req, res) -> capturedIdentity.set(UserContextHolder.getContext());

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(capturedIdentity.get()).isNotNull();
        assertThat(capturedIdentity.get().userId()).isEqualTo("user-999");
        assertThat(capturedIdentity.get().role()).isEqualTo("CUSTOMER");
        assertThat(capturedIdentity.get().email()).isEqualTo("customer@swiftdrop.com");

        // Verify context is cleared after request completes
        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("Should authenticate and populate UserContextHolder when trusted gateway headers are provided")
    void shouldAuthenticateTrustedGatewayHeaders() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp/message");
        request.addHeader("X-User-Id", "dispatcher-42");
        request.addHeader("X-User-Role", "DISPATCHER");
        request.addHeader("X-User-Email", "dispatcher@swiftdrop.com");
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UserIdentity> capturedIdentity = new AtomicReference<>();
        FilterChain filterChain = (req, res) -> capturedIdentity.set(UserContextHolder.getContext());

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(capturedIdentity.get()).isNotNull();
        assertThat(capturedIdentity.get().userId()).isEqualTo("dispatcher-42");
        assertThat(capturedIdentity.get().role()).isEqualTo("DISPATCHER");

        // Verify context is cleared
        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("Should initialize filter with non-Base64 raw secret string")
    void shouldInitializeWithNonBase64Secret() {
        McpSecurityFilter filter = new McpSecurityFilter("nonBase64KeyWithAtLeast32BytesLengthForHmacSha256!");
        assertThat(filter).isNotNull();
    }

    @Test
    @DisplayName("Should reject request when Authorization header does not start with Bearer")
    void shouldRejectNonBearerAuthHeader() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        request.addHeader("Authorization", "Basic dXNlcjpwYXNz");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain filterChain = mock(FilterChain.class);

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(401);
    }

    @Test
    @DisplayName("Should reject JWT when subject is missing or blank")
    void shouldRejectJwtWithBlankSubject() throws ServletException, IOException {
        String token = Jwts.builder()
                .subject("   ")
                .claim("role", "CUSTOMER")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60000))
                .signWith(key)
                .compact();

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain filterChain = mock(FilterChain.class);

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(401);
    }

    @Test
    @DisplayName("Should default role to USER when JWT does not specify a role")
    void shouldDefaultRoleToUserWhenJwtRoleMissing() throws ServletException, IOException {
        String token = Jwts.builder()
                .subject("user-no-role")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60000))
                .signWith(key)
                .compact();

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UserIdentity> capturedIdentity = new AtomicReference<>();
        FilterChain filterChain = (req, res) -> capturedIdentity.set(UserContextHolder.getContext());

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(capturedIdentity.get()).isNotNull();
        assertThat(capturedIdentity.get().role()).isEqualTo("USER");
        assertThat(capturedIdentity.get().email()).isNull();
    }

    @Test
    @DisplayName("Should reject gateway headers when X-User-Id is blank")
    void shouldRejectGatewayHeadersWhenUserIdBlank() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        request.addHeader("X-User-Id", "   ");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain filterChain = mock(FilterChain.class);

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(401);
    }

    @Test
    @DisplayName("Should default role to USER and accept null email for gateway headers")
    void shouldDefaultGatewayRoleToUser() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp");
        request.addHeader("X-User-Id", "gateway-user-1");
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UserIdentity> capturedIdentity = new AtomicReference<>();
        FilterChain filterChain = (req, res) -> capturedIdentity.set(UserContextHolder.getContext());

        securityFilter.doFilter(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(capturedIdentity.get()).isNotNull();
        assertThat(capturedIdentity.get().userId()).isEqualTo("gateway-user-1");
        assertThat(capturedIdentity.get().role()).isEqualTo("USER");
        assertThat(capturedIdentity.get().email()).isNull();
    }

    @Test
    @DisplayName("Should reject spoofed gateway headers on /mcp when X-Gateway-Secret is missing or wrong")
    void shouldRejectSpoofedGatewayHeadersWhenSecretConfigured() throws ServletException, IOException {
        McpSecurityFilter strictFilter = new McpSecurityFilter(TEST_SECRET, "expected-gateway-secret");

        MockHttpServletRequest missingSecretReq = new MockHttpServletRequest("POST", "/mcp");
        missingSecretReq.addHeader("X-User-Id", "spoofed-user");
        missingSecretReq.addHeader("X-User-Role", "ROLE_ADMIN");
        MockHttpServletResponse missingSecretRes = new MockHttpServletResponse();
        strictFilter.doFilter(missingSecretReq, missingSecretRes, mock(FilterChain.class));
        assertThat(missingSecretRes.getStatus()).isEqualTo(401);
        assertThat(UserContextHolder.getContext()).isNull();

        MockHttpServletRequest wrongSecretReq = new MockHttpServletRequest("POST", "/mcp");
        wrongSecretReq.addHeader("X-User-Id", "spoofed-user");
        wrongSecretReq.addHeader("X-Gateway-Secret", "wrong-secret");
        MockHttpServletResponse wrongSecretRes = new MockHttpServletResponse();
        strictFilter.doFilter(wrongSecretReq, wrongSecretRes, mock(FilterChain.class));
        assertThat(wrongSecretRes.getStatus()).isEqualTo(401);
        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("Should accept gateway headers on /mcp when valid X-Gateway-Secret is provided and clear context")
    void shouldAcceptGatewayHeadersWithValidSecretAndMerchantId() throws ServletException, IOException {
        McpSecurityFilter strictFilter = new McpSecurityFilter(TEST_SECRET, "expected-gateway-secret");

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/mcp/message");
        request.addHeader("X-User-Id", "merchant-user-1");
        request.addHeader("X-User-Role", "ROLE_MERCHANT");
        request.addHeader("X-Merchant-Id", "merchant-entity-99");
        request.addHeader("X-Gateway-Secret", "expected-gateway-secret");
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UserIdentity> captured = new AtomicReference<>();
        strictFilter.doFilter(request, response, (req, res) -> captured.set(UserContextHolder.getContext()));

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(captured.get()).isNotNull();
        assertThat(captured.get().userId()).isEqualTo("merchant-user-1");
        assertThat(captured.get().role()).isEqualTo("ROLE_MERCHANT");
        assertThat(captured.get().merchantId()).isEqualTo("merchant-entity-99");
        assertThat(UserContextHolder.getContext()).isNull();
    }
}
