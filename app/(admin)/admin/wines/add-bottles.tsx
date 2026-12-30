"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { addBottles, type BottlesState } from "./actions";

export function AddBottles({ wineId }: { wineId: string }) {
  const [state, action, pending] = useActionState<BottlesState, FormData>(addBottles, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="wine_id" value={wineId} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bottles" className="text-sm font-medium text-muted">Lägg till flaskor (inleverans)</label>
        <Input id="bottles" name="bottles" inputMode="numeric" className="w-32" placeholder="Antal" />
      </div>
      <Button type="submit" variant="outline" disabled={pending}>Lägg till</Button>
      {state.error && <p className="w-full text-sm text-danger" role="alert">{state.error}</p>}
      {state.ok && <p className="w-full text-sm text-ok" role="status">{state.ok}</p>}
    </form>
  );
}
