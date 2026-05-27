import { useEffect, useMemo, useState } from "react";

import type { HealthResponse, PracticeSession, Profile } from "@phonex/shared/api";

import { createDevProfile, createSession, getHealth, getSession } from "./api.js";
import "./styles.css";

const SESSION_STORAGE_KEY = "phonex.currentSessionId";

type LoadState = "checking" | "ready" | "error";

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("checking");
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialState() {
      try {
        const healthResponse = await getHealth();
        if (!isMounted) return;
        setHealth(healthResponse);

        const savedSessionId = window.localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedSessionId) {
          const sessionResponse = await getSession(savedSessionId);
          if (!isMounted) return;
          setSession(sessionResponse.session);
        }

        setLoadState("ready");
      } catch (initialError) {
        if (!isMounted) return;
        setLoadState("error");
        setError(
          initialError instanceof Error
            ? initialError.message
            : "Could not reach the local server.",
        );
      }
    }

    void loadInitialState();

    return () => {
      isMounted = false;
    };
  }, []);

  const connectionLabel = useMemo(() => {
    if (loadState === "checking") return "Checking";
    if (health?.ok) return "Server ready";
    return "Needs setup";
  }, [health?.ok, loadState]);

  async function handleStartPractice() {
    setIsStarting(true);
    setError(null);

    try {
      const profileResponse = await createDevProfile();
      setProfile(profileResponse.profile);

      const sessionResponse = await createSession(profileResponse.profile.id);
      setSession(sessionResponse.session);
      window.localStorage.setItem(SESSION_STORAGE_KEY, sessionResponse.session.id);
      setLoadState("ready");
    } catch (startError) {
      setLoadState("error");
      setError(startError instanceof Error ? startError.message : "Could not start practice.");
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <main className="app-shell">
      <section className="practice-surface" aria-labelledby="app-title">
        <header className="top-bar">
          <div>
            <p className="eyebrow">Adult local prototype</p>
            <h1 id="app-title">Phonex</h1>
          </div>
          <span className={`status-pill ${health?.ok ? "is-ready" : ""}`}>
            {connectionLabel}
          </span>
        </header>

        <div className="primary-action">
          <p className="prompt">Start a local guided practice session.</p>
          <button
            className="start-button"
            type="button"
            disabled={loadState === "checking" || isStarting}
            onClick={handleStartPractice}
          >
            {isStarting ? "Starting..." : "Start practice"}
          </button>
        </div>

        {error ? (
          <div className="notice is-error" role="alert">
            <strong>Setup needed</strong>
            <span>{error}</span>
          </div>
        ) : null}

        {session ? (
          <section className="session-panel" aria-label="Current session">
            <div>
              <span className="field-label">Session</span>
              <code>{session.id}</code>
            </div>
            <div>
              <span className="field-label">Status</span>
              <span>{session.status}</span>
            </div>
            <div>
              <span className="field-label">Mode</span>
              <span>{session.mode}</span>
            </div>
            <div>
              <span className="field-label">Profile</span>
              <span>{profile?.label ?? session.profileId}</span>
            </div>
          </section>
        ) : (
          <section className="empty-state" aria-label="No current session">
            <span>No practice session yet.</span>
          </section>
        )}
      </section>
    </main>
  );
}
