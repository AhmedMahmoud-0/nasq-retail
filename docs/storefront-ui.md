# Nasq — Update 6.1: Storefront UI

## Scope delivered

- Replaces the foundation landing page at `/` with the Arabic, RTL storefront homepage.
- Adds the public product catalog at `/shop`.
- Adds category catalog pages at `/shop/category/[slug]`.
- Adds product detail pages at `/product/[slug]`.
- Uses the approved Warm Minimal visual tokens and IBM Plex Sans Arabic font already loaded by the application root layout.
- Implements responsive layouts according to the Phase 0 breakpoints: below 640px, 640–767px, 768–1023px, 1024–1279px, and 1280px or wider.
- Product grid: two columns on phones, three on tablets, four on desktop, and five on large screens.
- Provides catalog search, category, size, color, price, availability and sort filters.
- Displays available quantity and variant-dependent pricing from the current catalog and inventory records.
- Loads only active, published products in active categories. Public product images use the existing public catalog image endpoint.
- Shows the best-selling shelf from completed POS sales during the last 90 days, labeled explicitly as branch/POS sales.

## Routes

| Route | Purpose |
|---|---|
| `/` | Storefront homepage |
| `/shop` | All published products and filters |
| `/shop/category/[slug]` | Category product listing |
| `/product/[slug]` | Product details, image gallery, variant selection and stock indication |

## Data and business rules

- Product price is the lowest active-variant price, or the product base price when there are no active variants. The highest active-variant price is shown as a range when prices differ.
- A selected variant controls the detail-page price and available quantity.
- Availability is calculated as `max(0, onHand - reserved)` and summed across active warehouses in active branches. This is a read-only display in 6.1; order reservation and fulfillment are not part of this update.
- Best sellers are aggregated from completed POS sale lines in the last 90 days. This is not yet a cross-channel sales ranking because online checkout is added later.
- Product and category images are read through existing public endpoints. The UI uses a brand placeholder when an image is absent. Product/category assets added to the store must follow the project image rule: product-only imagery or male models only; no women or women’s clothing.
- Public pages do not expose product costs, moving-average costs, cash/accounting records, or unpublished products.

## Explicitly not included in 6.1

- Customer account creation, login, addresses, customer profile, and persistent favorites (6.2).
- Persistent shopping cart (6.3).
- Checkout, online payment, and order creation (6.4).
- Order administration and order status workflow (6.5).
- Store administration and content controls (6.6).
- Returns, refunds, or exchanges (7.1).
- Product material/care fields, measurement-based size charts, and store shipping/return policy fields are not present in the current schema; no product or policy claims are invented in the storefront.

The product-detail “Add to cart” control is intentionally a non-persistent preview notice until the cart is implemented in 6.3. Favorite controls are shown disabled until customer accounts and favorites are implemented. The account and cart header indicators are visibly marked as coming in later updates; they do not route to staff login or create customer sessions.

## Current implementation limit

The storefront read model currently loads at most 500 newest published products per request before applying catalog filters and pagination. This is a deliberate guard for the current demo data size. For a large production catalog, move filtering, sorting, and pagination into database queries in a dedicated scaling/performance update.

## Database changes

None. No Prisma schema change, migration, seed change, or new environment variable is required.

## Tests added/updated

- `tests/e2e/home.spec.ts`: Arabic home page, RTL metadata, catalog route, filter controls, and mobile filter drawer.
- `tests/e2e/storefront.spec.ts`: public product listing, category page, product detail page, stock calculation, and responsive grid classes using an isolated database fixture.
- `tests/unit/storefront-formatting.test.ts`: Arabic currency formatting and defensive fallback.
