"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global error:", error);
  }, [error]);

  const isDev = process.env.NODE_ENV === "development";

  return (
    <html lang="en">
      <head>
        <title>Something went wrong</title>
        <style>{`
          :root {
            --background: oklch(1 0 0);
            --foreground: oklch(0.145 0 0);
            --muted: oklch(0.556 0 0);
            --destructive: oklch(0.577 0.245 27.325);
            --border: oklch(0.922 0 0);
            --card: oklch(1 0 0);
            --radius: 0.625rem;
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --background: oklch(0.145 0 0);
              --foreground: oklch(0.985 0 0);
              --muted: oklch(0.708 0 0);
              --destructive: oklch(0.704 0.191 22.216);
              --border: oklch(1 0 0 / 10%);
              --card: oklch(0.205 0 0);
            }
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            font-family: "Noto Sans Thai", system-ui, -apple-system, sans-serif;
            background: var(--background);
            color: var(--foreground);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1rem;
          }
          .container {
            max-width: 28rem;
            width: 100%;
            text-align: center;
          }
          .card {
            background: var(--card);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            padding: 2rem;
            box-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1);
          }
          .icon {
            width: 3rem;
            height: 3rem;
            margin: 0 auto 1rem;
            color: var(--destructive);
          }
          h1 {
            font-size: 1.25rem;
            font-weight: 600;
            margin-bottom: 0.5rem;
          }
          p {
            color: var(--muted);
            font-size: 0.875rem;
            margin-bottom: 1.5rem;
          }
          .error-details {
            background: var(--background);
            border: 1px solid var(--border);
            border-radius: calc(var(--radius) - 2px);
            padding: 0.75rem;
            margin-bottom: 1.5rem;
            text-align: left;
            font-family: "Geist Mono", ui-monospace, monospace;
            font-size: 0.75rem;
            color: var(--muted);
            overflow-x: auto;
            white-space: pre-wrap;
            word-break: break-word;
          }
          .button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.5rem;
            height: 2.25rem;
            padding: 0 1rem;
            font-size: 0.875rem;
            font-weight: 500;
            background: var(--foreground);
            color: var(--background);
            border: none;
            border-radius: calc(var(--radius) - 2px);
            cursor: pointer;
            transition: opacity 0.15s;
          }
          .button:hover {
            opacity: 0.9;
          }
          .button svg {
            width: 1rem;
            height: 1rem;
          }
        `}</style>
      </head>
      <body>
        <div className="container">
          <div className="card">
            <svg
              className="icon"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
            </svg>
            <h1>Something went wrong</h1>
            <p>An unexpected error occurred. Please try again.</p>
            {isDev && (
              <div className="error-details">
                {error.message}
                {error.digest && `\n\nDigest: ${error.digest}`}
                {error.stack && `\n\n${error.stack}`}
              </div>
            )}
            <button className="button" onClick={reset}>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
                <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                <path d="M8 16H3v5" />
              </svg>
              Try again
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
