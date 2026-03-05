"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type RerankerStatus = "up" | "down" | "checking";

type HealthResponse = {
  status: "healthy" | "unhealthy";
  timestamp: string;
  checks: {
    database: { status: "up" | "down" };
    reranker: { status: "up" | "down" };
  };
};

interface RerankerHealthContextValue {
  status: RerankerStatus;
  refresh: () => void;
}

const RerankerHealthContext = createContext<RerankerHealthContextValue | null>(
  null
);

type RerankerHealthProviderProps = {
  children: React.ReactNode;
  initialStatus?: RerankerStatus;
};

export function RerankerHealthProvider({
  children,
  initialStatus = "checking",
}: RerankerHealthProviderProps) {
  const [status, setStatus] = useState<RerankerStatus>(initialStatus);

  const fetchHealth = useCallback(async () => {
    try {
      const response = await fetch("/api/health");
      if (!response.ok) {
        setStatus("down");
        return;
      }
      const data = (await response.json()) as HealthResponse;
      setStatus(data.checks.reranker.status);
    } catch {
      setStatus("down");
    }
  }, []);

  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let isUnmounted = false;

    const connect = () => {
      if (isUnmounted) return;

      eventSource = new EventSource("/api/health/stream");

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string) as HealthResponse;
          setStatus(data.checks.reranker.status);
        } catch {
          // ignore
        }
      };

      eventSource.onerror = () => {
        eventSource?.close();
        eventSource = null;

        if (!isUnmounted) {
          void fetchHealth();
          reconnectTimeout = setTimeout(() => {
            if (!isUnmounted) {
              connect();
            }
          }, 30_000);
        }
      };
    };

    connect();

    return () => {
      isUnmounted = true;
      eventSource?.close();
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
    };
  }, [fetchHealth]);

  const refresh = useCallback(() => {
    void fetchHealth();
  }, [fetchHealth]);

  return (
    <RerankerHealthContext value={{ status, refresh }}>
      {children}
    </RerankerHealthContext>
  );
}

export function useRerankerHealth() {
  const context = useContext(RerankerHealthContext);
  if (!context) {
    throw new Error(
      "useRerankerHealth must be used within a RerankerHealthProvider"
    );
  }
  return context;
}
