// Optional browser verification against contract fixtures; does not contact real services.
// Run after npm run build. Set EDGE_PATH to an Edge/Chromium executable if needed.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const artifacts = join(root, ".browser-artifacts");
const executable =
  process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
await access(executable);
await access(join(dist, "index.html"));
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "policy-pulse-ui-smoke-"));
const now = "2026-09-29T12:00:00Z";
const policy = {
  id: 1,
  policyNumber: "PP-1001",
  holderName: "Jordan Chen",
  status: "ACTIVE",
  premium: 125,
  hasDocument: true,
  createdAt: now,
  updatedAt: now,
};
const customer = {
  id: "7",
  customerNumber: "C-1007",
  firstName: "Jordan",
  lastName: "Chen",
  email: "jordan@example.test",
  phoneNumber: "+15550100007",
  status: "ACTIVE",
  preferences: { emailNotifications: true, smsNotifications: false, preferredLanguage: "ENGLISH" },
  policies: [{ id: "1", policyId: "1", relationshipType: "PRIMARY_HOLDER" }],
};
const notifications = [
  {
    id: 21,
    sourceEventId: "8f849835-8dc0-409a-8e1a-799271209f63",
    customerId: 7,
    notificationType: "payment.paid",
    destination: "j***@example.test",
    channel: "EMAIL",
    status: "FAILED",
    retryCount: 5,
    providerMessageId: null,
    failureReason: "Provider unavailable",
    createdAt: now,
    updatedAt: now,
    sentAt: null,
    nextAttemptAt: null,
  },
  {
    id: 22,
    sourceEventId: "1a055145-1ffa-4b6f-bfa0-90aecc6fc66b",
    customerId: 7,
    notificationType: "policy.document.uploaded",
    destination: "j***@example.test",
    channel: "EMAIL",
    status: "FAILED",
    retryCount: 1,
    providerMessageId: null,
    failureReason: "Provider unavailable",
    createdAt: now,
    updatedAt: now,
    sentAt: null,
    nextAttemptAt: "2026-09-29T13:00:00Z",
  },
];
const payments = [];
const createKeys = [];
let customerUnavailable = false;
let serverError;
const page = (content) => ({
  content,
  number: 0,
  page: 0,
  size: 10,
  totalPages: content.length ? 1 : 0,
  totalElements: content.length,
});
const json = (response, body, status = 200) => {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
};
const bodyOf = async (request) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
};
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname.startsWith("/api/policies")) return json(response, page([policy]));
    if (url.pathname === "/customer/graphql") {
      if (customerUnavailable)
        return json(response, { message: "Customer Service unavailable" }, 503);
      const body = await bodyOf(request);
      if (body.query.includes("setCustomerPreferences")) {
        customer.preferences = body.variables.input;
        return json(response, { data: { setCustomerPreferences: { id: "1" } } });
      }
      if (body.query.includes("linkPolicyToCustomer"))
        return json(response, { data: { linkPolicyToCustomer: { id: "2" } } });
      return json(response, {
        data: body.query.includes("customersByPolicyId")
          ? { customersByPolicyId: [customer] }
          : { customers: page([customer]) },
      });
    }
    if (url.pathname === "/api/payments") {
      if (request.method === "POST") {
        const body = await bodyOf(request);
        createKeys.push(request.headers["idempotency-key"]);
        if (createKeys.length === 1)
          return json(response, { message: "Billing temporarily unavailable" }, 503);
        const payment = {
          ...body,
          id: 31,
          status: "PENDING",
          retryCount: 0,
          gatewayTransactionId: null,
          failureReason: null,
          createdAt: now,
          updatedAt: now,
        };
        payments.push(payment);
        return json(response, payment, 201);
      }
      return json(response, payments);
    }
    if (url.pathname === "/api/notifications")
      return json(
        response,
        page(
          notifications.filter(
            (item) =>
              !url.searchParams.get("status") || item.status === url.searchParams.get("status"),
          ),
        ),
      );
    if (url.pathname.startsWith("/api/notifications/")) {
      const notification = notifications.find(
        (item) => item.id === Number(url.pathname.split("/")[3]),
      );
      assert.ok(notification);
      if (url.pathname.endsWith("/retry")) {
        assert.equal(notification.nextAttemptAt, null);
        notification.status = "PENDING";
        notification.nextAttemptAt = now;
      }
      return json(response, notification);
    }
    if (url.pathname.startsWith("/api/"))
      return json(response, { message: "Unknown fixture route" }, 404);
    const file = url.pathname.startsWith("/assets/")
      ? resolve(dist, `.${url.pathname}`)
      : join(dist, "index.html");
    assert.ok(file.startsWith(dist + sep));
    const bytes = await readFile(file);
    response.writeHead(200, {
      "Content-Type":
        { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" }[extname(file)] ||
        "application/octet-stream",
    });
    response.end(bytes);
  } catch (error) {
    serverError = error;
    json(response, { message: "Fixture failure" }, 500);
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = spawn(
  executable,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
let browserError;
browser.on("error", (error) => {
  browserError = error;
});
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function eventually(check, label, timeout = 15_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (browserError) throw browserError;
    if (await check()) return;
    await delay(100);
  }
  throw new Error(`Timed out: ${label}`);
}
let socket;
let command;
try {
  let debugPort;
  await eventually(async () => {
    try {
      debugPort = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0];
      return !!debugPort;
    } catch {
      return false;
    }
  }, "browser startup");
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  socket = new WebSocket(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let sequence = 0;
  const waiting = new Map();
  const exceptions = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown")
      exceptions.push(message.params.exceptionDetails.text);
    if (message.id && waiting.has(message.id)) {
      const pending = waiting.get(message.id);
      waiting.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    }
  };
  command = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 15_000);
      waiting.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const response = await command("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.exceptionDetails)
      throw new Error(
        response.exceptionDetails.exception?.description || response.exceptionDetails.text,
      );
    return response.result.value;
  };
  const text = () => evaluate("document.body.innerText");
  const waitText = (value) => eventually(async () => (await text()).includes(value), value);
  const click = (label) =>
    eventually(
      () =>
        evaluate(
          `(() => { const element = [...document.querySelectorAll('button,a')].find(e => e.textContent.trim() === ${JSON.stringify(label)}); if (!element || element.disabled) return false; element.click(); return true; })()`,
        ),
      `enabled control: ${label}`,
    );
  const fill = (label, value) =>
    evaluate(
      `(() => { const parent = [...document.querySelectorAll('label')].find(e => e.firstChild?.textContent.trim() === ${JSON.stringify(label)}); const input = parent?.querySelector('input'); if (!input) throw Error('Missing field: ' + ${JSON.stringify(label)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event('input', {bubbles:true})); })()`,
    );
  await command("Runtime.enable");
  await command("Page.enable");
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1100,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await command("Page.navigate", { url: origin });
  await waitText("PP-1001");
  await waitText("payment.paid");
  assert.ok((await text()).includes("Active customers"));
  const screenshot = await command("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
  });
  await writeFile(join(artifacts, "overview.png"), Buffer.from(screenshot.data, "base64"));
  await click("Policies");
  await waitText("PP-1001");
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('button')].find(e => e.textContent === 'Download').disabled",
    ),
    false,
  );
  await click("Customers");
  await waitText("Jordan Chen");
  await click("Preferences & policies");
  await waitText("Save preferences");
  await click("Save preferences");
  await waitText("Notification preferences saved.");
  await click("Billing");
  await waitText("Create payment");
  await fill("Policy ID", "1");
  await fill("Amount (USD)", "125.00");
  await fill("Due date", "2026-12-01");
  await click("Create payment");
  await waitText("Billing temporarily unavailable");
  await command("Page.reload");
  await waitText("Create payment");
  await eventually(
    () => evaluate("[...document.querySelectorAll('input')].some(e => e.value === '125')"),
    "payment draft restored",
  );
  await click("Create payment");
  await waitText("Payment #31 created");
  assert.equal(createKeys.length, 2);
  assert.ok(createKeys[0]);
  assert.equal(createKeys[0], createKeys[1]);
  await click("Notifications");
  await waitText("payment.paid");
  await waitText("Next attempt");
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('button')].filter(e => e.textContent === 'Retry delivery').length",
    ),
    1,
  );
  await click("Retry delivery");
  await waitText("Notification #21 queued for retry.");
  await click("Details");
  await waitText("Source event");
  assert.ok((await text()).includes("j***@example.test"));
  customerUnavailable = true;
  await click("Overview");
  await waitText("Customer Service unavailable");
  assert.ok((await text()).includes("PP-1001"));
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.ok(
    await evaluate("document.documentElement.scrollWidth <= window.innerWidth"),
    "mobile layout should fit viewport",
  );
  const mobile = await command("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
  });
  await writeFile(join(artifacts, "mobile-overview.png"), Buffer.from(mobile.data, "base64"));
  assert.deepEqual(exceptions, [], "no uncaught browser exceptions");
  if (serverError) throw serverError;
  console.log(
    "Browser smoke passed: dashboard, document availability, customer preferences, payment recovery/idempotency, terminal notification retry, partial outage, and mobile layout.",
  );
  console.log(`Screenshots: ${artifacts}`);
} finally {
  if (socket?.readyState === WebSocket.OPEN && command) {
    try {
      await command("Browser.close");
    } catch {
      /* Browser may close its socket before acknowledging. */
    }
    socket.close();
  }
  browser.kill();
  await new Promise((resolve) => server.close(resolve));
  // Only remove the exact temporary profile created above, after verifying its parent.
  if (
    dirname(resolve(profile)) === resolve(tmpdir()) &&
    profile.split(sep).at(-1).startsWith("policy-pulse-ui-smoke-")
  ) {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(
      () => {},
    );
  }
}
