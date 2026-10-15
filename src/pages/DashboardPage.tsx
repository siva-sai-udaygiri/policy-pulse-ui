import { Link } from "react-router-dom";
import { http, errorMessage } from "../api/http";
import {
  graphql,
  notificationUrl,
  policyUrl,
  type Notification,
  type Page,
  type Policy,
} from "../api/services";
import { Status } from "../components/Shared";
import { dateTime, money } from "../format";
import { useRemote } from "../hooks/useRemote";

async function loadDashboard(signal: AbortSignal) {
  const [policies, activePolicies, customers, notifications, pending, failed] =
    await Promise.allSettled([
      http<Page<Policy>>(policyUrl("?size=5&sortBy=createdAt&sortDir=desc"), { signal }),
      http<Page<Policy>>(policyUrl("/search?status=ACTIVE&size=1"), { signal }),
      graphql<{ customers: { totalElements: number } }>(
        "query Dashboard { customers(size: 1, status: ACTIVE) { totalElements } }",
        {},
        { signal },
      ),
      http<Page<Notification>>(notificationUrl("?size=5"), { signal }),
      http<Page<Notification>>(notificationUrl("?status=PENDING&size=1"), { signal }),
      http<Page<Notification>>(notificationUrl("?status=FAILED&size=1"), { signal }),
    ]);
  return {
    policies,
    notifications,
    metrics: [
      {
        label: "Active policies",
        value: activePolicies.status === "fulfilled" ? activePolicies.value.totalElements : null,
        error: activePolicies.status === "rejected" ? errorMessage(activePolicies.reason) : "",
        to: "/policies",
      },
      {
        label: "Active customers",
        value: customers.status === "fulfilled" ? customers.value.customers.totalElements : null,
        error: customers.status === "rejected" ? errorMessage(customers.reason) : "",
        to: "/customers",
      },
      {
        label: "Pending notifications",
        value: pending.status === "fulfilled" ? pending.value.totalElements : null,
        error: pending.status === "rejected" ? errorMessage(pending.reason) : "",
        to: "/notifications?status=PENDING",
      },
      {
        label: "Failed notifications",
        value: failed.status === "fulfilled" ? failed.value.totalElements : null,
        error: failed.status === "rejected" ? errorMessage(failed.reason) : "",
        to: "/notifications?status=FAILED",
      },
    ],
    fetchedAt: new Date().toLocaleTimeString(),
  };
}

export default function DashboardPage() {
  const { data, loading, reload } = useRemote(loadDashboard);
  return (
    <section>
      <div className="pageHeading">
        <div>
          <p className="eyebrow">Your workspace</p>
          <h1>Policy overview</h1>
          <p>A live view of your portfolio, customers, and notification delivery.</p>
        </div>
        <button onClick={reload} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {loading && <p role="status">Loading the latest activity…</p>}
      {data && (
        <>
          <div className="grid metrics">
            {data.metrics.map((metric) => (
              <Link className="card metricCard" to={metric.to} key={metric.label}>
                <div className="cardTitle">{metric.label}</div>
                <div className="cardValue">
                  {metric.value == null ? "Unavailable" : metric.value.toLocaleString()}
                </div>
                <div className="cardMeta">{metric.error || "View records →"}</div>
              </Link>
            ))}
          </div>
          <p className="muted timestamp">Last refreshed {data.fetchedAt}</p>
          <div className="twoColumns dashboardColumns">
            <div className="panel">
              <div className="sectionHeading">
                <h2>Recent policies</h2>
                <Link to="/policies">View all</Link>
              </div>
              {data.policies.status === "rejected" ? (
                <p className="feedback error" role="alert">
                  {errorMessage(data.policies.reason)}
                </p>
              ) : (
                <>
                  {data.policies.value.content.length ? (
                    <ul className="activityList">
                      {data.policies.value.content.map((policy) => (
                        <li key={policy.id}>
                          <div>
                            <strong>{policy.policyNumber}</strong>
                            <small>
                              {policy.holderName} · {money(policy.premium)}
                            </small>
                          </div>
                          <Status value={policy.status} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="empty">
                      Your policies will appear here.{" "}
                      <Link to="/policies">Create your first policy</Link>.
                    </p>
                  )}
                  <p className="muted">
                    {data.policies.value.totalElements} policies in your portfolio
                  </p>
                </>
              )}
            </div>
            <div className="panel">
              <div className="sectionHeading">
                <h2>Notification activity</h2>
                <Link to="/notifications">View all</Link>
              </div>
              {data.notifications.status === "rejected" ? (
                <p className="feedback error" role="alert">
                  {errorMessage(data.notifications.reason)}
                </p>
              ) : data.notifications.value.content.length ? (
                <ul className="activityList">
                  {data.notifications.value.content.map((notification) => (
                    <li key={notification.id}>
                      <div>
                        <strong>{notification.notificationType}</strong>
                        <small>
                          {notification.channel} · {dateTime(notification.createdAt)}
                        </small>
                      </div>
                      <Status value={notification.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty">
                  No notifications yet. Link customers to policies and set their preferences to
                  receive updates.
                </p>
              )}
            </div>
          </div>
        </>
      )}
      <div className="panel gettingStarted">
        <h2>Manage the full policy journey</h2>
        <div className="workflow">
          <Link to="/policies">
            <span>01</span>Create a policy
          </Link>
          <Link to="/customers">
            <span>02</span>Link a customer
          </Link>
          <Link to="/billing">
            <span>03</span>Collect a premium
          </Link>
          <Link to="/notifications">
            <span>04</span>Track delivery
          </Link>
        </div>
      </div>
    </section>
  );
}
