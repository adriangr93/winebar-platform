# /admin/inventory (staff)
Saldo per aktivt vin med snabbåtgärderna Inleverans, Svinn, Provning och Justera (`rpc('record_stock_movement')`).
Ägaren ser dessutom lagervärdet exkl. moms (kräver `wine_costs`, hämtas bara för admin).
- `[id]`: ett vins senaste 100 rörelser.
- `inleverans`: leverans med flera viner via `rpc('record_delivery')`, en transaktion.
- `count`: månadsinventering, se README där.
Manuell försäljning vid kassastrul görs i SQL Editor, se `docs/drift.md`.
