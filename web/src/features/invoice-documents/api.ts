// Calls the framework's InvoiceDocuments module at /api/v1/invoice-documents through the web app's BFF, which adds the
// staff member's session. Its permissions are the module's own (the Staff and Admin roles hold them); a staff member
// without them gets 403. Enums travel as their names: the API writes them with a string converter (Program.cs). The
// types come from the API's OpenAPI document (src/api/generated/schema.d.ts, scripts/api-contract.mjs).
import type { components } from "../../api/generated/schema";
import { api } from "../../lib/api";

type Schemas = components["schemas"];

export type DocumentType = Schemas["DocumentType"];
export const DocumentType = {
  Quote: "Quote",
  ProForma: "ProForma",
  Invoice: "Invoice",
  CreditNote: "CreditNote",
  AdvanceInvoice: "AdvanceInvoice",
} as const satisfies Record<DocumentType, DocumentType>;

export type DocumentStatus = Schemas["DocumentStatus"];
export const DocumentStatus = {
  Draft: "Draft",
  Issued: "Issued",
  Paid: "Paid",
  Converted: "Converted",
} as const satisfies Record<DocumentStatus, DocumentStatus>;

export type DocumentSummary = Schemas["DocumentSummaryDto"];

export type Customer = Schemas["CustomerDto"];

export type Item = Schemas["ItemDto"];

interface Page<T> {
  items: T[];
}

const BASE = "/invoice-documents";

export async function getDocuments(): Promise<DocumentSummary[]> {
  return (await api.get<Page<DocumentSummary>>(`${BASE}/documents`, { query: { pageSize: 50 } })).items;
}

export async function getCustomers(): Promise<Customer[]> {
  return (await api.get<Page<Customer>>(`${BASE}/customers`, { query: { pageSize: 100 } })).items;
}

export async function getItems(): Promise<Item[]> {
  return (await api.get<Page<Item>>(`${BASE}/items`, { query: { pageSize: 100 } })).items;
}

/** A draft with one line from an item; the module fills the line's text, price and tax code from the item. */
export async function createDraft(draft: { type: DocumentType; customerId: string; itemId: string; quantity: number }): Promise<void> {
  await api.post(`${BASE}/documents`, {
    type: draft.type,
    customerId: draft.customerId,
    lines: [{ itemId: draft.itemId, quantity: draft.quantity }],
  });
}

export async function issue(id: string): Promise<void> {
  await api.post(`${BASE}/documents/${encodeURIComponent(id)}/issue`);
}

export async function markPaid(id: string): Promise<void> {
  await api.post(`${BASE}/documents/${encodeURIComponent(id)}/mark-paid`);
}

/** The PDF's address: the browser opens it in a new tab, and the BFF adds the session as to every /api call. */
export function pdfUrl(id: string): string {
  return `/api/v1${BASE}/documents/${encodeURIComponent(id)}/pdf`;
}
