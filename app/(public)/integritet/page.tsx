import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Integritet" };

// Kort integritetspolicy för bokningen. Kontrollera texten med ägaren innan lansering.
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-5 pb-10 pt-7 text-[15px] leading-relaxed">
      <h1 className="font-display text-[34px] font-semibold leading-tight">Så hanterar vi dina uppgifter</h1>
      <p>När du bokar bord sparar vi ditt namn, din e-post, ditt telefonnummer och eventuella önskemål. Vi använder dem bara för att hantera bokningen: skicka bekräftelsen, kontakta dig om något ändras eller om ett bord blir ledigt från väntelistan.</p>
      <p>Vi delar inte uppgifterna med någon och använder dem inte för reklam. Bekräftelsemejlet skickas via vår e-posttjänst, och uppgifterna lagras hos vår databasleverantör inom EU.</p>
      <p>Senast 90 dagar efter besöket tar vi automatiskt bort namn, e-post, telefon och önskemål. Kvar finns bara datum, tid och antal gäster, utan koppling till dig.</p>
      <p>Du har rätt att få veta vilka uppgifter vi har om dig, få dem rättade eller borttagna. Hör av dig till oss på plats eller via kontaktuppgifterna på vår webbplats.</p>
      <p>Rättslig grund: vi behöver uppgifterna för att kunna fullgöra din bokning (avtal).</p>
      <Link href="/book">Tillbaka till bokningen</Link>
    </main>
  );
}
