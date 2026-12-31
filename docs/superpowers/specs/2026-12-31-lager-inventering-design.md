# Lager och inventering: design

Adrian sa "Börja på nästa del" 2026-12-31 och valde "Andel av flaskan + cl" för öppnade flaskor.

Del 3 av UI-ordningen. Bygger på grundschemat (`record_stock_movement`, `submit_inventory_count`, `inventory_movements`, `inventory_counts`, `v_low_stock`) och Next.js-grunden från vinlistan och bokningen. Databaslogiken finns redan, så delen är i huvudsak gränssnitt.

## Syfte
Personalen ska kunna hålla saldot rätt från en iPad bakom baren: ta emot leveranser, skriva av svinn och personalprovning, rätta fel och göra månadsinventering. Ägaren ska se hur inventeringen gick i kronor, men personalen ska aldrig se inköpspriser eller marginal.

## Mål
- **`/admin/inventory`** (personal och ägare): saldolista över aktiva viner med förseglade flaskor och öppnat (cl). Sök, filter på stil och "Lågt saldo". Lågt saldo och slut markeras tydligt.
- **Snabbåtgärder per vin**: Inleverans, Svinn, Provning, Justera. En panel öppnas med vinets saldo och ett kort formulär:
  - Inleverans: antal flaskor. Valfri notering (t.ex. leverantör eller följesedel).
  - Svinn: flaskor och/eller cl, med snabbval för orsak (Korkat, Oxiderat, Trasig flaska, Öppnad för länge, Annat).
  - Provning: snabbknappar för provglas 7,5 cl, glas 15 cl och hel flaska, plus fritt antal cl.
  - Justera: plus eller minus flaskor och cl. Orsak är obligatorisk.
- **Leverans med flera viner**: sidan `/admin/inventory/inleverans` där man fyller i antal för flera viner och sparar allt på en gång (en rörelse per vin).
- **Historik per vin** `/admin/inventory/[id]`: senaste rörelserna (typ, mängd, vem, när, notering). Försäljning från kassan syns också. Personalen ser inga kronor utom försäljningspris.
- **`/admin/inventory/count`** (personal och ägare): månadsinventering. En rad per aktivt vin, sorterad som vinlistan (stil, namn). Man fyller i räknade förseglade flaskor och öppnat. Utkastet sparas i webbläsaren så att inget försvinner om iPaden låser sig. Bara ifyllda rader skickas. Efteråt visas avvikelsen per vin i flaskor/cl.
- **Ägarens vy**: på inventeringssidan visas resultatet av tidigare inventeringar med avvikelse i kronor och totalt lagervärde (förseglade flaskor × inköpspris). Visas bara för admin.
- Länken "Lager" i menyn för både personal och ägare.

## Inte med nu
- Beställningsförslag och leverantörsregister.
- Inköpspris per leverans (inköpspriset sätts i vinregistret som förut).
- Streckkodsskanning.
- Marginalöversikten (del 4).

## Anti-mål
- Att personalen ser inköpspris, lagervärde eller avvikelse i kronor. Skyddas redan av RLS (`wine_costs`, `inventory_counts` är admin), och sidorna hämtar de uppgifterna bara för admin.
- Att en halvgjord inventering skriver över saldot för viner som inte räknats. Bara ifyllda rader skickas.
- Att ett tappat nätverk mitt i inventeringen kastar bort det som räknats (utkast i localStorage).
- Att man av misstag skickar en dubbel rörelse vid dubbelklick (knappen spärras medan den sparar).

## Beslut
- Allt skrivs via de befintliga RPC:erna, med server actions och användarens egen session (RLS och behörighetskontroll i databasen). Ingen service role.
- **Öppnade flaskor vid inventering** anges som andel av flaskan med snabbknappar (0, ¼, ½, ¾) plus fritt cl-fält för udda mängder och flera öppnade flaskor. Omräknas till cl efter vinets flaskstorlek. *(Valt av Adrian.)*
- Ny migration `0004_delivery.sql` med `record_delivery(p_rows, p_note)`: leverans med flera viner i en transaktion.
- Svinnorsak och justeringsorsak sparas i `note`.
- Efter varje åtgärd förnyas `/menu`, så att ett vin som tagit slut eller fyllts på syns direkt i vinlistan.

## Kvar till byggaren
Exakt layout, texter, hur panelen öppnas (dialog på iPad, helsida på mobil).
