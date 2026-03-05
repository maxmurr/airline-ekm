import { checkRerankerHealth } from "@/server/ai";
import { checkDatabaseConnection } from "@/server/data-access/health";

export type HealthResponse = {
  status: "healthy" | "unhealthy";
  timestamp: string;
  checks: {
    database: {
      status: "up" | "down";
      latencyMs?: number;
      error?: string;
    };
    reranker: {
      status: "up" | "down";
      latencyMs?: number;
      error?: string;
    };
  };
};

async function getHealthStatus(): Promise<HealthResponse> {
  const timestamp = new Date().toISOString();
  const [dbHealth, rerankerHealth] = await Promise.all([
    checkDatabaseConnection(),
    checkRerankerHealth(),
  ]);

  return {
    status: dbHealth.status === "up" ? "healthy" : "unhealthy",
    timestamp,
    checks: {
      database: {
        status: dbHealth.status,
        ...(dbHealth.latencyMs !== undefined && {
          latencyMs: dbHealth.latencyMs,
        }),
        ...(dbHealth.error && { error: dbHealth.error }),
      },
      reranker: {
        status: rerankerHealth.status,
        ...(rerankerHealth.latencyMs !== undefined && {
          latencyMs: rerankerHealth.latencyMs,
        }),
        ...(rerankerHealth.error && { error: rerankerHealth.error }),
      },
    },
  };
}

export async function GET(request: Request): Promise<Response> {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: HealthResponse) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        const initialStatus = await getHealthStatus();
        send(initialStatus);
      } catch {
        send({
          status: "unhealthy",
          timestamp: new Date().toISOString(),
          checks: {
            database: { status: "down", error: "Failed to check" },
            reranker: { status: "down", error: "Failed to check" },
          },
        });
      }

      const intervalId = setInterval(() => {
        void (async () => {
          try {
            const status = await getHealthStatus();
            send(status);
          } catch {
            send({
              status: "unhealthy",
              timestamp: new Date().toISOString(),
              checks: {
                database: { status: "down", error: "Failed to check" },
                reranker: { status: "down", error: "Failed to check" },
              },
            });
          }
        })();
      }, 30_000);

      request.signal.addEventListener("abort", () => {
        clearInterval(intervalId);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
