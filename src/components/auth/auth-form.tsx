"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Mode = "login" | "register" | "forgot" | "reset";

export function AuthForm({ mode }: { mode: Mode }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const isRegister = mode === "register";
  const isReset = mode === "reset";
  const isForgot = mode === "forgot";
  const title = isRegister ? "Create your student account" : isReset ? "Choose a new password" : isForgot ? "Reset your password" : "Welcome back";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const endpoint = isRegister ? "/api/auth/signup" : isForgot ? "/api/auth/password-reset" : isReset ? "/api/auth/password-reset" : "/api/auth/login";
    const method = isReset ? "PATCH" : "POST";
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const body = await response.json();
      if (!response.ok) return setMessage(body.error?.message ?? "Unable to continue.");
      if (isRegister) return router.push("/auth/check-email");
      if (isForgot) return setMessage(body.message);
      if (isReset) return router.push("/auth/login?password=updated");
      router.push(body.redirectTo);
    } catch {
      setMessage("We could not reach ThesisHub. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/google", { method: "POST" });
      const body = await response.json();
      if (!response.ok) {
        setMessage(body.error?.message ?? "Google sign-in is unavailable.");
        return;
      }
      let redirectUrl: URL;
      try {
        redirectUrl = new URL(body.redirectTo);
      } catch {
        setMessage("Google sign-in could not start. Please try again.");
        return;
      }
      if (redirectUrl.protocol !== "https:" && redirectUrl.protocol !== "http:") {
        setMessage("Google sign-in could not start. Please try again.");
        return;
      }
      window.location.assign(redirectUrl.href);
    } catch {
      setMessage("We could not reach ThesisHub. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
    <Link href="/" className="text-sm font-semibold text-blue-700">ThesisHub</Link>
    <h1 className="mt-6 text-2xl font-bold tracking-tight">{title}</h1>
    <p className="mt-2 text-sm text-slate-500">{isRegister ? "Your role is set to Student automatically." : "Use your university account to continue."}</p>
    <form onSubmit={submit} className="mt-7 space-y-4">
      {isRegister && <Field label="Full name" name="fullName" autoComplete="name" />}
      {!isReset && <Field label="Email" name="email" type="email" autoComplete="email" />}
      {!isForgot && <Field label={isReset ? "New password" : "Password"} name="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} />}
      {message && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}
      <button disabled={busy} className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Please wait…" : isRegister ? "Create account" : isForgot ? "Send reset link" : isReset ? "Update password" : "Sign in"}</button>
    </form>
    {!isForgot && !isReset && <><div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div><button onClick={google} disabled={busy} className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">Continue with Google</button></>}
    <nav className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-blue-700">
      {mode === "login" && <><a href="/auth/register">Create account</a><a href="/auth/forgot-password">Forgot password?</a></>}
      {mode === "register" && <a href="/auth/login">Already have an account? Sign in</a>}
      {(isForgot || isReset) && <a href="/auth/login">Back to sign in</a>}
    </nav>
  </section>;
}

function Field({ label, name, type = "text", autoComplete }: { label: string; name: string; type?: string; autoComplete: string }) {
  return <label className="block text-sm font-medium text-slate-700">{label}<input required name={name} type={type} autoComplete={autoComplete} minLength={type === "password" ? 10 : undefined} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" /></label>;
}
