# Apply Update 5.2 — POS Sales Cart

1. Close the running Next.js development server.
2. Extract `Nasq_Update_5_2_POS_Sales_Cart.zip` into the `nasq-retail` project root.
3. Allow the archive to replace `src/components/pos/pos-workspace.tsx` and `tests/e2e/pos-interface.spec.ts`.
4. Confirm the new `src/modules/pos/pos-cart.ts`, `tests/unit/pos-cart.test.ts`, and `docs/pos-sales-cart.md` files are present.
5. No Prisma migration or database reset is required.
6. Run the focused tests and full checks from the command block provided in the chat.

The cart is intentionally in memory only. Do not treat the cart total as a finalized sale: server-side validation, payment, sale persistence, inventory posting, and accounting posting are part of Update 5.3.
