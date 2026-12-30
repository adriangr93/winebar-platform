import type { Metadata } from "next";
import Link from "next/link";
import { venuePhone } from "@/lib/booking";

export const metadata: Metadata = { title: "Integritet" };

// Integritetspolicy för bokningen. ÄGAREN SKA GRANSKA TEXTEN FÖRE LANSERING:
// bolagsnamn, kontaktuppgifter och att databasen verkligen ligger i en EU-region.
export default function PrivacyPage() {
  const phone = venuePhone();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-5 pb-10 pt-7 text-[15px] leading-relaxed">
      <h1 className="font-display text-[34px] font-semibold leading-tight">Så hanterar vi dina uppgifter</h1>
      <p>Vinbaren på Kyrkogatan 25 i Göteborg är personuppgiftsansvarig för uppgifterna du lämnar när du bokar bord.</p>
      <h2 className="font-display text-xl font-medium">Vad och varför</h2>
      <p>Vi sparar namn, e-post, telefonnummer och eventuella önskemål. Vi använder dem bara för att hantera bokningen: skicka bekräftelsen, kontakta dig om något ändras eller om ett bord blir ledigt från väntelistan. Rättslig grund är att vi behöver uppgifterna för att fullgöra bokningen.</p>
      <h2 className="font-display text-xl font-medium">Vem mer hanterar uppgifterna</h2>
      <p>Vi säljer inte uppgifterna och använder dem inte för reklam. Två leverantörer hanterar dem för vår räkning: vår databasleverantör (Supabase, servrar inom EU) och vår e-posttjänst (Resend, ett amerikanskt bolag). Resend tar emot din e-postadress och bekräftelsen när mejlet skickas. Överföringen till USA sker med EU-kommissionens standardavtalsklausuler. Tekniska loggar hos vår webbhotell kan innehålla din e-postadress i upp till några veckor.</p>
      <h2 className="font-display text-xl font-medium">Hur länge</h2>
      <p>Senast 90 dagar efter besöket tar vi automatiskt bort namn, e-post, telefon och önskemål. Kvar finns bara datum, tid och antal gäster, utan koppling till dig.</p>
      <h2 className="font-display text-xl font-medium">Dina rättigheter</h2>
      <p>Du har rätt att få veta vilka uppgifter vi har om dig och att få dem rättade eller borttagna. Hör av dig till oss på plats{phone ? <> eller på <a href={`tel:${phone}`}>{phone}</a></> : ""}. Om du tycker att vi hanterar dina uppgifter fel kan du klaga hos Integritetsskyddsmyndigheten (IMY).</p>
      <Link href="/book">Tillbaka till bokningen</Link>
    </main>
  );
}
