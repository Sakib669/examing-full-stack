import type { ButtonHTMLAttributes } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-55",
  {
    variants: {
      variant: {
        primary: "bg-brand text-brand-on hover:bg-brand-strong",
        secondary: "border border-line bg-surface text-ink hover:bg-chip",
        soft: "bg-brand-soft text-brand-strong hover:brightness-95 dark:hover:brightness-110",
        ghost: "text-muted hover:bg-chip hover:text-ink",
        danger: "border border-danger/30 bg-danger-soft text-danger hover:brightness-95",
      },
      size: {
        sm: "min-h-9 px-3 text-xs",
        md: "min-h-12 px-4",
        lg: "min-h-14 px-5 text-base",
        icon: "h-12 w-12",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
