import type { Experimental_GeneratedImage } from "ai";

import { cn } from "@/lib/utils";

export type ImageProps = Experimental_GeneratedImage & {
  className?: string;
  alt?: string;
};

export const Image = ({
  base64,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  uint8Array,
  mediaType,
  ...props
}: ImageProps) => (
  // eslint-disable-next-line @next/next/no-img-element -- Using base64 data URLs which are not supported by next/image
  <img
    {...props}
    alt={props.alt}
    className={cn(
      "h-auto max-w-full overflow-hidden rounded-md",
      props.className
    )}
    src={`data:${mediaType};base64,${base64}`}
  />
);
