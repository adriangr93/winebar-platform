# Marginalöversikten: design

Adrian sa "Fortsätt med nästa del" 2026-12-31. Del 4 av UI-ordningen: `/admin/dashboard`, bara för ägaren (admin).
Beräkningen görs live i databasen (valt 2026-12-31, i linje med beslutet att affärslogiken ligger i databasen).

## Syfte (Adrians ord, sammanfattat)
Affärsplanen bygger på att lyfta bruttomarginalen (TG) från historiska ~60 % till 73 %. Översikten ska ge ägaren
snabb, löpande koll på att baren når målet, i stället för att vänta på bokslut eller månadsrapport från byrån:

1. **Följa målet:** faktisk TG för vecka och månad mot 73 %.
2. **Fånga svinn och felprissättning tidigt:** jämföra teoretisk marginal (pris och inköpspris) med faktisk
   (försäljning, svinn, provning och inventering), så att spill, för generösa glas och felprissatta viner syns.
3. **Styra sortimentet:** bästsäljare, vilka viner som drar mest bruttovinst, och flaskor som binder kapital
   eller säljer dåligt.
4. **Inga överraskningar vid bokslut:** se hur marginalen utvecklas under veckan och månaden.

## Läget idag
- Kassan är inte vald och `/api/webhooks/pos` är inte byggd. Försäljning finns bara som `pos_sale_*`-rörelser
  från RPC:erna `record_glass_sale`, `record_bottle_sale` och `record_pos_refund`. I drift är alltså
  försäljningsdelen tom tills kassan kopplas in. Lokalt fylls den med testförsäljning (se nedan).
- `wine_costs` innehåller bara dagens inköpspris. Ändras det räknas gammal försäljning om. Det löses i den här delen.
- `unit_price_inc_vat` på en rörelse har ingen definierad betydelse när en flaskförsäljning gäller flera flaskor.
  Den definieras här: **pris per enhet** (per glas eller per flaska), inklusive moms.
- `v_sales_last_30d` drar inte av returer från intäkten och summerar priset per rad. Vyn används inte av någon sida
  och lämnas orörd. Översikten använder den nya funktionen.
- `inventory_counts.variance_value_ex_vat` ger redan avvikelsen i kronor per vin och inventering
  (negativ = det fattas vin).

## Mål
Sidan `/admin/dashboard`, i adminlägets mörka tema, läsbar på iPad och dator. Länken "Översikt" i menyn för admin,
och admin landar där efter inloggning (i stället för i vinregistret). Personal skickas till `/admin/no-access`.

### Periodväljare
Snabbval: **Denna vecka** (förvald), Förra veckan, Denna månad, Förra månaden, Senaste 30 dagarna, samt valfritt
datum från–till. Veckor börjar på måndag, och alla datum räknas i Stockholmstid. Perioden ligger i URL:en
(`?from=…&to=…`) så att den går att bokmärka.

### 1. Nyckeltal (överst)
Fyra rutor för vald period:
- **Faktisk TG** med målet 73 % bredvid, grön vid eller över målet, röd under. Liten text: förändring mot
  föregående period av samma längd.
- **Intäkt exkl. moms** och **bruttovinst** i kronor.
- **Teoretisk TG** (vad marginalen hade blivit utan svinn, provning och inventeringsavvikelse).
- **Glapp** = teoretisk minus faktisk TG, i procentenheter och kronor.

### 2. Teori mot verklighet
En "brygga" från teoretisk till faktisk bruttovinst i kronor för perioden:

```
Teoretisk bruttovinst          18 400 kr   (78,1 %)
 − Svinn                         −620 kr
 − Personalprovning              −210 kr
 − Inventeringsavvikelse         −940 kr   (vin som saknas utan förklaring: spill, för stora glas)
 = Faktisk bruttovinst          16 630 kr   (70,6 %)   mål 73 %
```

Under bryggan en tabell över de viner med störst avvikelse i kronor (svinn + inventering) under perioden.

### 3. Trend
Faktisk och teoretisk TG per vecka för de senaste 12 veckorna, med målet som en linje. Enkel SVG, inget
diagrambibliotek. Glas räknas på 15 cl som i `v_wine_margins`. Veckor utan försäljning visas som tomma, inte som noll.

### 4. Sortiment
Tabell per vin för perioden, sorterbar: sålda glas, sålda flaskor, intäkt, bruttovinst i kr, TG, andel av
periodens bruttovinst, lagervärde (förseglade flaskor och öppnat × inköpspris) och dagar sedan senaste försäljning.
Förvald sortering: bruttovinst i kronor, störst först. Etiketter:
- **Bästsäljare:** de 5 med flest sålda cl.
- **Binder kapital:** lagervärde minst 1 000 kr och ingen försäljning de senaste 60 dagarna (räknat från idag,
  oberoende av vald period). *(Gränserna är byggarens val och kan flyttas till inställningar senare.)*

### 5. Prislistan mot målet
Alla aktiva viner: inköpspris, flaskpris, flask-TG, glaspris, glas-TG och **pris som krävs för 73 %**
(flaska avrundat uppåt till hel tia, glas uppåt till hel femma; byggarens val). Viner under målet först och i rött. Viner utan
inköpspris listas separat som "Saknar inköpspris". Klick på ett vin öppnar det i vinregistret. Den här delen beror
inte på försäljning och är full redan innan kassan är kopplad.

