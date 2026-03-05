"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangleIcon, HomeIcon, RefreshCwIcon } from "lucide-react";
import posthog from "posthog-js";

import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Error:", error);

    posthog.captureException(error, {
      source: "error_boundary",
      digest: error.digest,
    });

    posthog.capture("error_displayed", {
      error_message: error.message,
      error_digest: error.digest,
    });
  }, [error]);

  const isDev = process.env.NODE_ENV === "development";

  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="text-destructive mx-auto mb-2">
            <AlertTriangleIcon className="size-12" />
          </div>
          <CardTitle className="text-xl">Something went wrong</CardTitle>
          <CardDescription>
            An unexpected error occurred. Please try again.
          </CardDescription>
        </CardHeader>
        {isDev && (
          <CardContent>
            <div className="bg-muted text-muted-foreground overflow-x-auto rounded-md border p-3 font-mono text-xs">
              <p className="font-semibold">{error.message}</p>
              {error.digest && (
                <p className="mt-2 opacity-70">Digest: {error.digest}</p>
              )}
              {error.stack && (
                <pre className="mt-2 whitespace-pre-wrap opacity-70">
                  {error.stack}
                </pre>
              )}
            </div>
          </CardContent>
        )}
        <CardFooter className="flex justify-center gap-2">
          <Button variant="outline" onClick={reset}>
            <RefreshCwIcon />
            Try again
          </Button>
          <Button asChild>
            <Link href="/">
              <HomeIcon />
              Go home
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
