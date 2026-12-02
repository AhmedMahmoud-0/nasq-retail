# Update 1.4 — File Guide

## Replace

| Path | Purpose |
|---|---|
| `src/app/dashboard/page.tsx` | Updates the foundation dashboard content to render inside the shared shell. |
| `src/app/dashboard/users/page.tsx` | Uses the shared dashboard page header and content spacing. |
| `src/app/dashboard/roles/page.tsx` | Uses the shared header and responsive permission-matrix container. |
| `src/components/users/users-management.tsx` | Reuses the common loading and empty states in the user list. |

## Add

| Path | Purpose |
|---|---|
| `src/app/dashboard/layout.tsx` | Server-side session check and role/permission-filtered dashboard shell data. |
| `src/app/dashboard/loading.tsx` | Arabic loading state for dashboard route transitions. |
| `src/app/dashboard/error.tsx` | Recoverable error boundary for dashboard pages. |
| `src/components/layout/dashboard-shell.tsx` | Shared brand, RTL sidebar, responsive header, mobile navigation, current-user block, and sign-out entry. |
| `src/components/layout/dashboard-page-header.tsx` | Reusable title, eyebrow, description, and optional actions. |
| `src/components/ui/feedback-state.tsx` | Reusable loading, error, and empty-state presentation. |
| `src/modules/users/navigation.ts` | Pure permission-filtered navigation definition. |
| `tests/unit/dashboard-navigation.test.ts` | Verifies Admin/Cashier/Customer navigation projection. |
| `tests/e2e/dashboard-layout.spec.ts` | Verifies desktop role navigation and mobile menu behavior. |
| `docs/admin-layout.md` | Layout structure, responsive behavior, and authorization boundaries. |

## Notes

- No database or authentication behavior is replaced.
- The only visible navigation links are routes implemented in the current update stream: Dashboard, Users, and Roles/Permissions.
- POS, catalog, inventory, purchasing, store, and finance links will be introduced alongside their actual pages in later phases; no dead links are added here.
