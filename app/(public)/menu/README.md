# /menu: QR-vinlista
`page.tsx` (server component) läser `wines` med anon-nyckeln. RLS ger bara aktiva viner.
Filter på stil, druva, land, pris och glas. `is_sold_out` döljer eller markerar slutsålda.
Kan prenumerera på Realtime för `wines` så att slutsålt syns direkt under service.
