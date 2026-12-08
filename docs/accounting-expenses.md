# Expenses & Operating Expense Management

## Scope

The expenses module provides active expense categories linked to detailed expense accounts in the chart of accounts, and immutable expense records paid from an active cash or bank account.

## Posting flow

Recording an expense runs inside one PostgreSQL transaction:

1. Validate the active category and its linked `EXPENSE` / `DEBIT` account.
2. Validate the active cash or bank account and payment method.
3. Lock the cash/bank chart account and calculate its current posted-ledger balance.
4. Reject the expense if the available ledger balance is insufficient.
5. Create the expense record and optional attachment.
6. Post a balanced journal entry: debit the category expense account and credit the selected cash/bank account.
7. Create a `CashMovement` with source `EXPENSE_PAYMENT`, linked to the expense and posted journal entry.
8. Write an audit log record.

The expense, journal entry, cash movement, and audit record either commit together or roll back together. Expense records are not edited or deleted after posting; category names are snapshotted on each expense, and categories are deactivated rather than deleted.

## Attachments

Each expense can have one optional attachment. Supported formats are PDF, JPEG, PNG, and WebP, detected from file bytes rather than trusting the browser-supplied MIME type. Maximum size is 5 MiB. Downloads require `finance.view` and are served as attachments with `nosniff` and private no-store caching.

## Access

The dashboard route and read APIs require `finance.view`. Creating or updating categories and recording expenses require `finance.manage`. Cashier has neither permission by default.

## Accounting effect

A paid operating expense is immediately posted. It does not create a draft or payable balance. The category's linked account receives the debit, and the selected cash/bank account receives the credit. The resulting cash movement is visible in the cash movements ledger and its journal entry is visible in the journal entries ledger.
