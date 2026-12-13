# Policy Pulse UI

Policy Pulse UI is a React and TypeScript frontend for a microservices-based insurance management platform. It provides a centralized interface for managing insurance policies, customers, premium payments, policy documents, and notifications.

The application integrates with four independently maintained Spring Boot microservices using REST APIs, GraphQL, and event-driven backend communication.

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | React, TypeScript |
| Build Tool | Vite |
| Routing | React Router |
| API Communication | REST, GraphQL, Fetch API |
| Backend | Java, Spring Boot |
| Database | PostgreSQL |
| Event-Driven Messaging | Apache Kafka |
| Remote Procedure Calls | gRPC, Protocol Buffers |
| Authentication and Authorization | Keycloak, OAuth2, JWT, Spring Security |
| Payment Integration | Stripe |
| Document Storage | Amazon S3 |
| Database Migration | Flyway |
| Containerization | Docker |
| Reverse Proxy | Nginx |
| CI/CD | GitHub Actions |
| Code Quality | ESLint, Prettier |
| Testing | Unit, Integration, Browser and End-to-End Testing |

## System Architecture

```mermaid
flowchart TD
    U[User] --> UI[React and TypeScript UI]
    UI --> G[Vite Proxy / Nginx]

    G -->|REST| P[Policy Service]
    G -->|GraphQL| C[Customer Service]
    G -->|REST| B[Billing Service]
    G -->|REST| N[Notification Service]

    P --> PDB[(Policy Database)]
    C --> CDB[(Customer Database)]
    B --> BDB[(Billing Database)]
    N --> NDB[(Notification Database)]

    P --> S3[Amazon S3]
    B -->|Payment API| S[Stripe]
    S -->|Webhooks| B

    P -->|Document Events| K[Apache Kafka]
    B -->|Payment Events| K
    K -->|Billing Events| N

    C -->|REST| P
    N -->|GraphQL| C

    GC[gRPC Client / grpcurl] -->|gRPC| N
```

The React frontend communicates with backend services through REST and GraphQL. Kafka supports asynchronous event-driven communication, while the Notification Service exposes gRPC operations for supported backend clients.

Keycloak and Spring Security provide authentication and authorization capabilities in the locally developed platform.

## Microservices Overview

| Microservice | Responsibility | Repository |
|---|---|---|
| Policy Service | Insurance policy and document management | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-api) |
| Customer Service | Customer profiles, policy associations, and preferences | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-customer-service) |
| Billing Service | Premium payments, Stripe integration, and reconciliation | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-billing-service) |
| Notification Service | Event-driven notifications, gRPC, and delivery management | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-notification-service) |

Each microservice maintains its own application code, database responsibilities, configuration, tests, and deployment lifecycle.

## Application Features

### Dashboard

- Centralized overview of insurance operations.
- Policy, customer, billing, and notification metrics.
- Recent activity and service availability indicators.
- Partial failure handling when backend services become unavailable.

### Policy Management

- Create, retrieve, update, and delete insurance policies.
- Search and filter policies by status.
- Pagination and sorting.
- Manage policyholder information and premium amounts.
- Upload and download policy documents through Amazon S3.

### Customer Management

- Create and manage customer profiles.
- Communicate with Customer Service through GraphQL.
- Associate customers with insurance policies.
- Manage notification and language preferences.

### Billing and Payment Management

- Create and retrieve premium payments.
- Process payments through Stripe integration.
- Retry declined payments.
- Monitor pending, paid, and failed payment statuses.
- Support payment-creation idempotency.
- Track payment processing and reconciliation outcomes.

### Notification Management

- View notification history.
- Filter notifications by customer and delivery status.
- Monitor asynchronous notification delivery.
- Retry failed notifications.
- Support event-driven notifications triggered by billing operations.

## Service Communication

Policy Pulse uses multiple communication mechanisms based on individual service requirements.

| Source | Destination | Protocol |
|---|---|---|
| React UI | Policy Service | REST |
| React UI | Customer Service | GraphQL |
| React UI | Billing Service | REST |
| React UI | Notification Service | REST |
| Customer Service | Policy Service | REST |
| Notification Service | Customer Service | GraphQL |
| Billing Service | Notification Service | Kafka |
| Policy Service | Kafka | Document events |
| gRPC Client | Notification Service | gRPC |
| Billing Service | Stripe | HTTPS REST API |
| Stripe | Billing Service | Webhooks |
| Policy Service | Amazon S3 | AWS SDK |

### Communication Design

- REST provides resource-oriented API communication.
- GraphQL supports flexible customer data retrieval.
- Kafka enables asynchronous event-driven workflows.
- gRPC provides strongly typed remote procedure calls using Protocol Buffers.
- Webhooks allow external payment providers to report payment outcomes asynchronously.

## gRPC Integration

The Notification Service exposes gRPC endpoints for notification-related operations.

The implementation uses:

- Protocol Buffer service definitions.
- Strongly typed request and response messages.
- gRPC server-side service implementations.
- Notification submission and status retrieval.
- Asynchronous notification processing.

The gRPC interface can be exercised independently using tools such as `grpcurl`.

The React frontend does not communicate directly with the gRPC server.

## Event-Driven Billing and Notification Workflow

```mermaid
sequenceDiagram
    participant UI as React UI
    participant B as Billing Service
    participant S as Stripe
    participant DB as Billing Database
    participant K as Kafka
    participant N as Notification Service
    participant C as Customer Service

    UI->>B: Process premium payment
    B->>S: Submit payment request
    S-->>B: Payment result
    B->>DB: Persist payment state and applicable outbox event
    B-->>UI: Return payment response
    B->>K: Publish outbox event asynchronously
    K->>N: Consume billing event
    N->>C: Retrieve customer preferences
    C-->>N: Return customer information
    N->>N: Process notification delivery
    UI->>N: Retrieve notification status
    N-->>UI: Return delivery status
```

