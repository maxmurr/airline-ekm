"use client";

import { useRef, useState } from "react";
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import posthog from "posthog-js";
import { toast } from "sonner";

import { MessageAction } from "@/components/ai/Message";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/Dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/Tooltip";

export type FeedbackType = "positive" | "negative";

const ISSUE_TYPES = [
  { value: "incorrect", label: "Incorrect information" },
  { value: "incomplete", label: "Incomplete response" },
  { value: "unclear", label: "Unclear or confusing" },
  { value: "formatting", label: "Poor formatting" },
  { value: "other", label: "Other issue" },
] as const;

type FeedbackDialogProps = {
  type: FeedbackType;
  traceId?: string;
};

export function FeedbackDialog({ type, traceId }: FeedbackDialogProps) {
  const [open, setOpen] = useState(false);
  const [issueType, setIssueType] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const isPositive = type === "positive";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!traceId) {
      toast.error("Feedback is not available for this message");
      return;
    }

    setIsSubmitting(true);

    try {
      // Build comment with optional category prefix
      let comment = feedback.trim();
      if (!isPositive && issueType) {
        comment = comment ? `[${issueType}] ${comment}` : `[${issueType}]`;
      }

      // Send feedback to server API
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          traceId,
          value: isPositive ? 1 : 0,
          comment: comment || undefined,
        }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error ?? "Failed to submit feedback");
      }

      posthog.capture("feedback_submitted", {
        feedback_type: type,
        issue_type: !isPositive ? issueType : undefined,
        has_comment: Boolean(feedback.trim()),
      });

      toast.success("Thank you for your feedback!");
      setOpen(false);
      setIssueType("");
      setFeedback("");
      formRef.current?.reset();
    } catch (error) {
      console.error("Failed to submit feedback:", error);
      toast.error("Failed to submit feedback. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  // Show disabled button with tooltip when no trace ID
  if (!traceId) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <MessageAction
            label={
              isPositive ? "Give positive feedback" : "Give negative feedback"
            }
            tooltip=""
            className="group/action cursor-not-allowed opacity-50"
          >
            {isPositive ? (
              <ThumbsUpIcon className="text-muted-foreground size-3" />
            ) : (
              <ThumbsDownIcon className="text-muted-foreground size-3" />
            )}
          </MessageAction>
        </TooltipTrigger>
        <TooltipContent>Feedback not available for this message</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <MessageAction
          label={
            isPositive ? "Give positive feedback" : "Give negative feedback"
          }
          tooltip={
            isPositive ? "Give positive feedback" : "Give negative feedback"
          }
          className="group/action cursor-pointer"
        >
          {isPositive ? (
            <ThumbsUpIcon className="text-muted-foreground group-hover/action:text-foreground size-3 transition-colors" />
          ) : (
            <ThumbsDownIcon className="text-muted-foreground group-hover/action:text-foreground size-3 transition-colors" />
          )}
        </MessageAction>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form ref={formRef} onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Feedback</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {!isPositive && (
              <div className="space-y-2">
                <label className="text-muted-foreground text-sm">
                  What type of issue do you wish to report? (optional)
                </label>
                <Select value={issueType} onValueChange={setIssueType}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select..." />
                  </SelectTrigger>
                  <SelectContent>
                    {ISSUE_TYPES.map((issue) => (
                      <SelectItem key={issue.value} value={issue.value}>
                        {issue.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <label className="text-muted-foreground text-sm">
                Please provide details: (optional)
              </label>
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder={
                  isPositive
                    ? "What was satisfying about this response?"
                    : "What was unsatisfying about this response?"
                }
                className="min-h-24 resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Submit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
