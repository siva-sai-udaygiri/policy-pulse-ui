# Policy Pulse UI

React 19, TypeScript, and Vite workspace for all four Policy Pulse services.

## Implemented workflows

- Live dashboard with independent service failure states, current totals, recent policies, and notification activity.
- Policy create/update/delete, pagination, status filter, policy-number search, sorting, and document upload/download. Document availability follows the API's `hasDocument` field.
- Customer GraphQL create/update/delete, pagination/filter/sort, lookup by linked policy, policy relationships, email/SMS preferences, and language preference.
- Billing lookup by policy or payment ID, payment creation, provider-token processing, and failed-payment retries. Creation reuses an idempotency key after a failed request; the pending request survives refresh within the same browser tab when session storage is available.
- Notification history, customer/status filters, detail/status lookup, and retry requests. Delivery remains asynchronous; use Refresh to check a new result.
- Responsive navigation, accessible labels, clear loading/error/empty states, and connection diagnostics at `/api-demo`.

The browser uses REST and Customer GraphQL. Kafka and Notification gRPC stay behind the service boundary. No card numbers or server credentials are collected by this UI. Payment processing accepts an existing provider payment-method token; hosted card collection is not implemented.

## Run locally

Use Node.js 22.14+ and npm. On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm.ps1`.

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Start the backend services first (Policy 8080, Billing 8081, Customer 8082, Notification 8083). Copy `.env.example` to `.env.local` to override destinations.

| Browser path                   | Local destination                  |
| ------------------------------ | ---------------------------------- |
| `/api/policies`, `/api/health` | Policy, `localhost:8080`           |
| `/api/payments`                | Billing, `localhost:8081`          |
| `/customer/graphql`            | Customer, `localhost:8082/graphql` |
| `/api/notifications`           | Notification, `localhost:8083`     |

The proxy keeps browser requests on the same origin. Optional `VITE_*` service URL overrides are compiled into public assets and require backend CORS configuration for cross-origin requests. Never put secrets in `VITE_*` variables. Changing these variables requires rebuilding; changing the container's upstream variables does not.

## Verification

```sh
npm run lint
npm test
npm run build
npm audit --audit-level=high
```

Tests use Node's built-in runner and TypeScript stripping without extra test dependencies. They exercise API error contracts, multipart boundaries, payment headers, binary downloads, empty responses, timeouts, and cancellations. Build checks all TypeScript sources. These checks do not substitute for a running backend integration test.

`npm run test:browser` optionally launches a hidden Edge/Chromium browser against the built UI and local contract fixtures. It verifies navigation, document download availability, customer preferences, payment retry after refresh using the same idempotency key, terminal notification retries, partial service failure, and mobile layout. Build first; use `EDGE_PATH` to override the browser executable. Desktop/mobile screenshots are saved to the ignored `.browser-artifacts` directory. This check never calls the real backend services.

`npm run test:stack` launches the same hidden browser against the running local Compose stack at `http://localhost:5173` (override with `STACK_URL`, restricted to loopback hosts). Use the stack's sandbox Billing gateway and local Notification providers. The test creates a policy and customer through the UI, saves both channel preferences, links the policy, uploads and downloads a document with byte equality verification, creates and processes a sandbox payment, and waits for Kafka-driven document/payment notifications to reach SENT on both channels. It then checks notification details and mobile layout. Unique records are retained for inspection; screenshots, downloaded document, and record IDs are written to `.browser-artifacts/stack-<run>/`. This does not send real email/SMS or charge a real card when using the documented local stack.

`npm run test:gateway` checks the running container's nginx gateway at the same local stack URL: application API routing, static response security headers, immutable asset caching, no-store API caching, and 404 responses for internal AI/MCP, Actuator, and unknown API routes. It reads data only. The latest verification record is in [docs/VERIFICATION-2026-10-06.md](docs/VERIFICATION-2026-10-06.md).

Manual end-to-end check with the local stack:

1. Create a policy and note its ID.
2. Create a customer, select Preferences & policies, enable a channel with valid contact information, and link the policy.
3. Upload a policy document; refresh Notifications and verify its state. Download the same document from Policies.
4. Create a premium payment for that policy, then process it with a test provider payment-method token configured by Billing.
5. Refresh payments and notifications. Filter delivery history by the linked customer.
6. Stop Customer Service and refresh the dashboard: other service cards remain available. Restart it and refresh again.

Local notification provider mode may simulate delivery. A SENT state in that mode does not mean an external email or SMS was sent.

## Container

```sh
docker build -t policy-pulse-ui .
docker run --rm -p 8088:80 --network policy-pulse \
  -e POLICY_UPSTREAM=policy-api:8080 \
  -e BILLING_UPSTREAM=billing-service:8081 \
  -e CUSTOMER_UPSTREAM=customer-service:8082 \
  -e NOTIFICATION_UPSTREAM=notification-service:8083 \
  policy-pulse-ui
```

Nginx serves the SPA, supports direct route navigation, and proxies services through configurable upstream host/port variables. Upstream names must resolve on the container network when Nginx starts. `/healthz` checks static serving only; service availability appears in the dashboard. The example assumes a shared Docker network named `policy-pulse` already exists. Vite preview serves built files for inspection and is not the production API proxy.

Both nginx and the development proxy forward only the application paths in the table above. The container rejects `/internal`, `/actuator`, `/mcp`, and unknown `/api` or `/customer` routes. Internal assistant and MCP credentials belong in backend configuration; they must never be supplied to this browser application. Keep upstream service ports private in deployed environments.

The repository includes GitHub Actions for install, dependency audit (high and critical findings fail), lint, tests, production build, and artifact upload. The container is an internal application surface; put it behind your organization's authenticated ingress before public exposure. Application-level sign-in and role management are not present in the current backend contracts.
