import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  children: ReactNode;
};

export default function Button({ variant = "primary", className = "", children, ...props }: Props) {
  return (
    <button className={[`zara-button`, `zara-button--${variant}`, className].filter(Boolean).join(" ")} {...props}>
      {children}
    </button>
  );
}
