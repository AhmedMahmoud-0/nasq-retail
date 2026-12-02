# Update 2.1 — Categories

## Scope

- Maintain root categories and one child level.
- Edit names and optional descriptions.
- Store a stable, unique URL slug for later catalog routes.
- Upload, replace, and remove category images.
- Set numeric display order within the hierarchy.
- Activate and deactivate categories without physically deleting historical records.
- Record category mutations in `AuditLog`.

## Hierarchy rules

- A root category has `parentId = null`.
- A child must reference an existing, active root category.
- A child cannot itself be used as a parent; the hierarchy is limited to two levels.
- A category cannot be its own parent.
- A root category with children cannot be converted into a child category.
- A root category with active children cannot be deactivated. Deactivate its active children first.
- Inactive roots cannot receive new children.
- Categories are deactivated rather than physically deleted so future product references and audit history are not silently lost.

These rules are validated by application use-cases and protected API routes. The migration also adds database checks for self-parenting, the supported sort-order range, and image metadata/size integrity. The self-referencing foreign key prevents deleting a parent row while child rows still reference it. The two-level parent rule is enforced transactionally by the application use-cases.

## Category image storage

No object-storage provider or media service is selected in the project brief. For this bounded category-image scope, image bytes are stored in PostgreSQL (`BYTEA`) with a detected MIME type and update timestamp. Uploads accept PNG, JPEG, and WebP only, verify the file signature instead of trusting the supplied filename/MIME type, and are limited to 3 MiB. SVG is intentionally rejected.

The image is served through a dedicated route with `X-Content-Type-Options: nosniff`; category lists never select image bytes. Before Product Management / Product Images (Update 2.2), review a centralized media-storage strategy for the larger product-image workload rather than assuming this category-image storage is the final choice for all media.

## Authorization

The page and all administrative category APIs require the existing `catalog.manage` permission. The image-read route is public because category images are storefront-facing assets; it exposes only the stored image bytes and no category metadata.

## Database

Migration: `20261201200000_add_categories`.

No new permission record is required: Update 1.3 already defines `catalog.manage`, granted to Admin and not Cashier or Customer.

## Acceptance checks

- Create a root category and a child category.
- Prevent third-level categories, self-parenting, and using a child as a parent.
- Prevent deactivating a root that still has active children.
- Support editing and numeric ordering.
- Upload, retrieve, and remove a supported category image.
- Reject invalid image signatures and files larger than 3 MiB.
- Confirm category actions are written to the audit log.
- Confirm Cashier and Customer cannot open the category management page or administrative API.
