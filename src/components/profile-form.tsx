"use client";

import { useState, type FormEvent } from "react";
import type { Profile } from "@/lib/profile";
import { api, messageOf, readable } from "./api";
import { Connect } from "./connect";

export type ProfileOptions = { areasByCity: Record<string, string[]>; diets: string[]; allergens: string[] };

const dietLabels: Record<string, string> = { veg: "Veg", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-veg" };

export function ProfileForm({ profile, options, onSaved }: { profile?: Profile; options: ProfileOptions; onSaved: () => void }) {
  const [city, setCity] = useState(profile?.city ?? Object.keys(options.areasByCity)[0]!);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      await api("/api/profile", "PUT", {
        diet: form.get("diet"),
        allergens: form.getAll("allergens"),
        city,
        area: form.get("area"),
        address: form.get("address"),
        budget: Number(form.get("budget")),
      });
      onSaved();
    } catch (reason) {
      setError(messageOf(reason));
      setSaving(false);
    }
  };

  return (
    <form className="fields" onSubmit={submit}>
      <fieldset>
        <legend>Diet</legend>
        <div className="choices">
          {options.diets.map((diet) => (
            <label key={diet}>
              <input type="radio" name="diet" value={diet} defaultChecked={diet === (profile?.diet ?? "veg")} />
              <span>{dietLabels[diet] ?? diet}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Never include</legend>
        <div className="choices">
          {options.allergens.map((allergen) => (
            <label key={allergen}>
              <input
                type="checkbox"
                name="allergens"
                value={allergen}
                defaultChecked={profile?.allergens.includes(allergen)}
              />
              <span>{readable(allergen)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="pair">
        <label>
          City
          <select value={city} onChange={(event) => setCity(event.target.value)}>
            {Object.keys(options.areasByCity).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Area
          <select name="area" key={city} defaultValue={city === profile?.city ? profile.area : undefined}>
            {options.areasByCity[city]!.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Address
        <input
          name="address"
          maxLength={200}
          autoComplete="street-address"
          placeholder="Flat, street"
          key={city}
          defaultValue={city === profile?.city ? profile.address : ""}
        />
      </label>
      <label>
        Usual budget per order, in ₹
        <input name="budget" type="number" inputMode="numeric" min={50} max={20000} required defaultValue={profile?.budget ?? 500} />
      </label>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={saving}>
        {saving ? "Saving" : "Save profile"}
      </button>
    </form>
  );
}

export function ProfileSetup({ userId, name, options }: { userId: string; name: string; options: ProfileOptions }) {
  const [saved, setSaved] = useState(false);
  if (saved) {
    return (
      <main className="setup">
        <p className="wordmark">Twiggy Genie</p>
        <h1>You are ready to order</h1>
        <p>Start now or set up your own AI below. You can do either setup later under “Connect your AI”.</p>
        <a className="button primary" href="/">
          Start ordering
        </a>
        <Connect userId={userId} />
      </main>
    );
  }
  return (
    <main className="setup">
      <p className="wordmark">Twiggy Genie</p>
      <h1>What should Genie know, {name}?</h1>
      <p>These are rules, not hints. The server refuses any dish that breaks them.</p>
      <ProfileForm options={options} onSaved={() => {
          setSaved(true);
          window.scrollTo(0, 0);
        }} />
    </main>
  );
}
