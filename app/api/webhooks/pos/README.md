# /api/webhooks/pos
`route.ts` (Node runtime):
1. Verifiera HMAC-SHA256 av rå body mot `POS_WEBHOOK_SECRET` (`lib/pos/verify.ts`). Fel signatur ger 401.
2. Översätt kassans format med `lib/pos/adapter.ts` till `{external_ref, pos_sku, kind, quantity, unit_price}`.
3. Slå upp vinet på `pos_sku` och anropa `record_glass_sale` (15 cl, eller 7,5 för provglas), `record_bottle_sale`
   eller `record_pos_refund` med serviceklienten (`lib/supabase/admin.ts`). Okänd SKU loggas i `pos_unmatched_events`.
4. Svara 200 snabbt. Plattformen får aldrig blockera kassan.
