"use client";

import { useState, type FormEvent } from "react";
import { api, messageOf, readable } from "./api";

type Persona = { name: string; diet: string; allergens: string[]; city: string; budget: number };

const dietNames: Record<string, string> = { veg: "Vegetarian", nonveg: "Eats everything", jain: "Jain", eggetarian: "Eggetarian" };

export function Landing({ personas }: { personas: Record<string, Persona> }) {
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const enter = async (name: string, work: () => Promise<unknown>) => {
    setBusy(name);
    setError("");
    try {
      await work();
      location.assign("/");
    } catch (reason) {
      setError(messageOf(reason));
      setBusy("");
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    enter("form", () => api(joining ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email", "POST", fields));
  };

  return (
    <main className="landing">
      <section className="pitch">
        <p className="wordmark">Twiggy Genie</p>
        <h1>Tell it what you feel like eating. It fills the cart and asks before it orders.</h1>
        <p>
          Chat with Genie here, or connect your own AI assistant to the same eight tools over MCP. Your diet, allergies
          and budget are checked by the server on every step.
        </p>
      </section>

      <section className="entry" aria-label="Start">
        <h2>Try it as</h2>
        <ul className="personas">
          {Object.entries(personas).map(([id, persona]) => (
            <li key={id}>
              <button disabled={busy !== ""} onClick={() => enter(id, () => api("/api/demo", "POST", { persona: id }))}>
                <strong>{busy === id ? "Opening" : persona.name}</strong>
                <span>
                  {dietNames[persona.diet]}, no {persona.allergens.map(readable).join(" or ")}
                </span>
                <span>
                  {persona.city}, ₹{persona.budget}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <h2>{joining ? "Create an account" : "Or log in"}</h2>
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
          </label>
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy !== ""}>
            {joining ? "Create account" : "Log in"}
          </button>
          <button type="button" className="link" onClick={() => setJoining(!joining)}>
            {joining ? "I already have an account" : "Create an account"}
          </button>
        </form>
      </section>
    </main>
  );
}
