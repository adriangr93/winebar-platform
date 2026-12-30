"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { cancelBooking, type CancelState } from "./actions";

export function CancelForm({ token, label }: { token: string; label: string }) {
  const [state, action, pending] = useActionState<CancelState, FormData>(cancelBooking, {});
  if (state.done) return <p className="text-ok" role="status">Klart, bokningen är avbokad. Välkommen en annan gång!</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      {state.message && <p className="text-sm text-danger" role="alert">{state.message}</p>}
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Avbokar…" : label}</Button>
    </form>
  );
}
