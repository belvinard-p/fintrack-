import { api } from "@/services/http-client";
import {
  TransactionCreate,
  TransactionUpdate,
  ImportResult,
  TransactionListParams,
  TransactionListResponse,
} from "../types";

export async function fetchTransactions(
  params: TransactionListParams = {}
): Promise<TransactionListResponse> {
  const response = await api.get<TransactionListResponse>("/transactions/", { params });
  return response.data;
}

export async function createTransaction(payload: TransactionCreate) {
  const response = await api.post("/transactions/", payload);
  return response.data;
}

export async function updateTransaction(id: number, payload: TransactionUpdate) {
  const response = await api.patch(`/transactions/${id}`, payload);
  return response.data;
}

export async function deleteTransaction(id: number): Promise<void> {
  await api.delete(`/transactions/${id}`);
}

export async function importCsv({
  file,
  accountId,
}: {
  file: File;
  accountId: number;
}): Promise<ImportResult> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("account_id", String(accountId));

  const response = await api.post<ImportResult>("/transactions/import", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

export async function exportTransactionsCsv(): Promise<Blob> {
  const response = await api.get("/transactions/export", { responseType: "blob" });
  return response.data;
}

export type PdfReportType = "summary" | "detail" | "full";

export async function fetchExportMonths(): Promise<string[]> {
  const response = await api.get<{ months: string[] }>("/transactions/export/months");
  return response.data.months;
}

export async function exportTransactionsPdf(
  lang: string,
  options: { report?: PdfReportType; range?: { dateFrom: string; dateTo: string } } = {},
): Promise<Blob> {
  const { report = "full", range } = options;
  const response = await api.get("/transactions/export/pdf", {
    responseType: "blob",
    params: { lang, report, date_from: range?.dateFrom, date_to: range?.dateTo },
  });
  return response.data;
}