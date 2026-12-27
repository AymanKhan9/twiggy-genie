"use client";

import { useEffect, useState, type FormEvent } from "react";
import { messageOf } from "./api";

const STORAGE = "twiggy-gemini-key";
const GOOGLE = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1";

export const savedModelKey = () => localStorage.getItem(STORAGE);
export const forgetModelKey = () => localStorage.removeItem(STORAGE);

async function checkWithGoogle(key: string) {
  const response = await fetch(GOOGLE, { headers: { "x-goog-api-key": key } }).catch(() => {
    throw new Error("Google could not be reached, so the key was not saved. Please try again.");
  });
  if (!response.ok) throw new Error("Google did not accept this key. Check that you copied all of it.");
}

export function ModelKey() {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setSaved(Boolean(savedModelKey())), []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const key = String(new FormData(event.currentTarget).get("key")).trim();
    setBusy(true);
    setError("");
    try {
      await checkWithGoogle(key);
      localStorage.setItem(STORAGE, key);
      setSaved(true);
    } catch (reason) {
      setError(messageOf(reason));
    }
    setBusy(false);
  };

  const remove = () => {
    forgetModelKey();
    setSaved(false);
  };

  return (
    <section className="connect">
      <h2>Your own Gemini API key</h2>
      <p>Optional. Genie already works without one. With a key, Genie uses your Gemini quota first.</p>
      {saved ? (
        <p className="saved" role="status">
          Your key is in use.
          <button type="button" className="link" onClick={remove}>
            Remove key
          </button>
        </p>
      ) : (
        <form className="fields" onSubmit={save}>
          <label>
            Gemini API key
            <input name="key" type="password" autoComplete="off" spellCheck={false} required minLength={20} maxLength={200} />
            <small>
              Get one from{" "}
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                Google AI Studio
              </a>
              . It stays in this browser and is sent with your messages, never saved on our server.
            </small>
          </label>
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy}>{busy ? "Checking with Google" : "Save key"}</button>
        </form>
      )}
    </section>
  );
}
