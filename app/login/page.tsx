import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Logga in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-5 py-12">
      <h1 className="font-display text-4xl font-semibold">Logga in</h1>
      <p className="text-muted">För personal och ägare.</p>
      <LoginForm next={typeof next === "string" ? next : "/admin"} />
    </main>
  );
}
