# SwiftDrop Enterprise Logistics Platform (`nyxora-swiftdrop`)

[![CI Pipeline](https://github.com/Nyxora10/nyxora-swiftdrop/actions/workflows/ci.yml/badge.svg)](https://github.com/Nyxora10/nyxora-swiftdrop/actions/workflows/ci.yml)
[![Java](https://img.shields.io/badge/Java-21%20LTS-blue.svg)](https://adoptium.net/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.3%20%2F%203.4-brightgreen.svg)](https://spring.io/projects/spring-boot)
[![Spring AI](https://img.shields.io/badge/Spring%20AI-1.1%20%2B%20MCP-6db33f.svg)](https://spring.io/projects/spring-ai)
[![Next.js](https://img.shields.io/badge/Next.js-16%20%28React%2019%29-black.svg)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791.svg)](https://www.postgresql.org/)
[![RabbitMQ](https://img.shields.io/badge/RabbitMQ-3.11-ff6600.svg)](https://www.rabbitmq.com/)
[![JaCoCo](https://img.shields.io/badge/Coverage-%E2%89%A5%2080%25%20Line%20%26%20Branch-success.svg)](.github/workflows/ci.yml)

**SwiftDrop** is a cloud-native, event-driven parcel delivery and courier logistics platform engineered for island-wide operations across all **25 districts of Sri Lanka**. Built on a decoupled Spring Boot microservices architecture with a Next.js 16 multi-role web portal, perimeter API Gateway security, real-time STOMP/WebSocket tracking, asynchronous RabbitMQ notifications & signed B2B webhooks, OpenPDF + ZXing waybill generation, AWS S3 delivery proof storage, and a Spring AI + Google Gemini assistant with Model Context Protocol (MCP) server support.

- **Live Deployment:** [https://swiftdrop-nyxora.duckdns.org](https://swiftdrop-nyxora.duckdns.org)

---

## System Architecture

SwiftDrop runs **8 containerized services** on an isolated bridge network (`swiftdrop-net`), enforcing the **Database-per-Service** pattern (`auth_db`, `parcel_db`, `notification_db`) behind a single Spring Cloud Gateway entry point:

```mermaid
flowchart TB
    Client["Web / PWA Client<br/>Next.js 16 + React 19 (:3000)"]
    MCPClient["External AI / MCP Clients<br/>(Streamable HTTP /mcp)"]

    Gateway["API Gateway (:8080)<br/>Spring Cloud Gateway 4<br/>Stateless JWT Filter • RBAC • Identity Header Injection • WS Proxy"]

    Auth["auth-service (:8081)<br/>Multi-Role Auth • OAuth 2.0 (Google/Apple/FB)<br/>Rotating Refresh Tokens • Merchant M2M OAuth • Admin Review"]
    Parcel["parcel-service (:8082)<br/>Booking • Dynamic Pricing Strategy Engine • 8-State Lifecycle<br/>SKIP LOCKED Dispatch • OpenPDF/ZXing Waybill • STOMP WebSockets"]
    Notif["notification-webhook-service (:8083)<br/>RabbitMQ Event Consumer • SMTP Email • Text.lk SMS<br/>HMAC-SHA256 Signed B2B Webhooks + Audit Logs"]
    AI["ai-assistant-service (:8084)<br/>Spring AI + Google Gemini • Chat Memory<br/>Live Tracking & Rate Quote Tools • MCP Server"]

    SecCommon["shared/security-common<br/>PII Masking & Sanitization (PiiMaskingUtil)"]

    PG[("PostgreSQL 15 (:5433 -> 5432)<br/>auth_db | parcel_db | notification_db")]
    RMQ(("RabbitMQ 3.11 (:5672 / UI :15672)<br/>Async Domain Event Broker"))
    S3[("Delivery Proof Storage<br/>Local Volume or AWS S3")]

    Client -- "REST HTTPS + SockJS/STOMP" --> Gateway
    MCPClient -. "Bearer JWT" .-> AI

    Gateway --> Auth
    Gateway --> Parcel
    Gateway --> Notif
    Gateway --> AI

    Auth --> PG
    Parcel --> PG
    Notif --> PG

    Parcel -- "parcel.created & status events" --> RMQ
    RMQ -- "Async consumption" --> Notif
    Notif -- "Internal API Key lookup" --> Auth
    AI -- "Live tool calls (/quote, /track, /zones)" --> Parcel
    Parcel --> S3

    Auth & Parcel & Notif & AI -.-> SecCommon
```

---

## Key Platform Capabilities

### 1. Multi-Role Web Application (`frontend` — Port `3000`)
Built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, and **Tailwind CSS v4** with Edge Middleware route protection and PWA manifest support:
- **Public Portal (`/`, `/track`, `/track/[trackingNumber]`):** Instant tracking lookup without login, live STOMP WebSocket milestone updates, PII-masked recipient details, and floating AI Delivery Assistant widget.
- **Customer Portal (`/customer/book`, `/customer/history`, `/customer/track`):**
  - **4-Step Self-Service Booking Wizard:** District hub lookup, strict real-time Sri Lankan telecom/address validation with inline + toast feedback, parcel weight/size/tier configuration (`STANDARD` vs `EXPRESS`), live itemized tariff quote, and instant confirmation waybill.
  - **Order History & Self-Service Controls:** Debounced server-side search, status tabs, paginated history, 2-step unassigned `CREATED` booking cancellation, authenticated delivery proof photo/signature viewer with lightbox, and official PDF waybill download.
- **Merchant B2B Portal (`/merchant/*`):** KPI order summary counters, single & CSV bulk shipment creation with 15% corporate discount pricing, OAuth 2.0 `client_credentials` secret rotation, HMAC-SHA256 webhook configuration, and webhook delivery audit logs.
- **Courier Portal (`/courier/*`):** Installable Courier PWA (`manifest.json`, `/sw.js`, one-tap install banner), on-duty shift availability toggle, stage-tabbed assigned runsheet with multi-field search, guarded state-machine status updates (`PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `FAILED` with up to 3 retry attempts → `RETURNED_TO_SENDER`), mandatory dual delivery proof (camera/file photo + HTML5 Canvas recipient signature via AWS S3 pre-signed URLs with local fallback), and a Delivery History audit log with proof verification lightbox.
- **Admin Operations Portal (`/admin/*`):** Partner onboarding review (`Approve` / `Reject` / `Suspend` with audit reasons), 25-district delivery zone & dynamic pricing matrix administration, and unassigned parcel dispatch queue.

### 2. Perimeter API Gateway (`services/api-gateway` — Port `8080`)
- **Centralized JWT Verification:** Validates `HS256` Bearer tokens at the network edge (`AuthenticationFilter`) and enforces route-level RBAC (`RoleAuthorizationFilter`).
- **Trusted Identity Propagation:** Strips client-spoofed headers and injects verified `X-User-Id`, `X-User-Email`, `X-User-Role`, `X-Merchant-Id`, and `X-Gateway-Secret` headers downstream.
- **WebSocket & SockJS Reverse Proxy:** Tunnels `/ws-swiftdrop/**` connections directly to `parcel-service` for live parcel tracking streams.

### 3. Identity & Access Service (`services/auth-service` — Port `8081`)
- **Multi-Role Onboarding & Strict Validation:** Instant `ACTIVE` retail customer registration, plus `PENDING_APPROVAL` workflows for corporate Merchants (business registration verification) and Couriers (vehicle type & license plate verification).
- **Social OAuth 2.0 / OIDC Login:** Cryptographic verification for **Google OAuth 2.0**, **Apple Sign In** (live RSA JWKS), and **Facebook Login** (HMAC `appsecret_proof`) with sandbox mock support for local/CI testing.
- **Merchant M2M OAuth 2.0:** `client_credentials` token issuance for automated B2B merchant ERP integrations, plus HMAC webhook secret rotation.
- **Theft-Resistant Session Lifecycle:** 15-minute stateless JWT access tokens paired with 7-day **SHA-256 hashed, single-use rotating refresh tokens** (`refresh_tokens` table) featuring automatic token-family revocation on replay detection.

### 4. Parcel, Pricing, Dispatch & Waybill Service (`services/parcel-service` — Port `8082`)
- **GoF Strategy Pattern Pricing Engine:** Calculates transparent itemized LKR quotes (`baseFee`, `weightCharge`, `sizeMultiplier`, `zoneSurcharge`, `expressSurcharge`, `discountAmount`) across `StandardZonePricingStrategy`, `ExpressSameDayPricingStrategy`, and `MerchantDiscountPricingStrategy`.
- **Collision-Free Linear Tracking IDs:** Generates unambiguous Base-32 tracking numbers (`SD-YYYYMMDD-XXXXXX`) backed by database uniqueness verification.
- **Official PDF Waybill Generator:** Streams branded A4 digital receipts built with **OpenPDF** and **Google ZXing**, embedding both a scannable **Code-128 linear barcode** and a **QR code** deep-linked to live public tracking.
- **8-State Parcel Lifecycle State Machine:** Enforces legal transitions across `CREATED` → `ASSIGNED` → `PICKED_UP` → `IN_TRANSIT` → `OUT_FOR_DELIVERY` → `DELIVERED` / `FAILED` → `RETURNED_TO_ORIGIN` with immutable `parcel_status_history` audit records.
- **Concurrency-Safe Courier Dispatch:** Uses PostgreSQL pessimistic row locking (`SELECT ... FOR UPDATE SKIP LOCKED`) to prevent double-assignment under concurrent dispatch load.
- **Pluggable Proof Storage & IDOR Protection:** Stores courier handover photos locally or in **AWS S3**, served only after strict sender / owning-merchant / admin ownership verification.
- **Post-Commit Real-Time WebSockets:** `ParcelStatusEventListener` broadcasts live tracking updates to `/topic/parcels/{trackingNumber}` over STOMP only after database transactions commit.

### 5. Event-Driven Notification & Webhook Service (`services/notification-webhook-service` — Port `8083`)
- **Asynchronous RabbitMQ Consumer:** Subscribes to `swiftdrop.events.topic` / `parcel.events` exchanges so booking and courier API latencies stay completely decoupled from external messaging providers.
- **Multi-Channel Alerts:** Sends HTML/text **Emails (SMTP)** and Sri Lankan **SMS notifications** (**Text.lk API v3** or local mock mode).
- **Signed Outbound B2B Webhooks:** Delivers real-time JSON status payloads to registered merchant endpoints signed with **HMAC-SHA256 (`X-SwiftDrop-Signature`)**, backed by retry handling and persisted `webhook_delivery_logs`.

### 6. AI Logistics Assistant & MCP Server (`services/ai-assistant-service` — Port `8084`)
- **Spring AI + Google Gemini Integration:** Stateful conversational assistant (`MessageChatMemoryAdvisor`) grounded with live `@Tool` execution—never hallucinating prices or parcel statuses.
- **Live Domain Tools with Privacy Minimization:**
  - `get_parcel_tracking`: Queries live parcel milestones while stripping recipient names, phone numbers, and street addresses and sanitizing free-text notes via `PiiMaskingUtil` before model inference.
  - `calculate_rate_quote`: Resolves natural-language Sri Lankan city/district names into verified delivery zones (handling multi-zone disambiguation) and enforces RBAC on corporate `MERCHANT` quotes.
- **Model Context Protocol (MCP) Server:** Exposes SwiftDrop's tools over Streamable HTTP (`/mcp/**`), protected by `McpSecurityFilter` JWT verification for external AI agents and partner assistants.

---

## Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16.4, React 19.3, TypeScript 5, Tailwind CSS v4 | App Router multi-role UI, Edge Middleware, SockJS + STOMP client |
| **Backend Runtime** | Java 21 LTS (Eclipse Temurin), Spring Boot 3.3 / 3.4 | Core microservices runtime, Jakarta Bean Validation, RFC 7807 errors |
| **API Gateway** | Spring Cloud Gateway 4 (Reactive Netty) | Edge JWT auth, RBAC filtering, CORS deduping, WebSocket routing |
| **AI & Agent Protocol** | Spring AI 1.1.8, Google Gemini, Spring AI MCP Server | Tool-augmented chat assistant & Streamable HTTP MCP server |
| **Security** | Spring Security 6, JJWT 0.12.6, OAuth 2.0 / OIDC | Stateless JWTs, rotating SHA-256 refresh tokens, Google/Apple/FB login |
| **Data & Messaging** | PostgreSQL 15, Spring Data JPA (Hibernate 6), RabbitMQ 3.11 | Isolated logical databases (`auth_db`, `parcel_db`, `notification_db`) & AMQP |
| **Documents & Storage** | OpenPDF 2.0.3, Google ZXing 3.5.3, AWS SDK v2 (S3) | Code-128 / QR PDF waybill receipts & cloud delivery proof storage |
| **Testing & Quality** | JUnit 5, MockMvc, H2, JaCoCo 0.8.12, Vitest, Postman/Newman | ≥ 80% line & branch coverage gate + 30 E2E API regression tests |
| **DevOps & Cloud** | Docker Compose, GitHub Actions, Kubernetes, Helm, Caddy | Local & prod containers, 3-stage CI, K8s HPA/Ingress manifests |

---

## Repository Structure

```text
nyxora-swiftdrop/
├── .github/
│   ├── CODEOWNERS                      # Mandatory PR review ownership rules
│   └── workflows/
│       └── ci.yml                      # 3-stage GitHub Actions CI pipeline
├── charts/
│   └── swiftdrop/                      # Helm chart (dev/prod values, HPA, Ingress)
├── deploy/
│   └── Caddyfile                       # Production reverse proxy & automatic HTTPS config
├── docker/
│   └── postgres/
│       ├── init-multi-db.sql           # Initializes auth_db, parcel_db, notification_db
│       ├── seed-data.sql               # Demo accounts, 25 Sri Lankan zones & tariff rules
│       └── seed-courier-test-orders.sql
├── docs/                               # Architecture specs, flow diagrams & workload guides
├── frontend/                           # Port 3000: Next.js 16 + React 19 web application
├── k8s/                                # Raw Kubernetes manifests (Deployments, Services, HPA)
├── services/
│   ├── api-gateway/                    # Port 8080: Perimeter routing, JWT & RBAC filters
│   ├── auth-service/                   # Port 8081: Identity, OAuth 2.0, M2M & admin review
│   ├── parcel-service/                 # Port 8082: Booking, pricing, dispatch, PDF, WebSockets
│   ├── notification-webhook-service/   # Port 8083: RabbitMQ consumer, Email, SMS & webhooks
│   └── ai-assistant-service/           # Port 8084: Spring AI + Gemini chat & MCP server
├── shared/
│   └── security-common/                # Shared Java 21 PII masking library (PiiMaskingUtil)
├── tests/
│   └── postman/
│       └── swiftdrop-collection.json   # 30 automated E2E API regression tests (Newman)
├── .env.example                        # Environment configuration template
├── docker-compose.yml                  # Full 8-container local development stack
├── docker-compose.prod.yml             # Production Docker Compose configuration
└── README.md
```

---

## Quick Start (Full 8-Container Docker Stack)

### Prerequisites
- **Docker** & **Docker Compose** (for one-command full-stack launch)
- *(Optional for bare-metal dev)* **JDK 21+**, **Maven 3.9+**, **Node.js 20+**

### 1. Configure Environment
```bash
git clone https://github.com/Nyxora10/nyxora-swiftdrop.git
cd nyxora-swiftdrop

# Copy default local environment variables
cp .env.example .env
```
*(Optional: To enable live AI chat responses locally, add `GEMINI_API_KEY=your_key` inside `services/ai-assistant-service/.env`.)*

### 2. Build & Launch Everything
```bash
docker compose up -d --build
```
Wait ~45–60 seconds for PostgreSQL (`init-multi-db.sql` + `seed-data.sql`), RabbitMQ, all 5 Spring Boot microservices, and the Next.js frontend to report healthy:

| Service | Local URL | Notes |
| :--- | :--- | :--- |
| **Web Application (Frontend)** | [http://localhost:3000](http://localhost:3000) | Customer, Merchant, Courier, Admin & Public UI |
| **API Gateway** | [http://localhost:8080](http://localhost:8080) | Single REST & WebSocket (`/ws-swiftdrop`) entry point |
| **Auth Service Swagger UI** | [http://localhost:8081/swagger-ui.html](http://localhost:8081/swagger-ui.html) | OpenAPI 3 interactive docs (`auth-service`) |
| **Parcel Service Swagger UI** | [http://localhost:8082/swagger-ui.html](http://localhost:8082/swagger-ui.html) | OpenAPI 3 interactive docs (`parcel-service`) |
| **Notification Service** | [http://localhost:8083](http://localhost:8083) | Email, SMS & Merchant webhook delivery engine |
| **AI Assistant & MCP Service** | [http://localhost:8084/api/v1/ai/info](http://localhost:8084/api/v1/ai/info) | Spring AI Gemini chat & `/mcp` endpoint |
| **RabbitMQ Management UI** | [http://localhost:15672](http://localhost:15672) | Default credentials: `guest` / `guest` |
| **PostgreSQL 15** | `localhost:5433` | `auth_db`, `parcel_db`, `notification_db` (`postgres` / `postgrespassword`) |

### 3. Seeded Demo Accounts (Available on `/login` Quick-Fill)

| Role | Email | Password | Default Portal |
| :--- | :--- | :--- | :--- |
| **Platform Admin** | `admin@swiftdrop.lk` | `Admin@SwiftDrop2026!` | `/admin/pricing` |
| **Retail Customer** | `customer.kasun@swiftdrop.lk` | `Customer@123` | `/customer/book` |
| **Merchant Partner** | `merchant.daraz@swiftdrop.lk` | `Merchant@123` | `/merchant/dashboard` |
| **Courier Driver** | `courier.kamal@swiftdrop.lk` | `Courier@123` | `/courier/runsheet` |

---

## Running Services Individually (Local Bare-Metal Development)

If you prefer running backend services or the Next.js dev server directly on your host machine against Dockerized Postgres & RabbitMQ:

```bash
# 1. Start infrastructure only
docker compose up -d postgres rabbitmq

# 2. Install shared security library into local Maven cache
mvn clean install -f shared/security-common/pom.xml

# 3. Run any backend microservice (JDK 21)
mvn spring-boot:run -f services/auth-service/pom.xml
mvn spring-boot:run -f services/parcel-service/pom.xml
mvn spring-boot:run -f services/notification-webhook-service/pom.xml
mvn spring-boot:run -f services/ai-assistant-service/pom.xml
mvn spring-boot:run -f services/api-gateway/pom.xml

# 4. Run Next.js frontend with hot reload
cd frontend
npm install
npm run dev
```

---

## CI Pipeline, Testing & Quality Gates

Every push and Pull Request to `dev` or `main` triggers the **3-stage GitHub Actions CI Pipeline** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):

1. **Stage 1 — Shared Library Build & Test (`build-shared-libraries`):**
   - Compiles and unit-tests `shared/security-common` on Eclipse Temurin JDK 21.
2. **Stage 2 — 5-Service Parallel Matrix + 80% JaCoCo Gate (`build-and-test`):**
   - Runs `mvn verify` in parallel (`fail-fast: false`) across `auth-service`, `api-gateway`, `parcel-service`, `notification-webhook-service`, and `ai-assistant-service` with a live **PostgreSQL 15** sidecar container.
   - Enforces **≥ 80% Line Coverage AND ≥ 80% Branch Coverage** via `jacoco-maven-plugin` on every microservice.
3. **Stage 3 — Full Docker Stack + Postman/Newman E2E Regression (`api-tests`):**
   - Builds and boots the Docker Compose stack, actively polls `/api/v1/auth/login` and downstream services until ready, and executes **30 end-to-end API regression checks** across 8 folders through `api-gateway` (`:8080`) using **Newman CLI**, uploading `newman/results.xml` as a CI artifact.

### Run Tests Locally
```bash
# Verify any backend service (Unit + Integration Tests + 80% JaCoCo Coverage Check)
mvn clean verify -f services/auth-service/pom.xml
mvn clean verify -f services/parcel-service/pom.xml
mvn clean verify -f services/api-gateway/pom.xml
mvn clean verify -f services/notification-webhook-service/pom.xml
mvn clean verify -f services/ai-assistant-service/pom.xml

# Run Frontend ESLint & Vitest Unit Tests
cd frontend
npm run lint
npm test

# Run End-to-End Postman Regression Suite via Newman (against running stack on :8080)
npx --yes newman@6.2.1 run tests/postman/swiftdrop-collection.json --env-var baseUrl=http://localhost:8080
```

---

## Core API Reference (Through API Gateway `:8080`)

### Identity & Access (`/api/v1/auth/**`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register/customer` | Public | Self-service customer registration (immediate `ACTIVE` + JWTs) |
| `POST` | `/api/v1/auth/register/merchant` | Public | Corporate merchant application (`PENDING_APPROVAL`) |
| `POST` | `/api/v1/auth/register/courier` | Public | Courier driver application (`PENDING_APPROVAL`) |
| `POST` | `/api/v1/auth/login` | Public | Email & password login (returns `accessToken` + `refreshToken`) |
| `POST` | `/api/v1/auth/google` \| `/apple` \| `/facebook` | Public | Social OAuth 2.0 / OIDC token verification & login |
| `POST` | `/api/v1/auth/refresh` | Public | Single-use refresh token rotation |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revoke active refresh tokens |
| `GET` | `/api/v1/auth/me` | Authenticated | Current authenticated user profile |
| `POST` | `/api/v1/auth/merchant/oauth/token` | Merchant Basic/Form | OAuth 2.0 `client_credentials` M2M token issuance |
| `GET` / `PUT` | `/api/v1/auth/admin/users/**` | `ROLE_ADMIN` | Inspect, approve, reject, or suspend accounts |

### Parcel Booking, Pricing, Tracking & Execution (`/api/v1/parcels/**`, `/api/v1/zones/**`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/zones/public` | Public | List active Sri Lankan district delivery zones & hub addresses |
| `POST` | `/api/v1/parcels/quote` | Public | Calculate itemized delivery tariff & SLA estimate |
| `POST` | `/api/v1/parcels/book` | `CUSTOMER`, `MERCHANT`, `ADMIN` | Book parcel, persist audit history & emit RabbitMQ event |
| `GET` | `/api/v1/parcels/track/{trackingNumber}` | Public | Live parcel milestone timeline with PII-masked recipient fields |
| `GET` | `/api/v1/parcels/{id}/receipt/pdf` | Owner / `ADMIN` | Download OpenPDF waybill with Code-128 barcode & tracking QR |
| `GET` | `/api/v1/parcels/{id}/delivery-proof` | Owner / `ADMIN` | View courier handover photo, recipient signature & timestamp |
| `DELETE` | `/api/v1/parcels/{id}` | Owner / `ADMIN` | Cancel unassigned booking while in `CREATED` status |
| `GET` | `/api/v1/parcels/customer/orders` | `CUSTOMER`, `ADMIN` | Paginated customer shipment history with status & search filters |
| `POST` | `/api/v1/parcels/merchant/orders` (`.../bulk`) | `MERCHANT`, `ADMIN` | Create single or batch B2B merchant orders (15% corporate tier) |
| `POST` | `/api/v1/parcels/admin/dispatch/**` | `ROLE_ADMIN` | Atomic `SKIP LOCKED` courier dispatch assignment |
| `PATCH` / `POST` | `/api/v1/couriers/deliveries/**` | `ROLE_COURIER` | Courier runsheet execution & multipart delivery proof upload |
| `WS` | `/ws-swiftdrop` (`/topic/parcels/{code}`) | Public STOMP | Real-time post-commit parcel status WebSocket stream |

### Notifications, Webhooks & AI Assistant (`/api/v1/webhooks/**`, `/api/v1/ai/**`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/webhooks/deliveries` | `MERCHANT`, `ADMIN` | Inspect outbound HMAC-signed webhook delivery logs & HTTP codes |
| `GET` | `/api/v1/ai/info` | Authenticated / Public | AI assistant health & active Gemini model metadata |
| `POST` | `/api/v1/ai/chat` | Public / Authenticated | Stateful Spring AI delivery chat with live tracking & quote tools |

---

## Cloud & Kubernetes Deployment

- **Production Docker Compose + Caddy TLS:** [`docker-compose.prod.yml`](docker-compose.prod.yml) and [`deploy/Caddyfile`](deploy/Caddyfile) provide production container orchestration with automatic Let's Encrypt HTTPS termination.
- **Kubernetes & Helm:** Ready-to-apply manifests in [`k8s/`](k8s/) and parameterized Helm charts in [`charts/swiftdrop/`](charts/swiftdrop/) (including `HorizontalPodAutoscaler`, `Ingress`, `ConfigMap`, and `Secret` templates for `dev` and `prod` environments).

---

## Git Flow & Governance

- **`main`:** Protected production-ready branch.
- **`dev`:** Primary integration branch; all feature branches (`feat/*`, `fix/*`) merge via Pull Request.
- **Quality & Review Gates:** Enforced via [`.github/CODEOWNERS`](.github/CODEOWNERS) and GitHub Actions status checks (compilation, unit/integration suites, ≥ 80% JaCoCo coverage, and Newman E2E regression).

---

## Team Members & Individual Contributions (Nyxora — 10-Member Vertical Slice Division)

To eliminate Git merge conflicts and ensure every engineer owns a complete, demonstrable end-to-end capability (Backend Microservice/Sub-package + REST/WS Contracts + Next.js Portal UI + Automated Unit/Integration Tests), the platform was engineered across **10 autonomous vertical slices** (20 Story Points each).  
Full specification reference: [`docs/swiftdrop_10_member_master_workload_execution_blueprint.md`](docs/swiftdrop_10_member_master_workload_execution_blueprint.md)

### Master Team Roster & Allocation Summary

| Member | Name | Index No. | Role Title | Assigned Tasks | Primary Technical Ownership |
| :--- | :--- | :---: | :--- | :---: | :--- |
| **Member 1** | **H.M.C.U. Bandara** | `234029J` | Perimeter Gateway & Frontend Core Architect | `2.5, 4.1, 4.2, 4.3, 6.0` | Spring Cloud Gateway routing/RBAC, JWT header enrichment, Courier shift toggle, Next.js Axios refresh & RBAC shell |
| **Member 2** | **R.M.J. Chamikara** | `234038K` | B2B Merchant Identity & Bulk Order Lead | `1.13, 2.1, 2.3, 2.4, 6.5A` | OAuth 2.0 `client_credentials` M2M auth, merchant credentials/webhook config, single & bulk CSV order APIs & UI |
| **Member 3** | **H.M.A.R.B. Thilakarathna** | `234206B` | Logistics Domain, Pricing Strategy & Zone Lead | `1.1, 1.2, 1.9, 6.4A` | Core `parcel_db` JPA entities, GoF Strategy Pattern pricing engine, Admin zones/pricing CRUD & Approvals/Pricing UI |
| **Member 4** | **H.P.D. Prabhath** | `234162J` | Customer Booking, History & PDF Receipt Lead | `1.4, 1.5, 1.12, 6.2A` | Quote & booking APIs, OpenPDF + ZXing barcode/QR waybill, public tracking API, order history/cancel/proof & 4-step wizard UI |
| **Member 5** | **R.A.U.R. Rathnayake** | `234180L` | Dispatch Engine, Workload Sync & Analytics Lead | `1.6, 1.10, 2.2, 6.4B` | Unassigned queue, `< 20` cap courier assignment, RabbitMQ cross-DB workload sync, KPI analytics API & Dispatch/Charts UI |
| **Member 6** | **A.M.I.U. Adikaram** | `234008U` | Courier Execution, State Machine & Proof Lead | `1.3, 1.7, 1.8, 6.3` | Guarded 8-state parcel state machine (3-attempt retry limit), courier runsheet/history & status APIs, S3 pre-signed URL / local proof storage, installable mobile Courier PWA & signature UI |
| **Member 7** | **R.M.V.K. Rathnayaka** | `234179R` | Real-Time WebSockets & Notifications Lead | `1.11, 3.1, 3.2, 4.4, 6.1, 6.2B` | STOMP over SockJS WebSockets, Gateway WS upgrade, RabbitMQ Email/SMS dispatchers, public & live tracking UI |
| **Member 8** | **B.D.N.N. Senarathne** | `234192B` | Enterprise HMAC Webhooks & DLQ Retry Lead | `3.3, 3.4, 3.5, 3.6, 6.5B, 8.3` | HMAC-SHA256 outbound webhooks, 5-tier DLQ exponential backoff, demo receiver, webhook console UI & Testcontainers |
| **Member 9** | **P.A.V.T. Perera** | `234156U` | GenAI MCP Assistant & Security Hardening Lead | `5.1–5.4, 6.6, 8.2, 10.1, 10.2` | Spring AI + Gemini MCP server & tools, floating AI chat widget, `PiiMaskingUtil`, RFC 7807 errors & 403 RBAC tests |
| **Member 10** | **K.D. Alahapperuma** | `234014J` | Cloud DevOps, Kubernetes, Helm & QA Lead | `7.1–7.5, 8.1, 8.4, 8.5, Mod 10` | Multi-stage Dockerfiles, Compose, K8s manifests & Helm chart, ≥ 80% JaCoCo CI gate, Newman E2E suite & seed data |

---

### Detailed Member-by-Member Deliverables

#### Member 1 — H.M.C.U. Bandara (`234029J`)
* **Role:** Perimeter Security, Courier Availability & Frontend Core Architect (`Tasks 2.5, 4.1, 4.2, 4.3, 6.0`)
* **Backend (`api-gateway`, `auth-service`):** Configured downstream Spring Cloud Gateway routes, perimeter `RoleAuthorizationFilter` RBAC matrix, and `RouteValidator` public whitelists; enriched verified JWT requests with `X-User-Id`, `X-User-Role`, `X-Courier-Id`, and `X-Merchant-Id` headers while blocking external `/internal/**` access (`403`); implemented Courier profile & shift availability toggle (`GET /api/v1/auth/courier/profile`, `PATCH /api/v1/auth/courier/availability`).
* **Frontend (`frontend/src/lib`, `middleware.ts`, `components/layout`):** Built the Axios Bearer interceptor with queued `401` silent `/api/v1/auth/refresh` token rotation, Next.js Edge RBAC `middleware.ts`, account lifecycle holding screens (`/pending-approval`, `/rejected`, `/suspended`), and shared `AppShell` / `ToastContext`.

#### Member 2 — R.M.J. Chamikara (`234038K`)
* **Role:** B2B Merchant Identity, OAuth 2.0 M2M & Bulk Ingestion Lead (`Tasks 1.13, 2.1, 2.3, 2.4, 6.5A`)
* **Backend (`auth-service`, `parcel-service/merchant`):** Implemented OAuth 2.0 `client_credentials` M2M authentication (`POST /api/v1/auth/merchant/oauth/token`), merchant self-service credential rotation & webhook configuration, internal webhook secret lookup API for `notification-webhook-service`, and `MerchantParcelController` supporting both single M2M orders and batch 100-parcel ingestion with corporate discount pricing.
* **Frontend (`frontend/src/app/merchant/dashboard`, `bulk-upload`):** Built the B2B Merchant Dashboard with live KPI counters and client-side CSV/JSON batch upload parser with per-row validation feedback.

#### Member 3 — H.M.A.R.B. Thilakarathna (`234206B`)
* **Role:** Logistics Domain Model, Dynamic Pricing Strategy & Zone Admin Lead (`Tasks 1.1, 1.2, 1.9, 6.4A`)
* **Backend (`parcel-service/domain`, `parcel-service/pricing`):** Authored the core `parcel_db` JPA domain entities and repositories (`DeliveryZone`, `PricingRule`, `Parcel`, `ParcelStatusHistory`); implemented the Gang of Four (GoF) Strategy Pattern `PricingEngine` (`StandardZonePricingStrategy`, `ExpressSameDayPricingStrategy` 1.5×, `MerchantDiscountPricingStrategy` 15% off); built `ZonePricingAdminController` CRUD APIs for Sri Lankan zones and inter-zone tariff overrides.
* **Frontend (`frontend/src/app/admin/approvals`, `pricing`):** Built the Admin Partner Review Queue (Approve, Reject with reason, Suspend) and interactive Delivery Zone & Pricing Matrix manager.

#### Member 4 — H.P.D. Prabhath (`234162J`)
* **Role:** Customer Booking Engine, Order History & PDF Receipt Lead (`Tasks 1.4, 1.5, 1.12, 6.2A` + Initial Auth Foundation)
* **Backend (`parcel-service/booking`, `tracking`, `receipt`, `history`, `proof` & `auth-service` foundation):** Built `CustomerParcelController` endpoints for instant itemized rate quotes (`POST /quote`), transactional parcel booking with `parcel.created` RabbitMQ emission (`POST /book`), collision-free `SD-YYYYMMDD-XXXXXX` tracking ID generation, public PII-masked tracking (`GET /track/{trackingNumber}`), OpenPDF + Google ZXing waybill receipts with Code-128 linear barcode & tracking QR code (`GET /{id}/receipt/pdf`), paginated customer/merchant order history with server-side search (`GET /customer/orders`, `GET /merchant/orders`), unassigned `CREATED` cancellation (`DELETE /{id}`), and IDOR-protected delivery proof retrieval (`GET /{id}/delivery-proof`), alongside initial `auth-service` multi-role/social OAuth scaffolding.
* **Frontend (`frontend/src/app/customer/book`, `history`):** Built the 4-Step Customer Booking Wizard with strict Sri Lankan field validations & toast feedback, above-the-fold waybill confirmation, and the Shipment History table & detail modal with debounced search, PDF download, cancellation, and delivery proof lightbox.

#### Member 5 — R.A.U.R. Rathnayake (`234180L`)
* **Role:** Dispatch Engine, Cross-Service Workload Sync & Analytics Lead (`Tasks 1.6, 1.10, 2.2, 6.4B`)
* **Backend (`parcel-service/dispatch`, `analytics`, `auth-service`):** Implemented `DispatchReportController` for unassigned parcel queuing, concurrency-safe PostgreSQL `FOR UPDATE SKIP LOCKED` courier assignment enforcing the `< 20` active parcel cap, and date-range operational KPI & daily volume reports; built `CourierWorkloadEventListener` in `auth-service` consuming RabbitMQ events to atomically increment/decrement `active_delivery_count`.
* **Frontend (`frontend/src/app/admin/dispatch`, `reports`):** Built the Admin Unassigned Dispatch Board with live courier workload badges and the Operations Analytics Dashboard with time-series volume & SLA charts.

#### Member 6 — A.M.I.U. Adikaram (`234008U`)
* **Role:** Courier Execution, Guarded State Machine & Proof Storage Lead (`Tasks 1.3, 1.7, 1.8, 6.3`)
* **Backend (`parcel-service/statemachine`, `courier`):** Engineered the deterministic 8-state `ParcelStateMachine` (enforcing legal transitions, mandatory proof on `DELIVERED`, failure reason on `FAILED`, max-3 delivery attempt threshold before `RETURNED_TO_SENDER`, and `409 Conflict` on illegal jumps); built `CourierExecutionController` & `CourierExecutionServiceImpl` for active runsheet, delivery history, and ownership-guarded (`403 Forbidden`) status transition APIs with audit history, failure-reason propagation, and RabbitMQ/WebSocket events; implemented AWS S3 Pre-signed PUT URL direct uploads (`S3Presigner`) with tracking-number filenames, automatic local disk fallback (`LocalProofStorageService`), and 5MB multipart upload support.
* **Frontend (`frontend/src/app/courier/runsheet`, `deliver/[id]`, `history` & `components/courier`):** Built the installable, mobile-first Courier PWA (`manifest.json`, network-first `sw.js`, `PwaInstallBanner`) featuring a stage-tabbed Active Runsheet with multi-field search and bidirectional auto-scroll tabs, Delivery Execution with dynamic milestone stepper, mandatory dual-proof capture (HTML5 Canvas touch `SignaturePad` + rear-camera/file photo upload), failed-attempt retry & `Returning to Sender` hub-handover workflow, and a searchable Delivery History portal with a Proof Verification modal.

#### Member 7 — R.M.V.K. Rathnayaka (`234179R`)
* **Role:** Real-Time STOMP WebSockets, Public Tracker & Notifications Lead (`Tasks 1.11, 3.1, 3.2, 4.4, 6.1, 6.2B`)
* **Backend (`parcel-service/websocket`, `api-gateway`, `notification-webhook-service`):** Configured post-commit STOMP over SockJS WebSocket broadcasting (`/ws-swiftdrop` → `/topic/parcels/{trackingNumber}`) and API Gateway WebSocket upgrade passthrough; implemented the RabbitMQ topic consumer in `notification-webhook-service` with HTML Email (`EmailNotificationDispatcher`) and SMS (`Text.lk` / Mock SMS) notification dispatchers.
* **Frontend (`frontend/src/app/page.tsx`, `(public)/track`, `customer/track`):** Built the Public Landing Page, unauthenticated Tracking Portal, and live `@stomp/stompjs` WebSocket client integration animating status milestones without page reloads.

#### Member 8 — B.D.N.N. Senarathne (`234192B`)
* **Role:** Enterprise HMAC Webhooks, DLQ Retries & Testcontainers Lead (`Tasks 3.3, 3.4, 3.5, 3.6, 6.5B, 8.3`)
* **Backend (`notification-webhook-service`):** Engineered outbound merchant webhook delivery signed with `HMAC-SHA256` (`X-SwiftDrop-Signature`) backed by Caffeine-cached internal webhook config lookups; implemented 5-stage exponential backoff retries via RabbitMQ Dead-Letter Queues (`swiftdrop.dlx`), a built-in Demo Webhook Receiver, delivery audit logs & manual retry endpoints, and the RabbitMQ Testcontainers E2E integration test suite.
* **Frontend (`frontend/src/app/merchant/webhooks`):** Built the Merchant Webhook Management Console for endpoint configuration, secret rotation, live demo payload inspection, and delivery log retries.

#### Member 9 — P.A.V.T. Perera (`234156U`)
* **Role:** Generative AI MCP Assistant & Platform Security Hardening Lead (`Tasks 5.1–5.4, 6.6, 8.2, 10.1, 10.2`)
* **Backend (`ai-assistant-service`, `shared/security-common`, Cross-Service Security):** Built `ai-assistant-service` using Spring AI + Google Gemini with stateful chat memory, live `@Tool` functions (`get_parcel_tracking`, `calculate_rate_quote`), and standardized Streamable HTTP **MCP Server** exposure guarded by `McpSecurityFilter`; authored `PiiMaskingUtil` in `security-common`, RFC 7807 `ProblemDetail` `GlobalExceptionHandler` classes, and HTTP `403` cross-role authorization security tests.
* **Frontend (`frontend/src/components/AiDeliveryAssistantWidget.tsx`):** Built the floating AI Delivery Assistant widget with quick-prompt chips, formatted markdown rendering, and session continuity.

#### Member 10 — K.D. Alahapperuma (`234014J`)
* **Role:** Cloud-Native DevOps, Kubernetes, Helm & QA Pipeline Lead (`Tasks 7.1–7.5, 8.1, 8.4, 8.5, Module 10`)
* **DevOps & Cloud (`docker/`, `k8s/`, `charts/swiftdrop/`, `deploy/`):** Authored multi-stage Temurin JDK 21 & Next.js Dockerfiles, 8-container `docker-compose.yml` & production Caddy HTTPS deployment, Kubernetes manifests (`Namespace`, `ConfigMaps`, `Secrets`, `Deployments`, `Services`, `Ingress`, `HPA` with health probes), and parameterized `charts/swiftdrop` Helm charts.
* **QA & CI Pipeline (`.github/workflows/ci.yml`, `tests/postman/`):** Configured the 3-stage GitHub Actions CI pipeline, `jacoco-maven-plugin` enforcing **≥ 80% line & branch coverage** across all 5 microservices, the 30-request Postman/Newman E2E API regression suite, and deterministic `seed-data.sql` bootstrap scripts.
