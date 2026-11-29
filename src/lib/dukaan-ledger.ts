/**
 * Small-shop ledger core.
 * Money is stored as integer paisa to avoid floating-point currency errors.
 * Pure functions only: callers decide where and how records are persisted.
 */

export type LedgerEntryType = "cash_sale" | "credit_sale" | "expense" | "credit_payment";

export interface LedgerEntry {
  id: string;
  type: LedgerEntryType;
  amountPaisa: number;
  createdAt: string;
  customerName?: string;
  note?: string;
}

export interface LedgerSummary {
  cashSalesPaisa: number;
  creditSalesPaisa: number;
  creditPaymentsPaisa: number;
  expensesPaisa: number;
  totalSalesPaisa: number;
  salesLessExpensesPaisa: number;
  cashInHandChangePaisa: number;
  outstandingCreditPaisa: number;
}

export interface CustomerBalance {
  customerName: string;
  creditGivenPaisa: number;
  paymentsPaisa: number;
  balancePaisa: number;
}

const CUSTOMER_TYPES = new Set<LedgerEntryType>(["credit_sale", "credit_payment"]);

function cleanCustomerName(value: string | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

export function validateLedgerEntry(entry: LedgerEntry): string[] {
  const errors: string[] = [];
  if (!entry.id.trim()) errors.push("Entry ID is required.");
  if (!Number.isSafeInteger(entry.amountPaisa) || entry.amountPaisa <= 0) {
    errors.push("Amount must be a positive whole number of paisa.");
  }
  if (!Number.isFinite(Date.parse(entry.createdAt))) errors.push("A valid date is required.");
  if (!["cash_sale", "credit_sale", "expense", "credit_payment"].includes(entry.type)) {
    errors.push("Entry type is not supported.");
  }
  if (CUSTOMER_TYPES.has(entry.type) && !cleanCustomerName(entry.customerName)) {
    errors.push("Customer name is required for credit entries.");
  }
  return errors;
}

export function addLedgerEntry(entries: LedgerEntry[], entry: LedgerEntry): LedgerEntry[] {
  const errors = validateLedgerEntry(entry);
  if (errors.length) throw new Error(errors.join(" "));
  if (entries.some((existing) => existing.id === entry.id)) {
    throw new Error("This entry has already been added.");
  }

  if (entry.type === "credit_payment") {
    const current = getCustomerBalance(entries, entry.customerName ?? "").balancePaisa;
    if (entry.amountPaisa > current) {
      throw new Error("Payment cannot be greater than this customer's outstanding balance.");
    }
  }

  return [...entries, { ...entry, customerName: entry.customerName ? cleanCustomerName(entry.customerName) : undefined }];
}

export function getCustomerBalance(entries: LedgerEntry[], customerName: string): CustomerBalance {
  const normalized = cleanCustomerName(customerName).toLocaleLowerCase();
  let creditGivenPaisa = 0;
  let paymentsPaisa = 0;
  let displayName = cleanCustomerName(customerName);

  for (const entry of entries) {
    if (!CUSTOMER_TYPES.has(entry.type) || cleanCustomerName(entry.customerName).toLocaleLowerCase() !== normalized) continue;
    displayName ||= cleanCustomerName(entry.customerName);
    if (entry.type === "credit_sale") creditGivenPaisa += entry.amountPaisa;
    if (entry.type === "credit_payment") paymentsPaisa += entry.amountPaisa;
  }

  return {
    customerName: displayName,
    creditGivenPaisa,
    paymentsPaisa,
    balancePaisa: creditGivenPaisa - paymentsPaisa,
  };
}

export function listCustomerBalances(entries: LedgerEntry[]): CustomerBalance[] {
  const names = new Map<string, string>();
  for (const entry of entries) {
    if (!CUSTOMER_TYPES.has(entry.type)) continue;
    const name = cleanCustomerName(entry.customerName);
    if (name && !names.has(name.toLocaleLowerCase())) names.set(name.toLocaleLowerCase(), name);
  }

  return [...names.values()]
    .map((name) => getCustomerBalance(entries, name))
    .filter((customer) => customer.balancePaisa > 0)
    .sort((a, b) => b.balancePaisa - a.balancePaisa || a.customerName.localeCompare(b.customerName));
}

export function summarizeLedger(entries: LedgerEntry[]): LedgerSummary {
  let cashSalesPaisa = 0;
  let creditSalesPaisa = 0;
  let creditPaymentsPaisa = 0;
  let expensesPaisa = 0;

  for (const entry of entries) {
    switch (entry.type) {
      case "cash_sale": cashSalesPaisa += entry.amountPaisa; break;
      case "credit_sale": creditSalesPaisa += entry.amountPaisa; break;
      case "credit_payment": creditPaymentsPaisa += entry.amountPaisa; break;
      case "expense": expensesPaisa += entry.amountPaisa; break;
    }
  }

  const totalSalesPaisa = cashSalesPaisa + creditSalesPaisa;
  return {
    cashSalesPaisa,
    creditSalesPaisa,
    creditPaymentsPaisa,
    expensesPaisa,
    totalSalesPaisa,
    // This is not accounting profit: item purchase costs are not recorded yet.
    salesLessExpensesPaisa: totalSalesPaisa - expensesPaisa,
    cashInHandChangePaisa: cashSalesPaisa + creditPaymentsPaisa - expensesPaisa,
    outstandingCreditPaisa: creditSalesPaisa - creditPaymentsPaisa,
  };
}

export function formatPKR(amountPaisa: number): string {
  if (!Number.isSafeInteger(amountPaisa)) throw new Error("Amount must be a whole number of paisa.");
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountPaisa / 100);
}


/** Remove an entry only if no customer's repayments become greater than their remaining credit. */
export function removeLedgerEntry(entries: LedgerEntry[], entryId: string): LedgerEntry[] {
  const target = entries.find((entry) => entry.id === entryId);
  if (!target) throw new Error("Entry not found.");
  const remaining = entries.filter((entry) => entry.id !== entryId);
  const names = new Map<string, string>();
  for (const entry of remaining) {
    if (!CUSTOMER_TYPES.has(entry.type)) continue;
    const name = cleanCustomerName(entry.customerName);
    if (name) names.set(name.toLocaleLowerCase(), name);
  }
  for (const name of names.values()) {
    if (getCustomerBalance(remaining, name).balancePaisa < 0) {
      throw new Error("Cannot delete this credit sale because this customer has already made a payment.");
    }
  }
  return remaining;
}
