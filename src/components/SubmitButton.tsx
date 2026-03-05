"use client";

import type { buttonVariants } from "@/components/ui/Button";
import type { VariantProps } from "class-variance-authority";
import * as React from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/Button";

type SubmitButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    pendingText?: React.ReactNode;
  };

export function SubmitButton({
  children,
  pendingText = "Submitting...",
  disabled,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending || disabled} {...props}>
      {pending ? pendingText : children}
    </Button>
  );
}
