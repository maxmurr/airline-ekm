"use client";

import type { UIMessage } from "ai";
import { DefaultChatTransport } from "ai";

type TraceIdCallback = (traceId: string | null) => void;

export class TracingChatTransport<
  UI_MESSAGE extends UIMessage,
> extends DefaultChatTransport<UI_MESSAGE> {
  constructor(options: { api: string; onTraceId: TraceIdCallback }) {
    const tracingFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const response = await fetch(input, init);
      options.onTraceId(response.headers.get("X-Trace-Id"));
      return response;
    };

    super({
      api: options.api,
      fetch: tracingFetch as typeof fetch,
    });
  }
}
