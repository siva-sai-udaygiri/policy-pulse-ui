// Real local-stack test. Requires sandbox Billing and local Notification providers.
// Creates uniquely named records and retains them, downloads, and screenshots for inspection.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const origin = new URL(process.env.STACK_URL || "http://localhost:5173");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname), "Local stack only");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stamp = Date.now().toString(36);
const policyNumber = `BROWSER-${stamp}`;
const customerNumber = `BROWSER-${stamp}`;
const artifacts = join(root, ".browser-artifacts", `stack-${stamp}`);
const downloads = join(artifacts, "downloads");
await mkdir(downloads, { recursive: true });
const documentPath = join(artifacts, "policy-document.txt");
const documentContents = `Policy Pulse browser verification ${stamp}\n`;
await writeFile(documentPath, documentContents);
const executable =
  process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
await access(executable);
const profile = await mkdtemp(join(tmpdir(), "policy-pulse-stack-browser-"));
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
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
async function eventually(check, label, timeout = 30_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (browserError) throw browserError;
    if (await check()) return;
    await delay(200);
  }
  throw new Error(`Timed out: ${label}`);
}
let socket;
let command;
let evaluate;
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
  await new Promise((done, reject) => {
    socket.onopen = done;
    socket.onerror = reject;
  });
  const waiting = new Map();
  const exceptions = [];
  let sequence = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown")
      exceptions.push(message.params.exceptionDetails);
    if (message.id && waiting.has(message.id)) {
      const pending = waiting.get(message.id);
      waiting.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    }
  };
  command = (method, params = {}) =>
    new Promise((done, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 15_000);
      waiting.set(id, { resolve: done, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  evaluate = async (expression) => {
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
  const bodyText = () => evaluate("document.body?.innerText ?? ''");
  const waitText = (value) => eventually(async () => (await bodyText()).includes(value), value);
  const click = (label, row = "") =>
    eventually(
      () =>
        evaluate(`(() => {
    const scope = ${JSON.stringify(row)} ? [...document.querySelectorAll('tr')].find(e => e.innerText.includes(${JSON.stringify(row)})) : document;
    const control = [...(scope?.querySelectorAll('button,a') || [])].find(e => e.textContent.trim() === ${JSON.stringify(label)});
    if (!control || control.disabled) return false;
    control.click();
    return true;
  })()`),
      `enabled control: ${label}`,
    );
  const fill = (label, value, scope = "document") =>
    evaluate(`(() => {
    const parent = [...${scope}.querySelectorAll('label')].find(e => e.firstChild?.textContent.trim() === ${JSON.stringify(label)});
    const input = parent?.querySelector('input');
    if (!input) throw Error('Missing field: ' + ${JSON.stringify(label)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', {bubbles:true}));
  })()`);
  const navigate = async (path, expected) => {
    await command("Page.navigate", { url: new URL(path, origin).href });
    await waitText(expected);
  };
  const api = (path) =>
    evaluate(`(async () => {
    const response = await fetch(${JSON.stringify(path)});
    if (!response.ok) throw Error('API ' + response.status + ': ' + await response.text());
    return response.json();
  })()`);
  await command("Runtime.enable");
  await command("Page.enable");
  await command("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1100,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate("/policies", "Create policy");
  await fill("Policy number", policyNumber);
  await fill("Holder name", "Browser Smoke");
  await fill("Premium (USD)", "125.00");
  await click("Create policy");
  await waitText("Policy created.");
  const policy = (
    await api(`/api/policies?policyNumber=${policyNumber}&page=0&size=10`)
  ).content.find((p) => p.policyNumber === policyNumber);
  assert.ok(policy?.id);
  console.log(`Created policy #${policy.id} through UI.`);

  await navigate("/customers", "Create customer");
  await fill("Customer number", customerNumber);
  await fill("First name", "Browser");
  await fill("Last name", "Smoke");
  await fill("Email", `browser-${stamp}@example.test`);
  await fill("Phone number", "+15550100001");
  await click("Create customer");
  await waitText("Customer created.");
  await eventually(() => evaluate("!!document.querySelector('tbody')"), "customer list");
  for (let page = 0; !(await bodyText()).includes(customerNumber); page++) {
    assert.ok(page < 100, "Created customer should be within 100 pages");
    await click("Next");
    await waitText(`Page ${page + 2} of`);
    await eventually(() => evaluate("!!document.querySelector('tbody')"), "customer page");
  }
  const customerId = await evaluate(
    `Number([...document.querySelectorAll('tr')].find(e => e.innerText.includes(${JSON.stringify(customerNumber)})).innerText.match(/#([0-9]+)/)[1])`,
  );
  assert.ok(customerId > 0);
  await click("Preferences & policies", customerNumber);
  await waitText("Save preferences");
  await evaluate(`for (const label of document.querySelectorAll('label.checkbox')) {
    const input = label.querySelector('input');
    if (!input.checked) input.click();
  }`);
  await click("Save preferences");
  await waitText("Notification preferences saved.");
  await fill("Policy ID", String(policy.id));
  await click("Link policy");
  await waitText("Policy linked to customer.");
  console.log(
    `Created customer #${customerId}, enabled channels, and linked policy through GraphQL UI.`,
  );

  await navigate("/policies", policyNumber);
  await command("DOM.enable");
  const { root: dom } = await command("DOM.getDocument");
  const { nodeId } = await command("DOM.querySelector", {
    nodeId: dom.nodeId,
    selector: `input[aria-label="Upload document for ${policyNumber}"]`,
  });
  assert.ok(nodeId);
  await command("DOM.setFileInputFiles", { nodeId, files: [documentPath] });
  await waitText("Document uploaded.");
  await click("Download", policyNumber);
  await waitText("Document downloaded.");
  let downloaded;
  await eventually(async () => {
    downloaded = (await readdir(downloads)).find((name) => !name.endsWith(".crdownload"));
    return !!downloaded;
  }, "document download");
  assert.equal(await readFile(join(downloads, downloaded), "utf8"), documentContents);
  console.log("Document upload and byte-identical download passed.");

  await navigate(`/billing?policyId=${policy.id}`, "Create payment");
  await fill("Amount (USD)", "125.00");
  await fill("Due date", new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
  await click("Create payment");
  await waitText("created. Use Process payment");
  await waitText("Process payment");
  const payments = await api(`/api/payments?policyId=${policy.id}`);
  assert.equal(payments.length, 1);
  await click("Process payment");
  await fill("Payment method ID", "pm_sandbox_browser");
  await click("Collect $125.00");
  await waitText(`Payment #${payments[0].id}: paid.`);
  const paid = await api(`/api/payments/${payments[0].id}`);
  assert.equal(paid.status, "PAID");
  console.log(`Payment #${paid.id} created and processed using sandbox gateway.`);

  let notifications;
  await eventually(
    async () => {
      notifications = (await api(`/api/notifications?customerId=${customerId}&page=0&size=100`))
        .content;
      return ["DOCUMENT_UPLOADED", "payment.created", "payment.paid"].every((type) =>
        ["EMAIL", "SMS"].every((channel) =>
          notifications.some(
            (n) => n.notificationType === type && n.channel === channel && n.status === "SENT",
          ),
        ),
      );
    },
    "Kafka events resolved through Customer Service and delivered on both channels",
    60_000,
  );
  assert.equal(
    new Set(notifications.map((n) => `${n.sourceEventId}/${n.customerId}/${n.channel}`)).size,
    notifications.length,
  );
  await navigate(`/notifications?customerId=${customerId}`, "DOCUMENT_UPLOADED");
  await waitText("payment.paid");
  await click("Details");
  await waitText("Source event");
  const screenshot = await command("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
  });
  await writeFile(join(artifacts, "notifications.png"), Buffer.from(screenshot.data, "base64"));
  await navigate("/", "Active customers");
  await waitText(policyNumber);
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.ok(
    await evaluate("document.documentElement.scrollWidth <= window.innerWidth"),
    "Mobile viewport fits",
  );
  const mobile = await command("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
  });
  await writeFile(join(artifacts, "mobile-overview.png"), Buffer.from(mobile.data, "base64"));
  assert.deepEqual(exceptions, [], "No uncaught browser exceptions");
  await writeFile(
    join(artifacts, "result.json"),
    JSON.stringify(
      {
        origin: origin.href,
        policyNumber,
        policyId: policy.id,
        customerId,
        paymentId: paid.id,
        notificationIds: notifications.map((n) => n.id),
        checks: [
          "policy-create",
          "customer-create",
          "preferences",
          "policy-link",
          "document-upload-download",
          "sandbox-payment",
          "kafka-delivery-both-channels",
          "notification-details",
          "mobile-layout",
        ],
      },
      null,
      2,
    ),
  );
  console.log(`Real-stack browser smoke passed. Artifacts: ${artifacts}`);
} catch (error) {
  if (evaluate) {
    try {
      await writeFile(
        join(artifacts, "failure-page.txt"),
        await evaluate("document.body.innerText"),
      );
    } catch {
      /* Keep the original failure. */
    }
  }
  throw error;
} finally {
  if (socket?.readyState === WebSocket.OPEN && command) {
    try {
      await command("Browser.close");
    } catch {
      /* Browser may close before acknowledging. */
    }
    socket.close();
  }
  browser.kill();
  if (
    dirname(resolve(profile)) === resolve(tmpdir()) &&
    profile.split(sep).at(-1).startsWith("policy-pulse-stack-browser-")
  )
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(
      () => {},
    );
}