### Tomt läge
Finns ingen försäljning i perioden visas en rad: "Ingen försäljning i perioden. Försäljningen kommer från kassan
när den är kopplad." Prislistan och svinn visas ändå.

### Live
Sidan laddas om när en ny lagerrörelse kommer in (Realtime på `inventory_movements`) och en gång i minuten som
reserv, som bokningsvyn (`LiveRefresh`). Indikatorn "● Live" visas.

## Beräkningar
Moms: `venue_settings.vat_rate`. Mål: `venue_settings.target_margin`.

- **Intäkt exkl. moms** per försäljning = `unit_price_inc_vat × enheter / (1 + moms)`, där enheter = 1 för glas
  och antal flaskor (`−quantity_cl / bottle_size_cl`) för flaska. Retur drar av ursprungets enhetspris × återlämnad
  andel. Försäljning utan pris räknas med vinets listpris och flaggas i en fotnot ("X försäljningar utan pris").
- **Varukostnad** per försäljning = sålda cl × inköpspris per cl **vid försäljningstillfället** (se
  `movement_costs`). Retur drar av motsvarande kostnad.
- **Teoretisk bruttovinst** = intäkt − varukostnad för sålt.
- **Faktisk bruttovinst** = teoretisk − kostnad för svinn − kostnad för personalprovning + summan av
  `variance_value_ex_vat` för inventeringar med `count_date` i perioden.
- **TG** = bruttovinst / intäkt. Ingen intäkt ger ingen TG (visas som "–").
- Inventeringsavvikelsen bokförs på inventeringsdagen. Det gör att en vecka med inventering kan se sämre ut än
  veckorna innan. Det förklaras med en rad text under trenden.
- Manuella justeringar (`manual_adjustment` utan inventering) och inleveranser påverkar inte marginalen.
- Viner utan inköpspris: deras försäljning ingår i intäkten men inte i varukostnaden. Det ger för hög TG, så
  nyckeltalet får en varning "N viner saknar inköpspris" när det händer.

## Databas (migration `0005_margin_overview.sql`)
- **`movement_costs`** (`movement_id` pk → `inventory_movements`, `cost_per_cl_ex_vat`): inköpspris per cl när
  rörelsen skapades. Fylls av en trigger `after insert` på `inventory_movements` från `wine_costs`. Egen tabell med
  RLS bara för admin, eftersom personalen läser `inventory_movements` (historik per vin) och inte får se inköpspriser.
  Befintliga rörelser fylls i med dagens inköpspris i migrationen.
- **`margin_overview(p_from date, p_to date) returns jsonb`**: `security invoker`, kräver admin
  (`is_admin()`, annars fel med errcode 42501). Returnerar nyckeltal för perioden och föregående period, bryggan,
  avvikelser per vin, sortimentstabellen och veckotrenden. Datumen tolkas i `venue_settings.timezone`.
- **`v_price_targets`**: vy med `security_invoker` som bygger på `v_wine_margins` och ger prislistan mot målet med pris som krävs för 73 %.
- `inventory_movements` läggs till i publikationen `supabase_realtime`.
- Tester i `supabase/tests/09_margin_overview.test.sql`: intäkt med flera flaskor, retur, försäljning utan pris,
  kostnad vid försäljningstillfället efter prisändring, svinn, provning, inventering, tom period, att personal
  nekas, och att `movement_costs` är osynlig för personal.

## Testförsäljning lokalt
Ett skript `scripts/demo-sales.sql` (körs manuellt, inte en del av seed eller migrationer) som skapar cirka 12
veckors försäljning, lite svinn och provning, och en inventering, via de vanliga RPC:erna. Så kan Adrian se sidan
fylld lokalt. Det körs aldrig mot produktion, och README säger det.

## Inte med nu
- Kassakopplingen (webhooken). Görs när kassan är vald.
- Marginal per servitör, per kväll eller per timme.
- Export till Excel eller PDF.
- Budget per månad utöver målet 73 %.
- Mat, öl och annat än vin.

## Anti-mål
- Att personalen ser inköpspris, varukostnad, lagervärde eller marginal, varken på sidan eller genom API:t.
- Att gamla perioder ändras när ett inköpspris ändras.
- Att en tom försäljning visas som 0 % marginal (det ska vara "–" och en förklaring).
- Att sidan blir långsam när rörelserna växer (en bar har några tusen rörelser per månad; funktionen ska
  använda indexet på `movement_type, created_at`).

## Approaches
1. **Live i databasen (valt):** en SQL-funktion räknar perioden ur rörelserna vid varje sidvisning. Samma ställe
   som övrig affärslogik, alltid aktuellt, inga jobb.
2. Dagliga sammanställningar via nattjobb: snabba trender men eftersläpning och fler rörliga delar.
3. Beräkning i TypeScript: lätt att ändra men reglerna hamnar på två ställen och allt måste hämtas till appen.

## Kvar till byggaren
Exakt layout och texter, färger inom befintligt tema, hur tabellerna sorteras och filtreras i detalj, och
hur trenden ritas.
