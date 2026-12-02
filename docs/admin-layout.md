# Update 1.4 — Admin Layout

## Purpose

Establish the shared administration frame before later operational modules are implemented. The screen structure follows the approved Phase 0 Admin/ERP direction: desktop-first, responsive, Arabic, RTL, with reusable shared navigation and explicit loading/error/empty states.

## Layout structure

- A right-side desktop sidebar contains the NASQ brand and only the navigation entries granted to the signed-in user.
- A shared top header shows the current area, user name, role label, and sign-out action.
- At tablet and mobile widths, the desktop sidebar is replaced by an accessible disclosure menu in the header.
- Main content uses a consistent responsive container and spacing system.
- Shared page headers provide a breadcrumb-style eyebrow, page title, description, and optional actions.
- Dashboard route loading and recoverable errors use dedicated Arabic states. A shared feedback component provides loading, error, and empty variants for module pages.

## Current navigation

Only existing pages are linked in this update:

- Dashboard (`dashboard.view`)
- Users (`users.view`)
- Roles and Permissions (`roles.view`)

Future routes are added with the modules that implement them. This avoids placeholder links that lead to unavailable pages.

## Authorization boundary

The sidebar is generated from the current server-loaded permission profile. This is only a navigation/presentation decision. Existing `requirePagePermission` checks on pages and `requireApiPermission` checks on APIs remain the actual security boundary. Removing a link does not grant or revoke access.

## Responsive behavior

- Desktop (1024px and above): fixed-width RTL sidebar and flexible content area.
- Tablet and mobile (below 1024px): header disclosure menu; the content area uses reduced horizontal padding and full available width.
- Wide tables remain within horizontal scroll containers; the shared shell itself does not introduce horizontal page overflow.
- Focus-visible states, skip-to-content, navigation labels, and `aria-current` are included for keyboard and assistive-technology support.

## Out of scope

- Business dashboard metrics, sales charts, inventory figures, or financial KPIs. Those depend on later data modules and verified source data.
- Admin/Owner seed account creation; this remains part of Update 1.5.
- POS/store/customer workspaces; these are built in their planned phases.
- Changes to authentication, roles, permission grants, PostgreSQL schema, or Prisma migrations.
