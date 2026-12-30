import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

// Knappar i shadcn/ui:s struktur, stylade efter vinbarens tema.
const variants = {
  primary: "bg-accent text-bg hover:bg-accent-strong",
  outline: "border border-line bg-transparent text-fg hover:bg-raised",
  ghost: "bg-transparent text-fg hover:bg-raised",
  danger: "border border-danger text-danger hover:bg-raised",
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants };

export function Button({ variant = "primary", className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[15px] font-medium transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