The Billing Service uses a transactional outbox mechanism to support reliable event publishing. Notification Service consumes billing events and processes notification delivery independently.

## Security Architecture

The locally developed Policy Pulse platform uses Keycloak and Spring Security for identity management and protected service communication.

Security capabilities include:

- OAuth2-based authentication.
- JWT token validation.
- Role-based access control.
- Protected backend endpoints.
- Service-to-service authentication using OAuth2 client credentials.
- Externalized sensitive configuration.

```mermaid
flowchart TD
    U[User] --> UI[React Application]
    UI <-->|Authentication| KC[Keycloak]
    UI -->|Bearer JWT| API[Protected Backend APIs]
    API --> V[Spring Security JWT Validation]
    V --> R[Role-Based Authorization]

    S1[Backend Service] -->|Client Credentials| KC
    KC -->|Access Token| S1
    S1 -->|Authenticated Request| S2[Another Backend Service]
```

Authentication and authorization behavior depends on the application profile and backend configuration.

## Frontend Engineering Highlights

- Component-based React architecture.
- Type-safe development using TypeScript.
- Reusable frontend components.
- Centralized API communication.
- API error and timeout handling.
- Responsive application layout.
- Client-side routing.
- Loading and error states.
- Independent backend service failure handling.
- Payment-creation idempotency support.
- Automated browser and API contract verification.

## Backend Engineering Highlights

- Independently maintained microservices.
- Event-driven architecture using Apache Kafka.
- Transactional outbox pattern.
- Payment reconciliation.
- Asynchronous webhook processing.
- REST, GraphQL, and gRPC communication.
- Spring Security and OAuth2 integration.
- PostgreSQL persistence.
- Flyway database migrations.
- Notification retry scheduling.
- Docker-based application delivery.
- Automated unit and integration testing.

## Project Structure

```text
policy-pulse-ui/
├── .github/
│   └── workflows/
├── docs/
├── nginx/
├── public/
├── src/
├── tests/
├── .env.example
├── .gitignore
├── Dockerfile
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 22.14 or later
- npm
- Git
- Docker for containerized execution
- Running Policy Pulse backend services

### Clone the Repository

```bash
git clone https://github.com/siva-sai-udaygiri/policy-pulse-ui.git

cd policy-pulse-ui
```

### Install Dependencies

```bash
npm ci
```

### Start the Development Server

```bash
npm run dev
```

Open the application in your browser:

http://localhost:5173

## Backend Service Configuration

| Service | Default Port | API Route |
|---|---:|---|
| Policy Service | 8080 | `/api/policies` |
| Billing Service | 8081 | `/api/payments` |
| Customer Service | 8082 | `/customer/graphql` |
| Notification Service | 8083 | `/api/notifications` |
| React UI | 5173 | `/` |

Refer to `.env.example`, Vite configuration, and backend application configuration for environment-specific settings.

Never store backend credentials, private API keys, or OAuth2 client secrets in frontend environment variables.

## Testing Strategy

The project uses multiple testing approaches to verify frontend behavior and backend integration.

| Testing Type | Purpose |
|---|---|
| Unit Testing | Verify individual functionality |
| API Contract Testing | Validate request and response behavior |
| Browser Testing | Verify user interface workflows |
| Integration Testing | Verify interactions between application components |
| End-to-End Testing | Validate complete application workflows |
| Security Auditing | Identify dependency vulnerabilities |
| Gateway Testing | Verify routing and security headers |

### Run Tests and Quality Checks

```bash
npm run lint
npm test
npm run build
npm audit --audit-level=high
```

### Additional Verification

```bash
npm run test:browser
npm run test:stack
npm run test:gateway
```

Full-stack verification requires the appropriate backend services to be running.

## Docker and Nginx

The frontend supports containerized deployment using Docker.

### Build the Docker Image

```bash
docker build -t policy-pulse-ui .
```

Nginx serves the compiled React application and proxies API requests to the configured backend services.

Containerized execution requires network connectivity to the backend services.

## Continuous Integration and Delivery

GitHub Actions workflows support automated software verification and build processes.

The frontend verification process includes:

- Dependency installation.
- Dependency security auditing.
- ESLint verification.
- Automated tests.
- Production builds.
- Build artifact generation.

The independently maintained backend repositories contain their own build and verification configurations.

## Engineering Design Principles

- Separation of concerns.
- Independent service ownership.
- Modular application architecture.
- Asynchronous event processing.
- API-driven communication.
- Type-safe frontend development.
- Reliable payment and notification workflows.
- Externalized configuration.
- Automated testing and regression verification.
- Security-conscious application development.

## Production Readiness Considerations

Before exposing the platform to production workloads, additional verification should cover:

- Secure credential management.
- End-to-end authentication and authorization.
- Dependency and container vulnerability remediation.
- Monitoring and distributed tracing.
- Infrastructure and deployment configuration.
- Performance and concurrency testing.
- Payment provider integration verification.
- Backup and disaster recovery.

## Project Objective

Policy Pulse is a full-stack insurance management project demonstrating enterprise software engineering concepts through independently maintained microservices, distributed communication, event-driven architecture, payment processing, cloud document storage, authentication, automated testing, and containerized application delivery.

The project is maintained for hands-on software engineering practice and portfolio development.
