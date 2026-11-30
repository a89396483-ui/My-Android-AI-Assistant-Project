import { describe, expect, it } from "vitest";
import {
  addLedgerEntry,
  formatPKR,
  getCustomerBalance,
  listCustomerBalances,
  removeLedgerEntry,
  summarizeLedger,
  type LedgerEntry,
} from "@/lib/dukaan-ledger";

const entry = (id: string, type: LedgerEntry["type"], amountPaisa: number, customerName?: string): LedgerEntry => ({
  id, type, amountPaisa, createdAt: "2026-11-29T10:00:00.000Z", customerName,
});

describe("Dukaan ledger", () => {
  it("calculates sales, expenses, cash movement and outstanding credit separately", () => {
    const rows = [
      entry("1", "cash_sale", 100_000),
      entry("2", "credit_sale", 50_000, "Ali"),
      entry("3", "credit_payment", 20_000, "Ali"),
      entry("4", "expense", 30_000),
    ];
    expect(summarizeLedger(rows)).toEqual({
      cashSalesPaisa: 100_000,
      creditSalesPaisa: 50_000,
      creditPaymentsPaisa: 20_000,
      expensesPaisa: 30_000,
      totalSalesPaisa: 150_000,
      salesLessExpensesPaisa: 120_000,
      cashInHandChangePaisa: 90_000,
      outstandingCreditPaisa: 30_000,
    });
  });

  it("normalizes customer names and returns only unpaid customers", () => {
    const rows = [
      entry("1", "credit_sale", 5_000, "  Ali  Khan "),
      entry("2", "credit_payment", 2_000, "ali khan"),
      entry("3", "credit_sale", 4_000, "Sara"),
      entry("4", "credit_payment", 4_000, "Sara"),
    ];
    expect(getCustomerBalance(rows, "ALI KHAN").balancePaisa).toBe(3_000);
    expect(listCustomerBalances(rows).map((x) => x.customerName)).toEqual(["Ali Khan"]);
  });

  it("rejects duplicate IDs and payments above the balance", () => {
    const first = entry("1", "credit_sale", 1_000, "Bilal");
    const rows = addLedgerEntry([], first);
    expect(() => addLedgerEntry(rows, first)).toThrow("already been added");
    expect(() => addLedgerEntry(rows, entry("2", "credit_payment", 1_001, "Bilal"))).toThrow("greater than");
  });

  it("requires a customer name for credit entries", () => {
    expect(() => addLedgerEntry([], entry("1", "credit_sale", 100))).toThrow("Customer name is required");
  });

  it("rejects zero, negative and fractional paisa amounts", () => {
    for (const amount of [0, -1, 1.5, Number.NaN]) {
      expect(() => addLedgerEntry([], entry("bad", "cash_sale", amount))).toThrow();
    }
  });

  it("formats paisa as Pakistani rupees", () => {
    expect(formatPKR(12_550)).toContain("125.50");
  });
  it("blocks deleting a credit sale when repayments would exceed the remaining credit", () => {
    const rows = [entry("sale", "credit_sale", 5_000, "Ali"), entry("payment", "credit_payment", 2_000, "Ali")];
    expect(() => removeLedgerEntry(rows, "sale")).toThrow("already made a payment");
    expect(removeLedgerEntry(rows, "payment")).toHaveLength(1);
  });

  it("allows deleting an unpaid credit sale", () => {
    expect(removeLedgerEntry([entry("sale", "credit_sale", 5_000, "Ali")], "sale")).toEqual([]);
  });
});
