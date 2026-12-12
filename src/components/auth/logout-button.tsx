"use client";

import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/auth/login");
  }
  return <button onClick={() => void logout()} className="rounded-lg border px-4 py-2 text-sm font-semibold">Sign out</button>;
}
