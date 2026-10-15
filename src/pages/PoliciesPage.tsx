import { useCallback, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { download, errorMessage, http } from "../api/http";
import { policyUrl, type Page, type Policy } from "../api/services";
import { Feedback, Pagination, Status } from "../components/Shared";
import { money } from "../format";
import { useRemote } from "../hooks/useRemote";

const blank = {
  policyNumber: "",
  holderName: "",
  status: "ACTIVE" as Policy["status"],
  premium: "",
};

export default function PoliciesPage() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState("createdAt,desc");
  const [form, setForm] = useState(blank);
  const [editingPolicyId, setEditingPolicyId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const actionPending = useRef(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [uploadId, setUploadId] = useState<number | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => {
      const [sortBy, sortDir] = sort.split(",");
      const params = new URLSearchParams({ page: String(page), size: "10", sortBy, sortDir });
      if (status) params.set("status", status);
      else if (query) params.set("policyNumber", query);
      return http<Page<Policy>>(policyUrl(`${status ? "/search" : ""}?${params}`), { signal });
    },
    [page, status, query, sort],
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
  function resetForm() {
    setForm(blank);
    setEditingPolicyId(null);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void perform(
      async () => {
        await http(policyUrl(editingPolicyId == null ? "" : `/${editingPolicyId}`), {
          method: editingPolicyId == null ? "POST" : "PUT",
          body: { ...form, premium: Number(form.premium) },
        });
        resetForm();
        setPage(0);
      },
      editingPolicyId == null ? "Policy created." : "Policy updated.",
    );
  }
  function edit(policy: Policy) {
    setEditingPolicyId(policy.id);
    setForm({
      policyNumber: policy.policyNumber,
      holderName: policy.holderName,
      status: policy.status,
      premium: String(policy.premium),
    });
    setError("");
    setSuccess("");
    document.getElementById("policy-number")?.focus();
  }
  async function upload(id: number, file: File) {
    setUploadId(id);
    await perform(async () => {
      const body = new FormData();
      body.append("file", file);
      await http(policyUrl(`/${id}/document`), { method: "POST", body, timeoutMs: 60_000 });
    }, "Document uploaded. Eligible customers will be notified.");
    setUploadId(null);
  }
  function downloadDocument(id: number) {
    void perform(async () => {
      const blob = await download(policyUrl(`/${id}/document`), { timeoutMs: 60_000 });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `policy-${id}-document`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "Document downloaded.");
  }

  return (
    <section>
      <div className="pageHeading">
        <div>
          <p className="eyebrow">Portfolio</p>
          <h1>Policies</h1>
          <p>Create coverage, manage policy details, and keep documents together.</p>
        </div>
        <button onClick={result.reload} disabled={result.loading || busy}>
          Refresh
        </button>
      </div>
      <form className="panel" onSubmit={submit}>
        <h2>{editingPolicyId == null ? "Create policy" : `Edit policy #${editingPolicyId}`}</h2>
        <fieldset disabled={busy} className="formGrid">
          <label>
            Policy number
            <input
              id="policy-number"
              value={form.policyNumber}
              maxLength={50}
              required
              onChange={(e) => setForm({ ...form, policyNumber: e.target.value })}
            />
          </label>
          <label>
            Holder name
            <input
              value={form.holderName}
              maxLength={120}
              required
              onChange={(e) => setForm({ ...form, holderName: e.target.value })}
            />
          </label>
          <label>
            Status
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as Policy["status"] })}
            >
              <option>ACTIVE</option>
              <option>PENDING</option>
              <option>EXPIRED</option>
            </select>
          </label>
          <label>
            Premium (USD)
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.premium}
              required
              onChange={(e) => setForm({ ...form, premium: e.target.value })}
            />
          </label>
        </fieldset>
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : editingPolicyId == null ? "Create policy" : "Save changes"}
          </button>
          {editingPolicyId != null && (
            <button type="button" onClick={resetForm} disabled={busy}>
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
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All statuses</option>
            <option>ACTIVE</option>
            <option>PENDING</option>
            <option>EXPIRED</option>
          </select>
        </label>
        <form
          className="searchForm"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
            setPage(0);
          }}
        >
          <label>
            Policy number
            <input
              value={search}
              disabled={!!status}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search policy number"
            />
          </label>
          <button disabled={!!status}>Search</button>
        </form>
        <label>
          Sort
          <select
            value={sort}
            disabled={!!status}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(0);
            }}
          >
            <option value="createdAt,desc">Newest first</option>
            <option value="policyNumber,asc">Policy number</option>
            <option value="premium,desc">Highest premium</option>
            <option value="holderName,asc">Holder name</option>
          </select>
        </label>
      </div>
      {status && (
        <p className="muted">
          Clear the status filter to search by policy number or change sorting.
        </p>
      )}
      {result.loading && <p role="status">Loading policies…</p>}
      {!result.loading && result.data && (
        <>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Policy</th>
                  <th>Holder</th>
                  <th>Status</th>
                  <th>Premium</th>
                  <th>Document</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.data.content.map((policy) => (
                  <tr key={policy.id}>
                    <td>
                      <strong>{policy.policyNumber}</strong>
                      <small>#{policy.id}</small>
                    </td>
                    <td>{policy.holderName}</td>
                    <td>
                      <Status value={policy.status} />
                    </td>
                    <td>{money(policy.premium)}</td>
                    <td>
                      <span>{policy.hasDocument ? "Available" : "No document"}</span>
                      <div className="actions compact">
                        <label className={`fileButton ${busy ? "disabled" : ""}`}>
                          {uploadId === policy.id ? "Uploading…" : "Upload"}
                          <input
                            type="file"
                            aria-label={`Upload document for ${policy.policyNumber}`}
                            disabled={busy}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void upload(policy.id, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          disabled={!policy.hasDocument || busy}
                          onClick={() => downloadDocument(policy.id)}
                        >
                          Download
                        </button>
                      </div>
                    </td>
                    <td>
                      <div className="actions compact">
                        <button onClick={() => edit(policy)} disabled={busy}>
                          Edit
                        </button>
                        <Link to={`/billing?policyId=${policy.id}`}>Payments</Link>
                        <Link to={`/customers?policyId=${policy.id}`}>Customers</Link>
                        <button
                          className="danger"
                          onClick={() => setDeleteId(policy.id)}
                          disabled={busy}
                        >
                          Delete
                        </button>
                      </div>
                      {deleteId === policy.id && (
                        <div className="confirmation">
                          <p>Delete {policy.policyNumber}?</p>
                          <button
                            className="danger"
                            disabled={busy}
                            onClick={() =>
                              void perform(async () => {
                                await http(policyUrl(`/${policy.id}`), { method: "DELETE" });
                                setDeleteId(null);
                                if (editingPolicyId === policy.id) resetForm();
                                if (result.data?.content.length === 1 && page > 0)
                                  setPage(page - 1);
                              }, "Policy deleted.")
                            }
                          >
                            Confirm delete
                          </button>
                          <button onClick={() => setDeleteId(null)} disabled={busy}>
                            Keep policy
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!result.data.content.length && (
                  <tr>
                    <td colSpan={6} className="empty">
                      No policies match these filters. Create a policy above to get started.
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
    </section>
  );
}
