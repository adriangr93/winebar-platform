# /admin/dashboard (admin)
Marginalöversikten. Bara ägaren (admin). Design: `docs/superpowers/specs/2026-12-31-marginaloversikt-design.md`.

- All beräkning görs i databasen: `margin_overview(p_from, p_to)` (migration 0005) ger nyckeltal, bryggan från
  teoretisk till faktisk bruttovinst, avvikelser per vin, sortimentet och 12 veckors trend. `v_price_targets` ger
  prislistan mot målet.
- Varukostnaden räknas med inköpspriset när rörelsen skapades (`movement_costs`), så gamla perioder ändras inte
  när ett inköpspris ändras.
- Perioden ligger i URL:en: `?period=this_week|last_week|this_month|last_month|last_30` eller `?from=…&to=…`.
- `movements-live.tsx` laddar om sidan när en ny lagerrörelse kommer in (Realtime) och varje minut som reserv.
- Lokalt kan sidan fyllas med testförsäljning: `scripts/demo-sales.sql` (aldrig mot produktion).
