# UI verification, 2026-10-06

Continued the current repositories and retained the existing React workflows, API clients, payment idempotency behavior, and browser test harnesses. Earlier browser artifacts from 2026-10-01 remain on disk.

## Changes in this resumed phase

- Updated the compatible transitive `source-map-js` dependency from 1.2.1 to 1.2.2. The initial audit reported one high severity advisory, [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q); the final audit reports zero vulnerabilities.
- Restricted nginx and Vite proxies to Policy REST, Billing REST, Notification REST, and the exact Customer GraphQL endpoint. No browser route forwards to internal assistant/MCP or management APIs. Nginx explicitly rejects these paths and unknown API paths.
- Fixed nginx security-header inheritance: location-level cache headers previously displaced the server's security headers on SPA and asset responses. Headers now share the server scope with a URI-based cache policy: immutable hashed assets, no-store API responses, no-cache SPA pages. See [nginx header inheritance](https://nginx.org/en/docs/http/ngx_http_headers_module.html).
- Added a read-only live gateway smoke test and a high/critical dependency audit gate to CI.
- Fixed browser test synchronization after notification retry: success feedback can render before the list refresh completes, so test clicks now wait for an enabled control and execute once. No application behavior was changed for this test race.

## Completed commands

Run from `D:\ReactApps\policy-pulse-ui` with Node.js 22.14.0 and npm 10.9.2:

| Command | Result |
| --- | --- |
| `npm.cmd update source-map-js --ignore-scripts` | Updated one dependency; zero audit findings |
| `npm.cmd run lint` | Passed |
| `npm.cmd test` | 12 passed, 0 failed, 0 skipped |
| `npm.cmd run build` | Passed; 56 modules transformed; JS 271.42 kB (84.09 kB gzip), CSS 7.92 kB (2.64 kB gzip) |
| `npm.cmd audit --json` | 0 vulnerabilities across all severities, including dev dependencies |
| `npm.cmd run test:browser` | Passed after synchronization fix: dashboard, document availability, customer preferences, payment retry after refresh with the same idempotency key, terminal notification retry, partial outage, mobile layout, no uncaught browser exceptions |

Desktop (1440 px) and mobile (390 px) fixture screenshots in `.browser-artifacts/overview.png` and `.browser-artifacts/mobile-overview.png` were visually inspected. The pages fit their viewports and preserve usable navigation and service failure states.

The first local build could not update an existing TypeScript cache under sandbox restrictions; rerunning with approved filesystem access succeeded. The initial npm advisory request required approved network access. The first fixture browser run exposed the synchronization issue described above; the corrected run passed.

## Running-stack checks

On 2026-10-07, the rebuilt Compose stack passed `npm.cmd run test:gateway`: SPA/assets security headers, application routing, no-store API responses, and all 14 forbidden routes were verified. `npm.cmd run test:stack` then passed real browser policy/customer creation, preferences, policy linking, byte-identical S3 document upload/download, sandbox payment, Kafka delivery through EMAIL/SMS, notification details and mobile layout, with no uncaught browser exceptions. Records: policy 5, customer 4, payment 4 and notifications 29–34. Artifacts and result JSON are in `.browser-artifacts/stack-muyrpsuo/`; desktop `notifications.png` and `mobile-overview.png` were visually inspected.

The first real-stack browser attempt exposed another test navigation race: `document.body` can temporarily be null immediately after `Page.navigate`. The body-text polling helper now returns an empty string until the body exists. The corrected run passed, and `npm.cmd run lint` was rerun successfully. This changed the test harness only; no production UI rebuild was required.

Browser checks create uniquely named local sandbox records and preserve them for inspection. They use local simulated providers and do not validate live Stripe/email/SMS credentials.

## Runtime boundaries

React continues to use REST and Customer GraphQL; no gRPC, Kafka, or internal AI/MCP credentials are shipped to the browser. The existing authenticated-ingress requirement remains; application-level sign-in is outside the current backend contracts. External payment/provider testing needs separately configured test credentials.
