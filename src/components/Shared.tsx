export function Feedback({ error, success }: { error?: string; success?: string }) {
  return (
    <>
      {error && (
        <p className="feedback error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="feedback success" role="status">
          {success}
        </p>
      )}
    </>
  );
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onChange,
  disabled = false,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onChange: (page: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="pagination">
      <span>
        {totalElements} result{totalElements === 1 ? "" : "s"} · Page {page + 1} of{" "}
        {Math.max(totalPages, 1)}
      </span>
      <div className="actions">
        <button disabled={disabled || page === 0} onClick={() => onChange(page - 1)}>
          Previous
        </button>
        <button disabled={disabled || page + 1 >= totalPages} onClick={() => onChange(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}

export function Status({ value }: { value: string }) {
  return <span className={`pill pill-${value.toLowerCase()}`}>{value.replaceAll("_", " ")}</span>;
}
