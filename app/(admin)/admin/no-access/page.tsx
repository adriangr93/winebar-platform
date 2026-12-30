export default function NoAccess() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="font-display text-3xl font-semibold">Du har inte åtkomst</h1>
      <p className="text-muted">Ditt konto har inte behörighet till den här sidan. Kontakta ägaren om det är fel.</p>
    </div>
  );
}
