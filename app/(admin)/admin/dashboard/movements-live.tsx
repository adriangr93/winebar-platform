"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authRealtime, createClient } from "@/lib/supabase/client";

// Laddar om översikten när en ny lagerrörelse kommer in (försäljning, svinn,
// inventering), och en gång i minuten som reserv om Realtime inte når fram.
export function MovementsLive() {
  const router = useRouter();
  const [live, setLive] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    let pending: ReturnType<typeof setTimeout> | null = null;
    // En inventering skapar många rörelser på en gång. Vänta en sekund och ladda om en gång.
    const refresh = () => {
      if (pending) return;
      pending = setTimeout(() => { pending = null; router.refresh(); }, 1000);
    };
    const channel = supabase
      .channel("dashboard-movements")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "inventory_movements" }, refresh);
    let closed = false;
    authRealtime(supabase).then(() => {
      if (!closed) channel.subscribe((status) => setLive(status === "SUBSCRIBED"));
    });
    const timer = setInterval(() => router.refresh(), 60_000);
    return () => { closed = true; clearInterval(timer); if (pending) clearTimeout(pending); supabase.removeChannel(channel); };
  }, [router]);
  return <span className="text-xs text-faint">{live ? "● Live" : "Uppdateras varje minut"}</span>;
}
