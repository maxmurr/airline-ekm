"use client";

import Link from "next/link";
import { FileQuestionIcon, HomeIcon } from "lucide-react";

import { Button } from "@/components/ui/Button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";

export default function NotFound() {
  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="text-muted-foreground mx-auto mb-2">
            <FileQuestionIcon className="size-12" />
          </div>
          <CardTitle className="text-xl">Page not found</CardTitle>
          <CardDescription>
            The page you&apos;re looking for doesn&apos;t exist or has been
            moved.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex justify-center">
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
