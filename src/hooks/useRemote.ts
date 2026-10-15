import { useEffect, useState } from "react";
import { errorMessage } from "../api/http";

/** Cancel obsolete requests so a slow response cannot overwrite a newer filter. */
export function useRemote<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string }>({
    data: null,
    loading: true,
    error: "",
  });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setState((previous) => ({ ...previous, loading: true, error: "" }));
      try {
        const data = await load(controller.signal);
        if (!controller.signal.aborted) setState({ data, loading: false, error: "" });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({ data: null, loading: false, error: errorMessage(error) });
      }
    });
    return () => controller.abort();
  }, [load, revision]);
  return { ...state, reload: () => setRevision((value) => value + 1) };
}
