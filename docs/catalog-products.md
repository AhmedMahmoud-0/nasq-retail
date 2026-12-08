# Update 2.2 — Product Management

## Scope

- Create and edit the base product record: name, optional description, category, and base selling price.
- Generate a unique Arabic-friendly URL slug on creation and keep it stable when the product name changes, so future storefront links do not change unexpectedly.
- Upload, view, and remove product images (PNG, JPEG, WebP only).
- Activate and deactivate a product without physically deleting its record.
- Publish and unpublish independently from activation. A product can be publicly available only when it is active, published, and assigned to an active category.
- Record product and image changes in `AuditLog`.
- Reuse the existing `catalog.manage` permission; no new role permission is introduced.

## Explicit boundaries

- This update does not create product attributes, sizes, colors, SKUs, barcodes, variants, stock balances, or prices per variant. These belong to Update 2.3 and later inventory work.
- Products must reference an existing category. A new product or category reassignment must use an active category. An existing product may remain associated with a category that is later deactivated; this preserves its relationship and audit history.
- Products are deactivated rather than physically deleted. The category foreign key uses `ON DELETE RESTRICT`.
- A product can have up to five images. Each image is limited to 3 MiB and its MIME type is detected from its file signature; SVG is rejected.

## Media storage decision for this bounded update

No external object-storage provider has been selected in the project requirements. For the demo's bounded product-image workload, image bytes are stored in PostgreSQL `BYTEA` in a dedicated `ProductImage` table. The API limits each product to five images and each image to 3 MiB; metadata is returned to list views without selecting the image bytes. Public image reads are available only while the product is active and published and its category remains active, while administrative previews require `catalog.manage`.

This is a documented V1/demo decision, not a claim that database BLOB storage is the preferred long-term media platform. Before a production catalogue with substantial image volume, evaluate external object storage/CDN and migrate category/product media behind one media-storage abstraction.

## Data integrity

- `basePrice` uses PostgreSQL `DECIMAL(12,2)`, never floating-point storage.
- Slugs are unique. Product images have a per-product ordering value and are stored as separate records.
- Category references are restrictive on physical delete; deactivation does not remove product relations.
- Product activation, publication, data edits, and image upload/removal are audited transactionally.
- Public image endpoints return only image bytes and safe headers; they do not reveal hidden product metadata.

## Acceptance checks

- Create and edit a product with name, description, category, and base price.
- Reject invalid name, description, category, and price values.
- Preserve the product record when deactivated; do not expose inactive/unpublished product images publicly.
- Upload, retrieve, and remove PNG/JPEG/WebP images; reject invalid signatures and files over 3 MiB.
- Enforce the five-image limit per product.
- Keep category relations when a category is deactivated and prevent new assignments to inactive categories.
- Confirm product mutations are written to the audit log.
- Confirm Cashier and Customer cannot access the product administration page or API.
