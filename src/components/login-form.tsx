"use client";

import { useState, type FormEvent } from "react";
import { api, messageOf } from "./api";

export function LoginForm({ resumeLink = false }: { resumeLink?: boolean }) {
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await api(joining ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email", "POST", fields);
      if (resumeLink) return location.reload();
      location.assign(joining ? "/welcome" : "/");
    } catch (reason) {
      setError(messageOf(reason));
      setBusy(false);
    }
  };

  const mode = (label: string, value: boolean) => (
    <button
      type="button"
      className={resumeLink ? undefined : "link"}
      disabled={busy}
      aria-pressed={resumeLink ? joining === value : undefined}
      onClick={() => {
        setJoining(value);
        setError("");
      }}
    >
      {label}
    </button>
  );

  return (
    <section aria-label="Your own account">
      {resumeLink && <div className="modes">
        {mode("Log in", false)}
        {mode("Create account", true)}
      </div>}
      <form onSubmit={submit} className="fields">
        {joining && (
          <label>
            Name
            <input name="name" autoComplete="name" required maxLength={60} />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={joining ? "new-password" : "current-password"}
            minLength={8}
            required
          />
          {joining && <small>At least 8 characters.</small>}
        </label>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "One moment" : resumeLink ? "Continue" : joining ? "Create account" : "Log in"}
        </button>
      </form>
      {!resumeLink && <div className="account-switch">
        {joining ? "Already have an account? " : "New to Twiggy? "}
        {mode(joining ? "Log in" : "Create account", !joining)}
      </div>}
    </section>
  );
}
