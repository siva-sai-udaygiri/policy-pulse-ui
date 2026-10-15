import { type HttpRequestOptions } from "./http";
import { requestGraphql } from "./graphql";

const base = (value: string | undefined) => (value ?? "").replace(/\/$/, "");
export const policyUrl = (path = "") =>
  `${base(import.meta.env.VITE_POLICY_API_URL)}/api/policies${path}`;
export const billingUrl = (path = "") =>
  `${base(import.meta.env.VITE_BILLING_API_URL)}/api/payments${path}`;
export const notificationUrl = (path = "") =>
  `${base(import.meta.env.VITE_NOTIFICATION_API_URL)}/api/notifications${path}`;
export const customerUrl = import.meta.env.VITE_CUSTOMER_GRAPHQL_URL || "/customer/graphql";
export const healthUrl = `${base(import.meta.env.VITE_POLICY_API_URL)}/api/health`;

export async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {},
  options: HttpRequestOptions = {},
): Promise<T> {
  return requestGraphql<T>(customerUrl, query, variables, options);
}

export type Page<T> = {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
};
export type Policy = {
  id: number;
  policyNumber: string;
  holderName: string;
  status: "ACTIVE" | "PENDING" | "EXPIRED";
  premium: number;
  hasDocument: boolean;
  createdAt: string;
  updatedAt: string;
};
export type Preferences = {
  emailNotifications: boolean;
  smsNotifications: boolean;
  preferredLanguage: "ENGLISH" | "SPANISH" | "HINDI";
};
export type Customer = {
  id: string;
  customerNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string | null;
  status: "ACTIVE" | "INACTIVE";
  preferences: Preferences | null;
  policies: { id: string; policyId: string; relationshipType: string }[];
};
export type CustomerPage = Omit<Page<Customer>, "number"> & { page: number };
export type Payment = {
  id: number;
  policyId: number;
  amount: number;
  dueDate: string;
  status: "PENDING" | "PAID" | "FAILED";
  retryCount: number;
  gatewayTransactionId: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Notification = {
  id: number;
  sourceEventId: string;
  customerId: number;
  notificationType: string;
  destination: string;
  nextAttemptAt: string | null;
  channel: "EMAIL" | "SMS";
  status: "PENDING" | "SENT" | "FAILED";
  retryCount: number;
  providerMessageId: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
};
export const customerFields = `id customerNumber firstName lastName email phoneNumber status preferences { emailNotifications smsNotifications preferredLanguage } policies { id policyId relationshipType }`;
export const customerListQuery = `query Customers($page: Int!, $status: CustomerStatus, $sortBy: String!, $sortDir: String!) { customers(page: $page, size: 10, status: $status, sortBy: $sortBy, sortDir: $sortDir) { content { ${customerFields} } page size totalElements totalPages } }`;
