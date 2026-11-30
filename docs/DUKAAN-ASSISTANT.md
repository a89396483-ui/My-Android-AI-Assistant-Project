# Dukaan Assistant — first working foundation

This branch adds a mobile-first `/dukaan` page and the business rules for a small Pakistani shop ledger.

## Implemented in this branch
- Records cash sales, credit sales, customer repayments and expenses.
- Calculates sales, expenses, sales less expenses, cash movement and unpaid credit separately.
- Shows outstanding balances grouped by customer.
- Stores money as integer paisa to avoid floating-point rounding errors.
- Rejects duplicate entry IDs, invalid amounts and repayments above the outstanding balance.
- Provides Hindi, Urdu and English interface labels and speech-recognition locale selection.
- Exports a JSON backup and validates/imports a backup before replacing the current ledger.
- Blocks deletion of a credit sale when doing so would make a customer's recorded repayments exceed their remaining credit.
- Registers the `/dukaan` route in the TanStack route tree.

## Important boundaries
- This is still a development build, not release-certified.
- Speech recognition depends on the Android browser, its language support, microphone permission and often an internet connection. Spoken number words and every regional phrasing are not yet supported; numeric digits are currently required.
- Data is stored only in this browser on this phone. There is no account, cloud sync, multi-device access or server backup.
- It does not calculate item-level stock or purchase cost.
- "Sales less expenses" is only a simple ledger figure, not audited accounting profit, because purchase cost, returns, taxes and other costs are not modeled.
- Keep a paper record until build, tests, backup/restore and real-device behavior have all been verified.

## Verification still required
Run `bun run test`, `bun run lint` and `bun run build`. Test Hindi, Urdu and English on a real Android phone, including voice permission, backup download and restore, and customer balance calculations. No CI run or successful build is claimed yet.
