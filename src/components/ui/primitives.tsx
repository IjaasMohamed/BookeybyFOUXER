import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva("button", {
  variants: { variant: { primary: "button-primary", quiet: "button-quiet" } },
  defaultVariants: { variant: "primary" },
});

export function Button({ className, variant, type = "button", ...props }:
  ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={cn(buttonVariants({ variant }), className)} {...props} />;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("input", className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"details">) {
  return <details className={cn("card", className)} {...props} />;
}

const statuses = { available: "Available", held: "Held", closed: "Closed" } as const;
export function SlotStatus({ state }: { state: keyof typeof statuses }) {
  return <span className="slot-status" data-state={state}>{statuses[state]}</span>;
}

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("skeleton", className)} aria-hidden="true" {...props} />;
}
