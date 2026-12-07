package com.nyxora.swiftdrop.ai_assistant_service.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import javax.crypto.SecretKey;
import java.io.IOException;
import java.util.Date;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class AiRestSecurityFilterTest {

    private static final String TEST_SECRET = "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";
    private static final String GATEWAY_SECRET = "test-gateway-secret-123";

    private AiRestSecurityFilter filter;
    private SecretKey signingKey;

    @BeforeEach
    void setUp() {
        filter = new AiRestSecurityFilter(TEST_SECRET, GATEWAY_SECRET);
        signingKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(TEST_SECRET));
        UserContextHolder.clear();
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    @Test
    @DisplayName("Should bypass /api/v1/ai/info without modifying UserContextHolder")
    void shouldBypassAiInfoEndpoint() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/ai/info");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("Should populate UserContextHolder for /api/v1/ai/chat with valid gateway secret and clear in finally")
    void shouldPopulateAndClearForTrustedGatewayHeaders() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/ai/chat");
        request.addHeader("X-User-Id", "customer-a");
        request.addHeader("X-User-Role", "ROLE_CUSTOMER");
        request.addHeader("X-User-Email", "a@swiftdrop.lk");
        request.addHeader("X-Gateway-Secret", GATEWAY_SECRET);
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UserIdentity> captured = new AtomicReference<>();
        filter.doFilter(request, response, (req, res) -> captured.set(UserContextHolder.getContext()));

        assertThat(captured.get()).isNotNull();
        assertThat(captured.get().userId()).isEqualTo("customer-a");
        assertThat(captured.get().role()).isEqualTo("ROLE_CUSTOMER");
        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("Should ignore spoofed X-User-Id on /api/v1/ai/chat when X-Gateway-Secret is missing or invalid")
    void shouldIgnoreSpoofedGatewayHeaders() throws ServletException, IOException {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/ai/chat");
        request.addHeader("X-User-Id", "victim-user");
        request.addHeader("X-User-Role", "ROLE_ADMIN");
        request.addHeader("X-Gateway-Secret", "wrong-secret");
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UserIdentity> captured = new AtomicReference<>();
        filter.doFilter(request, response, (req, res) -> captured.set(UserContextHolder.getContext()));

        assertThat(captured.get()).isNull();
        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("Should populate UserContextHolder from valid Bearer JWT and clear even if downstream throws")
    void shouldPopulateFromJwtAndClearOnException() {
        String jwt = Jwts.builder()
                .subject("merchant-user-1")
                .claim("role", "ROLE_MERCHANT")
                .claim("email", "merchant@swiftdrop.lk")
                .claim("merchantId", "merchant-uuid-1")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60000))
                .signWith(signingKey)
                .compact();

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/ai/chat");
        request.addHeader("Authorization", "Bearer " + jwt);
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertThatThrownBy(() -> filter.doFilter(request, response, (req, res) -> {
            UserIdentity inside = UserContextHolder.getContext();
            assertThat(inside).isNotNull();
            assertThat(inside.userId()).isEqualTo("merchant-user-1");
            assertThat(inside.merchantId()).isEqualTo("merchant-uuid-1");
            throw new RuntimeException("Simulated downstream error");
        })).isInstanceOf(RuntimeException.class);

        assertThat(UserContextHolder.getContext()).isNull();
    }

    @Test
    @DisplayName("Concurrent requests should never leak or share UserIdentity across threads")
    void concurrentRequestsShouldIsolateUserIdentities() throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch bothInsideFilter = new CountDownLatch(2);
        CountDownLatch releaseThreads = new CountDownLatch(1);

        try {
            Future<UserIdentity> futureA = executor.submit(() -> {
                MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/ai/chat");
                req.addHeader("X-User-Id", "customer-A");
                req.addHeader("X-User-Role", "ROLE_CUSTOMER");
                req.addHeader("X-Gateway-Secret", GATEWAY_SECRET);

                AtomicReference<UserIdentity> seen = new AtomicReference<>();
                filter.doFilter(req, new MockHttpServletResponse(), (r, s) -> {
                    bothInsideFilter.countDown();
                    try {
                        releaseThreads.await(5, TimeUnit.SECONDS);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                    seen.set(UserContextHolder.getContext());
                });
                assertThat(UserContextHolder.getContext()).isNull();
                return seen.get();
            });

            Future<UserIdentity> futureB = executor.submit(() -> {
                MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/ai/chat");
                req.addHeader("X-User-Id", "customer-B");
                req.addHeader("X-User-Role", "ROLE_CUSTOMER");
                req.addHeader("X-Gateway-Secret", GATEWAY_SECRET);

                AtomicReference<UserIdentity> seen = new AtomicReference<>();
                filter.doFilter(req, new MockHttpServletResponse(), (r, s) -> {
                    bothInsideFilter.countDown();
                    try {
                        releaseThreads.await(5, TimeUnit.SECONDS);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                    seen.set(UserContextHolder.getContext());
                });
                assertThat(UserContextHolder.getContext()).isNull();
                return seen.get();
            });

            assertThat(bothInsideFilter.await(5, TimeUnit.SECONDS)).isTrue();
            releaseThreads.countDown();

            UserIdentity idA = futureA.get(5, TimeUnit.SECONDS);
            UserIdentity idB = futureB.get(5, TimeUnit.SECONDS);

            assertThat(idA.userId()).isEqualTo("customer-A");
            assertThat(idB.userId()).isEqualTo("customer-B");
        } finally {
            executor.shutdownNow();
        }
    }
}
