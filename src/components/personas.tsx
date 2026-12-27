"use client";

import { ArrowRightIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { allergenName, api, messageOf } from "./api";

type Persona = { name: string; diet: string; allergens: string[]; city: string; budget: number };

const dietNames: Record<string, string> = { veg: "Vegetarian", nonveg: "Eats everything", jain: "Jain", eggetarian: "Eggetarian" };

export function Personas({ personas }: { personas: Record<string, Persona> }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const enter = async (persona: string) => {
    setBusy(persona);
    setError("");
    try {
      await api("/api/demo", "POST", { persona });
      location.assign("/");
    } catch (reason) {
      setError(messageOf(reason));
      setBusy("");
    }
  };

  return (
    <>
      <ul className="personas">
        {Object.entries(personas).map(([id, persona]) => (
          <li key={id}>
            <button disabled={busy !== ""} onClick={() => enter(id)}>
              <strong>{persona.name}</strong>
              <span>
                {busy === id
                  ? "Setting the table"
                  : `${dietNames[persona.diet]}, no ${persona.allergens.map(allergenName).join(" or ")}. ${persona.city}, ₹${persona.budget}.`}
              </span>
              <ArrowRightIcon size={20} weight="bold" />
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
