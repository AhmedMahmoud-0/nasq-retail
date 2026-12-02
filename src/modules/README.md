# Domain modules

Feature code will be placed in its own domain module as its planned update begins:

- `users`
- `catalog` — root and child category management (Update 2.1); product and variant management follow in Updates 2.2–2.3
- `inventory`
- `purchasing`
- `orders`
- `sales`
- `accounting`
- `settings`

Keep domain rules and use-cases inside the relevant module. Shared infrastructure belongs in `src/server`; shared UI belongs in `src/components`.
