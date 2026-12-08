# Shopping Cart — Phase 6.3

## Scope

The shopping cart supports guest and signed-in customer flows. Guest carts are stored in browser local storage; customer carts are stored in PostgreSQL and scoped to the authenticated user.

## Behavior

- Add a published, active product variant by its variant ID and requested quantity.
- Re-adding the same variant merges its quantity into the existing line.
- Update quantities, remove one line, clear the cart, or replace a size/color variant belonging to the same product.
- On customer sign-in, merge the guest cart with the customer cart. Unavailable variants are skipped and quantities are adjusted to current stock when necessary.
- Prices and availability are read from the current product/variant and active warehouse balances; the cart does not store a stale client-provided price.
- Available quantity is calculated as on-hand minus reserved across active warehouses and branches.
- Guest cart preview is read-only and does not create a database cart.

## API

- `GET /api/cart` — current authenticated customer cart.
- `DELETE /api/cart` — clear the authenticated customer cart.
- `POST /api/cart/items` — add a variant.
- `PATCH /api/cart/items/:variantId` — update quantity.
- `DELETE /api/cart/items/:variantId` — remove a variant.
- `POST /api/cart/items/:variantId/replace` — replace a variant with another variant from the same product.
- `POST /api/cart/preview` — preview a guest cart against current public catalog data.
- `POST /api/cart/merge` — merge guest cart lines into the authenticated customer cart.

Customer endpoints derive identity from the authenticated session and require the existing own-profile permissions. No API accepts a client-supplied user ID.

## Data and operational boundaries

- Persistent customer cart lines are unique by cart and variant; quantities are constrained to 1–99.
- Guest carts are stored under `nasq:guest-cart:v1` in local storage and are removed after a successful merge.
- Cart activity does not reserve or deduct stock, create a sale, create an order, or post accounting entries. These operations belong to checkout/order processing phases.
- Discount total is currently `0.00` because a promotion/discount engine is not configured yet. Shipping is not calculated in the cart; it is handled during checkout.
- Checkout must perform its own final price, stock, discount, and duplicate-submission validations.
