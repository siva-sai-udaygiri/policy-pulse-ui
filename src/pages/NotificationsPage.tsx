import { useCallback, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { errorMessage, http } from "../api/http";
import { notificationUrl, type Notification, type Page } from "../api/services";
import { Feedback, Pagination, Status } from "../components/Shared";
import { dateTime } from "../format";
import { useRemote } from "../hooks/useRemote";

export default function NotificationsPage() {
  const [params, setParams] = useSearchParams();
  const customerId = params.get("customerId") || "";
  const [customerFilter, setCustomerFilter] = useState(customerId);
  const [status, setStatus] = useState(params.get("status") || "");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Notification | null>(null);
  const [busy, setBusy] = useState(false);
  const actionPending = useRef(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const load = useCallback(
    (signal: AbortSignal) => {
      const query = new URLSearchParams({ page: String(page), size: "10" });
      if (status) query.set("status", status);
      if (customerId) query.set("customerId", customerId);
      return http<Page<Notification>>(notificationUrl(`?${query}`), { signal });
    },
    [page, status, customerId],
  );
  const result = useRemote(load);

  async function details(id: number) {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      setSelected(await http<Notification>(notificationUrl(`/${id}`)));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  async function retry(id: number) {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await http(notificationUrl(`/${id}/retry`), { method: "POST" });
      setSuccess(`Notification #${id} queued for retry.`);
      setSelected(null);
      result.reload();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="pageHeading">
        <div>
          <p className="eyebrow">Delivery center</p>
          <h1>Notifications</h1>
          <p>Track policy and payment updates sent to customers.</p>
        </div>
        <button disabled={result.loading || busy} onClick={result.reload}>
          Refresh
        </button>
      </div>
      <div className="toolbar">
        <label>
          Status
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All statuses</option>
            <option>PENDING</option>
            <option>SENT</option>
            <option>FAILED</option>
          </select>
        </label>
        <form
          className="searchForm"
          onSubmit={(e) => {
            e.preventDefault();
            setParams(customerFilter ? { customerId: customerFilter } : {});
            setPage(0);
          }}
        >
          <label>
            Customer ID
            <input
              type="number"
              min="1"
              step="1"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              placeholder="All customers"
            />
          </label>
          <button>Apply</button>
          {customerId && (
            <button
              type="button"
              onClick={() => {
                setParams({});
                setCustomerFilter("");
                setPage(0);
              }}
            >
              Clear customer
            </button>
          )}
        </form>
      </div>
      <Feedback error={error || result.error} success={success} />
      {result.loading && <p role="status">Loading notification history…</p>}
      {!result.loading && result.data && (
        <>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Notification</th>
                  <th>Customer</th>
                  <th>Channel</th>
                  <th>Status</th>
                  <th>Delivery</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.data.content.map((notification) => (
                  <tr key={notification.id}>
                    <td>
                      <strong>{notification.notificationType}</strong>
                      <small>
                        #{notification.id} · {dateTime(notification.createdAt)}
                      </small>
                    </td>
                    <td>#{notification.customerId}</td>
                    <td>
                      {notification.channel}
                      <small>{notification.destination}</small>
                    </td>
                    <td>
                      <Status value={notification.status} />
                    </td>
                    <td>
                      <small>Sent {dateTime(notification.sentAt)}</small>
                      <small>{notification.retryCount} retries</small>
                      {notification.nextAttemptAt && notification.status !== "SENT" && (
                        <small>Next attempt {dateTime(notification.nextAttemptAt)}</small>
                      )}
                      {notification.failureReason && (
                        <span className="errorText">{notification.failureReason}</span>
                      )}
                    </td>
                    <td>
                      <div className="actions compact">
                        <button disabled={busy} onClick={() => void details(notification.id)}>
                          Details
                        </button>
                        {notification.status === "FAILED" && !notification.nextAttemptAt && (
                          <button disabled={busy} onClick={() => void retry(notification.id)}>
                            Retry delivery
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!result.data.content.length && (
                  <tr>
                    <td colSpan={6} className="empty">
                      No notifications match these filters. Updates appear after policy or payment
                      events reach eligible customers.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={result.data.totalPages}
            totalElements={result.data.totalElements}
            onChange={setPage}
            disabled={busy}
          />
        </>
      )}
      {selected && (
        <div className="panel detailPanel">
          <div className="sectionHeading">
            <h2>Notification #{selected.id}</h2>
            <button disabled={busy} onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <dl className="details">
            <dt>Source event</dt>
            <dd className="mono">{selected.sourceEventId}</dd>
            <dt>Type</dt>
            <dd>{selected.notificationType}</dd>
            <dt>Customer / channel</dt>
            <dd>
              #{selected.customerId} / {selected.channel}
            </dd>
            <dt>Status</dt>
            <dd>
              <Status value={selected.status} />
            </dd>
            <dt>Destination</dt>
            <dd>{selected.destination}</dd>
            <dt>Provider reference</dt>
            <dd className="mono">{selected.providerMessageId || "—"}</dd>
            <dt>Created</dt>
            <dd>{dateTime(selected.createdAt)}</dd>
            <dt>Updated</dt>
            <dd>{dateTime(selected.updatedAt)}</dd>
            <dt>Sent</dt>
            <dd>{dateTime(selected.sentAt)}</dd>
            <dt>Retries</dt>
            <dd>{selected.retryCount}</dd>
            <dt>Next attempt</dt>
            <dd>{dateTime(selected.nextAttemptAt)}</dd>
            <dt>Failure reason</dt>
            <dd>{selected.failureReason || "—"}</dd>
          </dl>
        </div>
      )}
    </section>
  );
}
