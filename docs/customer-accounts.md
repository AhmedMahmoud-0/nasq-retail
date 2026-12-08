# Customer accounts — Update 6.2

- Public email/password sign-up is enabled on the public Better Auth instance only. Newly registered public users receive the built-in `customer` role from the user-create database hook.
- Staff account provisioning remains on the separate server-only `provisioningAuth` instance and continues to require an authorized admin flow.
- Customer-owned profile, address and favorite API operations derive the user ID from the verified session; clients cannot supply an owner ID.
- Guest favorites are stored locally in the browser and merged into the signed-in customer account after successful login or registration. Invalid or unavailable products are discarded during the merge; transient failures remain locally queued.
- The account favorites list shows the current available stock quantity across active warehouses and the first product image when one exists.
- The address module keeps one default address per user using serializable PostgreSQL transactions. Deleting a default address promotes the most recently created remaining address.
- Password reset uses Resend only when `RESEND_API_KEY` and `RESEND_FROM_EMAIL` are configured. Without both values, the UI reports that password recovery is not yet enabled; no reset token is exposed in the browser or logs.
- Orders remain a placeholder until Update 6.5. Guest order tracking is outside this update. The favorites page exposes product details and current availability; adding favorites to the cart is enabled with Update 6.3.
