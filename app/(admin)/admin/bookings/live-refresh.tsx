"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authRealtime, createClient } from "@/lib/supabase/client";

// Laddar om sidan när en bokning för dagen ändras (Realtime), och en gång i minuten
// som reserv om Realtime inte når fram.
export function LiveRefresh({ date }: { date: string }) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`bookings-${date}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings", filter: `booking_date=eq.${date}` }, () => router.refresh());
    let closed = false;
    authRealtime(supabase).then(() => {
      if (!closed) channel.subscribe((status) => setLive(status === "SUBSCRIBED"));
    });
    const timer = setInterval(() => router.refresh(), 60_000);
    return () => { closed = true; clearInterval(timer); supabase.removeChannel(channel); };
  }, [date, router]);
  return <span className="text-xs text-faint">{live ? "● Live" : "Uppdateras varje minut"}</span>;
}
