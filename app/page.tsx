import { redirect } from "next/navigation";

// Startsidan leder till vinlistan tills det finns en egen startsida.
export default function Home() {
  redirect("/menu");
}
