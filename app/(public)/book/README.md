# /book: bordsbokning och väntelista
`page.tsx` visar formuläret. `actions.ts` (server action) anropar `rpc('create_booking')` och skickar
bekräftelsemejlet med Resend och länken `/book/cancel/<cancel_token>`. Spamskydd (honeypot eller Turnstile) här.
Länk till integritetspolicyn under formuläret.
