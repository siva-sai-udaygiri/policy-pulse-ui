import { useCallback, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { errorMessage } from "../api/http";
import {
  customerFields,
  customerListQuery,
  graphql,
  type Customer,
  type CustomerPage,
  type Preferences,
} from "../api/services";
import { Feedback, Pagination, Status } from "../components/Shared";
import { useRemote } from "../hooks/useRemote";

const blank = {
  customerNumber: "",
  firstName: "",
  lastName: "",
  email: "",
  phoneNumber: "",
  status: "ACTIVE",
};
const defaultPreferences: Preferences = {
  emailNotifications: false,
  smsNotifications: false,
  preferredLanguage: "ENGLISH",
};

export default function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const policyId = params.get("policyId") || "";
  const [policyFilter, setPolicyFilter] = useState(policyId);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("id");
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [linkPolicyId, setLinkPolicyId] = useState("");
  const [relationship, setRelationship] = useState("PRIMARY_HOLDER");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actionPending = useRef(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const load = useCallback(
    async (signal: AbortSignal): Promise<CustomerPage> => {
      if (policyId) {
        const data = await graphql<{ customersByPolicyId: Customer[] }>(
          `query LinkedCustomers($policyId: ID!) { customersByPolicyId(policyId: $policyId) { ${customerFields} } }`,
          { policyId },
          { signal },
        );
        return {
          content: data.customersByPolicyId,
          page: 0,
          size: data.customersByPolicyId.length,
          totalPages: 1,
          totalElements: data.customersByPolicyId.length,
        };
      }
      const data = await graphql<{ customers: CustomerPage }>(
        customerListQuery,
        { page, status: status || null, sortBy, sortDir: "asc" },
        { signal },
      );
      return data.customers;
    },
    [page, status, sortBy, policyId],
  );
  const result = useRemote(load);

  async function perform(action: () => Promise<void>, message: string) {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await action();
      setSuccess(message);
      result.reload();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  function reset() {
    setForm(blank);
    setEditingId(null);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void perform(
      async () => {
        if (editingId) {
          const { firstName, lastName, email, phoneNumber, status } = form;
          await graphql(
            `
              mutation UpdateCustomer($id: ID!, $input: UpdateCustomerInput!) {
                updateCustomer(id: $id, input: $input) {
                  id
                }
              }
            `,
            { id: editingId, input: { firstName, lastName, email, phoneNumber, status } },
          );
          if (selected?.id === editingId) setSelected(null);
        } else {
          await graphql(
            `
              mutation CreateCustomer($input: CreateCustomerInput!) {
                createCustomer(input: $input) {
                  id
                }
              }
            `,
            { input: form },
          );
        }
        reset();
        setPage(0);
      },
      editingId
        ? "Customer updated."
        : "Customer created. Select the customer to set preferences and link a policy.",
    );
  }
  function select(customer: Customer) {
    setSelected(customer);
    setPreferences(customer.preferences || defaultPreferences);
    setLinkPolicyId(policyId);
    setError("");
    setSuccess("");
  }

  return (
    <section>
      <div className="pageHeading">
        <div>
          <p className="eyebrow">People & preferences</p>
          <h1>Customers</h1>
          <p>Connect customers to their policies and manage how they receive updates.</p>
        </div>
        <button onClick={result.reload} disabled={result.loading || busy}>
          Refresh
        </button>
      </div>
      <form className="panel" onSubmit={submit}>
        <h2>{editingId ? `Edit customer #${editingId}` : "Create customer"}</h2>
        <fieldset className="formGrid" disabled={busy}>
          <label>
            Customer number
            <input
              value={form.customerNumber}
              required
              maxLength={50}
              disabled={editingId !== null}
              onChange={(e) => setForm({ ...form, customerNumber: e.target.value })}
            />
          </label>
          <label>
            First name
            <input
              value={form.firstName}
              required
              maxLength={100}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
          </label>
          <label>
            Last name
            <input
              value={form.lastName}
              required
              maxLength={100}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={form.email}
              required
              maxLength={255}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            Phone number
            <input
              type="tel"
              value={form.phoneNumber}
              maxLength={30}
              onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
              placeholder="+1…"
            />
          </label>
          <label>
            Status
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option>ACTIVE</option>
              <option>INACTIVE</option>
            </select>
          </label>
        </fieldset>
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : editingId ? "Save customer" : "Create customer"}
          </button>
          {editingId && (
            <button type="button" onClick={reset} disabled={busy}>
              Cancel edit
            </button>
          )}
        </div>
      </form>
      <Feedback error={error || result.error} success={success} />
      <div className="toolbar">
        <label>
          Status
          <select
            value={status}
            disabled={!!policyId}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All statuses</option>
            <option>ACTIVE</option>
            <option>INACTIVE</option>
          </select>
        </label>
        <label>
          Sort
          <select
            value={sortBy}
            disabled={!!policyId}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(0);
            }}
          >
            <option value="id">Customer ID</option>
            <option value="firstName">First name</option>
            <option value="lastName">Last name</option>
            <option value="customerNumber">Customer number</option>
          </select>
        </label>
        <form
          className="searchForm"
          onSubmit={(e) => {
            e.preventDefault();
            setParams(policyFilter ? { policyId: policyFilter } : {});
            setPage(0);
          }}
        >
          <label>
            Linked policy ID
            <input
              type="number"
              min="1"
              step="1"
              value={policyFilter}
              onChange={(e) => setPolicyFilter(e.target.value)}
              placeholder="Any policy"
            />
          </label>
          <button>Find linked customers</button>
          {policyId && (
            <button
              type="button"
              onClick={() => {
                setParams({});
                setPolicyFilter("");
              }}
            >
              Clear
            </button>
          )}
        </form>
      </div>
      {policyId && <p className="muted">Showing all customers linked to policy #{policyId}.</p>}
      {result.loading && <p role="status">Loading customers…</p>}
      {!result.loading && result.data && (
        <>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>Preferences</th>
                  <th>Policies</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.data.content.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <strong>
                        {customer.firstName} {customer.lastName}
                      </strong>
                      <small>
                        {customer.customerNumber} · #{customer.id}
                      </small>
                    </td>
                    <td>
                      {customer.email}
                      <small>{customer.phoneNumber || "No phone number"}</small>
                    </td>
                    <td>
                      <Status value={customer.status} />
                    </td>
                    <td>
                      {customer.preferences ? (
                        <>
                          {customer.preferences.emailNotifications ? "Email on" : "Email off"}
                          <small>
                            {customer.preferences.smsNotifications ? "SMS on" : "SMS off"} ·{" "}
                            {customer.preferences.preferredLanguage}
                          </small>
                        </>
                      ) : (
                        "Not configured"
                      )}
                    </td>
                    <td>
                      {customer.policies.length
                        ? customer.policies.map((policy) => (
                            <small key={policy.id}>
                              #{policy.policyId} · {policy.relationshipType.replaceAll("_", " ")}
                            </small>
                          ))
                        : "No linked policies"}
                    </td>
                    <td>
                      <div className="actions compact">
                        <button disabled={busy} onClick={() => select(customer)}>
                          Preferences & policies
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setEditingId(customer.id);
                            setForm({
                              customerNumber: customer.customerNumber,
                              firstName: customer.firstName,
                              lastName: customer.lastName,
                              email: customer.email,
                              phoneNumber: customer.phoneNumber || "",
                              status: customer.status,
                            });
                          }}
                        >
                          Edit
                        </button>
                        <Link to={`/notifications?customerId=${customer.id}`}>History</Link>
                        <button
                          className="danger"
                          disabled={busy}
                          onClick={() => setDeleteId(customer.id)}
                        >
                          Delete
                        </button>
                      </div>
                      {deleteId === customer.id && (
                        <div className="confirmation">
                          <p>Delete this customer and their policy links?</p>
                          <button
                            className="danger"
                            disabled={busy}
                            onClick={() =>
                              void perform(async () => {
                                await graphql(
                                  `
                                    mutation DeleteCustomer($id: ID!) {
                                      deleteCustomer(id: $id)
                                    }
                                  `,
                                  { id: customer.id },
                                );
                                setDeleteId(null);
                                if (selected?.id === customer.id) setSelected(null);
                                if (editingId === customer.id) reset();
                                if (result.data?.content.length === 1 && page > 0)
                                  setPage(page - 1);
                              }, "Customer deleted.")
                            }
                          >
                            Confirm delete
                          </button>
                          <button disabled={busy} onClick={() => setDeleteId(null)}>
                            Keep customer
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!result.data.content.length && (
                  <tr>
                    <td colSpan={6} className="empty">
                      No customers found. Create a customer or change your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {!policyId && (
            <Pagination
              page={page}
              totalPages={result.data.totalPages}
              totalElements={result.data.totalElements}
              onChange={setPage}
              disabled={busy}
            />
          )}
        </>
      )}
      {selected && (
        <div className="panel detailPanel">
          <div className="sectionHeading">
            <h2>
              {selected.firstName} {selected.lastName} · #{selected.id}
            </h2>
            <button onClick={() => setSelected(null)} disabled={busy}>
              Close
            </button>
          </div>
          <div className="twoColumns">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void perform(async () => {
                  await graphql(
                    `
                      mutation Preferences($customerId: ID!, $input: CustomerPreferenceInput!) {
                        setCustomerPreferences(customerId: $customerId, input: $input) {
                          id
                        }
                      }
                    `,
                    { customerId: selected.id, input: preferences },
                  );
                }, "Notification preferences saved.");
              }}
            >
              <h3>Notification preferences</h3>
              <fieldset disabled={busy}>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={preferences.emailNotifications}
                    onChange={(e) =>
                      setPreferences({ ...preferences, emailNotifications: e.target.checked })
                    }
                  />
                  Email notifications
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={preferences.smsNotifications}
                    onChange={(e) =>
                      setPreferences({ ...preferences, smsNotifications: e.target.checked })
                    }
                  />
                  SMS notifications
                </label>
                <label>
                  Preferred language
                  <select
                    value={preferences.preferredLanguage}
                    onChange={(e) =>
                      setPreferences({
                        ...preferences,
                        preferredLanguage: e.target.value as Preferences["preferredLanguage"],
                      })
                    }
                  >
                    <option>ENGLISH</option>
                    <option>SPANISH</option>
                    <option>HINDI</option>
                  </select>
                </label>
              </fieldset>
              <button className="primary" disabled={busy}>
                Save preferences
              </button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void perform(async () => {
                  await graphql(
                    `
                      mutation LinkPolicy($customerId: ID!, $input: LinkPolicyInput!) {
                        linkPolicyToCustomer(customerId: $customerId, input: $input) {
                          id
                        }
                      }
                    `,
                    {
                      customerId: selected.id,
                      input: { policyId: linkPolicyId, relationshipType: relationship },
                    },
                  );
                  setLinkPolicyId("");
                }, "Policy linked to customer.");
              }}
            >
              <h3>Link a policy</h3>
              <fieldset disabled={busy}>
                <label>
                  Policy ID
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={linkPolicyId}
                    onChange={(e) => setLinkPolicyId(e.target.value)}
                  />
                </label>
                <label>
                  Relationship
                  <select value={relationship} onChange={(e) => setRelationship(e.target.value)}>
                    <option value="PRIMARY_HOLDER">Primary holder</option>
                    <option value="SECONDARY_HOLDER">Secondary holder</option>
                    <option value="BENEFICIARY">Beneficiary</option>
                  </select>
                </label>
              </fieldset>
              <button className="primary" disabled={busy}>
                Link policy
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
