import "server-only";

import { trace } from "@opentelemetry/api";

export function getActiveTraceId(): string | undefined {
  return trace.getActiveSpan()?.spanContext().traceId;
}
