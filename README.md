# Policy Pulse UI

A React and TypeScript frontend for Policy Pulse, a microservices-based insurance management application. It provides a centralized interface for managing insurance policies, customers, premium payments, documents, and notifications.

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | React 19, TypeScript |
| Build Tool | Vite |
| Routing | React Router |
| API Communication | REST, GraphQL, Fetch API |
| Backend | Java, Spring Boot |
| Database | PostgreSQL |
| Event-Driven Messaging | Apache Kafka |
| Service Communication | REST, GraphQL, gRPC |
| Payment Integration | Stripe |
| Document Storage | Amazon S3 |
| Containerization | Docker |
| Web Server | Nginx |
| CI/CD | GitHub Actions |
| Code Quality | ESLint, Prettier |

## Application Features

### Dashboard

- Live policy, customer, billing, and notification metrics.
- Recent activity and independent service availability indicators.
- Partial failure handling when a backend service becomes unavailable.

### Policy Management

- Create, update, and delete insurance policies.
- Search, filter, sort, and paginate policy records.
- Upload and download policy documents.

### Customer Management

- Manage customer records through GraphQL.
- Associate customers with insurance policies.
- Configure email, SMS, and language preferences.

### Billing and Payments

- Create and retrieve premium payments.
- Process payments using provider payment-method tokens.
- Retry declined payments.
- Preserve payment-creation idempotency keys across failed requests.

### Notification Management

- View notification history and delivery status.
- Filter notifications by customer and status.
- Retry failed deliveries.
- Monitor asynchronous notification outcomes.

## System Architecture

The frontend communicates with four independently maintained Spring Boot microservices.

```mermaid
flowchart TD
    U[User] --> UI[React TypeScript UI]
    UI --> G[Vite Proxy / Nginx]

    G -->|REST| P[Policy Service]
    G -->|GraphQL| C[Customer Service]
    G -->|REST| B[Billing Service]
    G -->|REST| N[Notification Service]

    P --> S3[Amazon S3]
    B --> S[Stripe]
    B --> K[Apache Kafka]
    K --> N
```

Kafka messaging and gRPC communication operate within the backend service boundary.

## Backend Microservices

| Microservice | Responsibility | Repository |
|---|---|---|
| Policy Service | Insurance policies and document management | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-api) |
| Customer Service | Customer profiles and preferences | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-customer-service) |
| Billing Service | Premium payments and Stripe integration | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-billing-service) |
| Notification Service | Event-driven notification delivery | [Source Code](https://github.com/siva-sai-udaygiri/policy-pulse-notification-service) |

## Engineering Highlights

- Type-safe frontend development.
- Modular UI architecture.
- API error and timeout handling.
- Responsive application layout.
- Payment request idempotency.
- Independent service failure handling.
- Automated API contract and browser testing.
- Containerized frontend delivery.
- Dependency vulnerability auditing.

## Project Structure

```text
policy-pulse-ui/
├── .github/workflows/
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
- Java and the backend microservices
- Docker for containerized execution

### Clone the Repository

```bash
git clone https://github.com/siva-sai-udaygiri/policy-pulse-ui.git
cd policy-pulse-ui
```

### Install Dependencies

```bash
npm ci
```

### Start the Application

```bash
npm run dev
```

Open:

http://localhost:5173

## Backend Configuration

| Service | Default Port | API Route |
|---|---:|---|
| Policy Service | 8080 | `/api/policies` |
| Billing Service | 8081 | `/api/payments` |
| Customer Service | 8082 | `/customer/graphql` |
| Notification Service | 8083 | `/api/notifications` |
| React UI | 5173 | `/` |

Use `.env.example` to configure local environment overrides.

Do not store credentials or secret keys in frontend environment variables.

## Testing and Code Quality

```bash
npm run lint
npm test
npm run build
npm audit --audit-level=high
```

Additional verification commands:

| Command | Purpose |
|---|---|
| `npm run test:browser` | Browser tests using controlled API responses |
| `npm run test:stack` | End-to-end testing against the running local stack |
| `npm run test:gateway` | Nginx routing and security-header verification |

Detailed verification documentation is available in the `docs` directory.

## Docker

Build the frontend container:

```bash
docker build -t policy-pulse-ui .
```

Nginx serves the compiled React application and proxies API requests to the backend services. The container requires access to the configured upstream services.

## Continuous Integration

GitHub Actions supports automated dependency installation, security auditing, linting, test execution, production builds, and artifact generation.

## Security and Development Notes

- Payment processing uses provider tokens rather than collecting raw card details.
- Local sandbox payments and notifications can simulate external operations.
- Backend credentials remain outside the browser.
- Production exposure requires appropriate authentication, authorization, and infrastructure configuration.

## Project Objective

Policy Pulse demonstrates full-stack software engineering through independently maintained microservices, distributed communication, insurance business workflows, automated testing, and containerized application delivery.
