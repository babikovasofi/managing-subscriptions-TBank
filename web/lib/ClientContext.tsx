"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getClients } from "@/lib/api";
import { SkeletonHero, SkeletonList } from "@/components/ui/Skeleton";

// Single fixed demo client — no switching needed.
const CLIENT_ID = "scripted_04";

interface ClientContextValue {
  clientId: string;
  simulationToday: string;
}

const ClientContext = createContext<ClientContextValue | null>(null);

function isValidSimulationDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function ClientProvider({ children }: { children: ReactNode }) {
  const [simulationToday, setSimulationToday] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setSimulationToday(null);
    setError(null);
    getClients().then((result) => {
      if (!isValidSimulationDate(result.simulation_today)) throw new Error("Некорректная дата симуляции.");
      if (active) setSimulationToday(result.simulation_today);
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : "Ошибка загрузки даты симуляции.");
    });
    return () => { active = false; };
  }, [attempt]);

  if (!simulationToday) {
    return (
      <div className="screen">
        {error ? (
          <div className="card" style={{ marginTop: "16px" }} role="alert">
            Не удалось загрузить дату симуляции: {error}{" "}
            <button className="btn btn--ghost" onClick={() => setAttempt((n) => n + 1)}>Повторить</button>
          </div>
        ) : (
          <>
            <div className="top-bar" aria-hidden="true" />
            <SkeletonHero />
            <SkeletonList rows={6} label="Загружаем приложение" />
          </>
        )}
      </div>
    );
  }
  return (
    <ClientContext.Provider value={{ clientId: CLIENT_ID, simulationToday }}>
      {children}
    </ClientContext.Provider>
  );
}

export function useClient() {
  const context = useContext(ClientContext);
  if (!context) throw new Error("useClient requires ClientProvider");
  return context;
}
