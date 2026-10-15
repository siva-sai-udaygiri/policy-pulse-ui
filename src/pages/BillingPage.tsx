import { useCallback, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { errorMessage, http } from "../api/http";
import { billingUrl, type Payment } from "../api/services";
import { Feedback, Status } from "../components/Shared";
import { dateTime, money } from "../format";
import { useRemote } from "../hooks/useRemote";

type CreateDraft = { policyId: number; amount: number; dueDate: string; key: string };
const draftStorageKey = "policy-pulse.pending-payment";
function readDraft(): CreateDraft | null {
  try {
    const draft = JSON.parse(
      sessionStorage.getItem(draftStorageKey) || "null",
    ) as CreateDraft | null;
    return draft &&
      typeof draft.key === "string" &&
      draft.policyId > 0 &&
      draft.amount > 0 &&
      typeof draft.dueDate === "string"
      ? draft
      : null;
  } catch {
    return null;
  }
}

export default function BillingPage() {
  const [params, setParams] = useSearchParams();
  const policyId = params.get("policyId") || "";
  const paymentId = params.get("paymentId") || "";
  const [draft, setDraft] = useState(readDraft);
  const [form, setForm] = useState(() => ({
    policyId: policyId || String(draft?.policyId || ""),
    amount: draft ? String(draft.amount) : "",
    dueDate: draft?.dueDate || "",
  }));
  const [lookup, setLookup] = useState(policyId || paymentId);
  const [lookupType, setLookupType] = useState(paymentId ? "payment" : "policy");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const actionPending = useRef(false);
  const [processId, setProcessId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("");
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (policyId)
        return http<Payment[]>(billingUrl(`?policyId=${encodeURIComponent(policyId)}`), { signal });
      if (paymentId)
        return [await http<Payment>(billingUrl(`/${encodeURIComponent(paymentId)}`), { signal })];
      return [];
    },
    [policyId, paymentId],
  );
  const result = useRemote(load);

  async function perform(action: () => Promise<void>) {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await action();
      result.reload();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  function create(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      const body = {
        policyId: Number(form.policyId),
        amount: Number(form.amount),
        dueDate: form.dueDate,
      };
      const sameRequest =
        draft?.policyId === body.policyId &&
        draft?.amount === body.amount &&
        draft?.dueDate === body.dueDate;
      const key = sameRequest ? draft.key : crypto.randomUUID();
      const pendingDraft = { ...body, key };
      setDraft(pendingDraft);
      try {
        sessionStorage.setItem(draftStorageKey, JSON.stringify(pendingDraft));
      } catch {
        /* In-memory key still protects retries in this tab. */
      }
      const payment = await http<Payment>(billingUrl(), {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body,
      });
      setDraft(null);
      try {
        sessionStorage.removeItem(draftStorageKey);
      } catch {
        /* Storage can be disabled. */
      }
      setForm({ policyId: form.policyId, amount: "", dueDate: "" });
      setParams({ policyId: String(payment.policyId) });
      setLookup(String(payment.policyId));
      setLookupType("policy");
      setSuccess(`Payment #${payment.id} created. Use Process payment to collect the premium.`);
    });
  }
  return (
    <section>
      <div className="pageHeading">
        <div>
          <p className="eyebrow">Premium collection</p>
          <h1>Billing</h1>
          <p>Create scheduled payments, collect premiums, and follow payment status.</p>
        </div>
        <button
          disabled={busy || result.loading || (!policyId && !paymentId)}
          onClick={result.reload}
        >
          Refresh
        </button>
      </div>
      <form className="panel" onSubmit={create}>
        <h2>Create payment</h2>
        <p className="muted">
          This creates a payment record. A payment is collected only when you choose to process it.
        </p>
        <fieldset className="formGrid" disabled={busy}>
          <label>
            Policy ID
            <input
              type="number"
              min="1"
              step="1"
              required
              value={form.policyId}
              onChange={(e) => setForm({ ...form, policyId: e.target.value })}
            />
          </label>
          <label>
            Amount (USD)
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </label>
          <label>
            Due date
            <input
              type="date"
              required
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </label>
        </fieldset>
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Create payment"}
        </button>
      </form>
      <Feedback error={error || result.error} success={success} />
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setParams({ [lookupType === "policy" ? "policyId" : "paymentId"]: lookup });
        }}
      >
        <label>
          Find by
          <select value={lookupType} onChange={(e) => setLookupType(e.target.value)}>
            <option value="policy">Policy ID</option>
            <option value="payment">Payment ID</option>
          </select>
        </label>
        <label>
          {lookupType === "policy" ? "Policy" : "Payment"} ID
          <input
            type="number"
            min="1"
            step="1"
            required
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
          />
        </label>
        <button disabled={busy}>Find payments</button>
      </form>
      {!policyId && !paymentId && (
        <div className="empty panel">
          Enter a policy ID to view its payments, or look up an individual payment.
        </div>
      )}
      {result.loading && <p role="status">Loading payments…</p>}
      {!result.loading && result.data && (policyId || paymentId) && (
        <>
          <h2>{policyId ? `Payments for policy #${policyId}` : `Payment #${paymentId}`}</h2>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Payment</th>
                  <th>Amount</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Details</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <strong>#{payment.id}</strong>
                      <small>Policy #{payment.policyId}</small>
                    </td>
                    <td>{money(payment.amount)}</td>
                    <td>{payment.dueDate}</td>
                    <td>
                      <Status value={payment.status} />
                    </td>
                    <td>
                      <small>Updated {dateTime(payment.updatedAt)}</small>
                      <small>{payment.retryCount} retries</small>
                      {payment.failureReason && (
                        <span className="errorText">{payment.failureReason}</span>
                      )}
                      {payment.gatewayTransactionId && (
                        <small className="mono">{payment.gatewayTransactionId}</small>
                      )}
                    </td>
                    <td>
                      {payment.status === "FAILED" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void perform(async () => {
                              await http<Payment>(billingUrl(`/${payment.id}/retry`), {
                                method: "POST",
                              });
                              setSuccess(`Payment #${payment.id} is ready to process again.`);
                            })
                          }
                        >
                          Prepare retry
                        </button>
                      )}
                      {payment.status === "PENDING" && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            setProcessId(payment.id);
                            setPaymentMethod("");
                          }}
                        >
                          Process payment
                        </button>
                      )}
                      {payment.status === "PAID" && <span className="muted">Complete</span>}
                      {processId === payment.id && payment.status === "PENDING" && (
                        <form
                          className="confirmation"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void perform(async () => {
                              const updated = await http<Payment>(
                                billingUrl(`/${payment.id}/process`),
                                {
                                  method: "POST",
                                  body: { paymentMethodId: paymentMethod.trim() },
                                  timeoutMs: 30_000,
                                },
                              );
                              setProcessId(null);
                              setPaymentMethod("");
                              setSuccess(
                                `Payment #${updated.id}: ${updated.status.toLowerCase()}.`,
                              );
                            });
                          }}
                        >
                          <label>
                            Payment method ID
                            <input
                              required
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value)}
                              placeholder="pm_…"
                              disabled={busy}
                            />
                          </label>
                          <p className="muted">
                            Use a token from your payment provider. Do not enter card details.
                          </p>
                          <div className="actions">
                            <button className="primary" disabled={busy}>
                              Collect {money(payment.amount)}
                            </button>
                            <button
                              type="button"
                              onClick={() => setProcessId(null)}
                              disabled={busy}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
                {!result.data.length && (
                  <tr>
                    <td colSpan={6} className="empty">
                      No payments found for this policy.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
