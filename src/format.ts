export const money = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
export const dateTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString() : "—";
