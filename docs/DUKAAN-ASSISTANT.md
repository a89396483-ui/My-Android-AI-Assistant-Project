# Dukaan Assistant — first working foundation

This branch adds a mobile-first `/dukaan` page and the business rules for a small Pakistani shop ledger.

## What this module does
- Records cash sales, credit sales, customer repayments and expenses.
- Calculates sales, expenses, sales less expenses, cash movement and unpaid credit separately.
- Lists customers with outstanding balances.
- Stores money as integer paisa to avoid floating-point rounding errors.
- Rejects duplicate entry IDs, invalid amounts and repayments above the outstanding balance.

## Important boundaries
- The `/dukaan` page is an early customer-facing screen; it is not release-certified.
- It does not save data to a database or synchronize between devices.
- It does not calculate item-level stock or purchase cost yet.
- "Sales less expenses" is only a simple ledger figure, not audited accounting profit, because purchase cost, returns, taxes and other costs are not yet modeled.
- Before real customer use, add persistent storage, export/restore backup, authentication/ownership, and a tested mobile form.

## Test
Run `bun run test`. The test file is `src/test/dukaan-ledger.test.ts`.
