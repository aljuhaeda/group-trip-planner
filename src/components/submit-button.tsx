"use client";

import { useFormStatus } from "react-dom";

export default function SubmitButton({
  children,
  className = "",
  pendingLabel,
  disabled = false,
}: {
  children: React.ReactNode;
  className?: string;
  pendingLabel: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} aria-busy={pending} className={`btn ${className}`}>
      {pending ? pendingLabel : children}
    </button>
  );
}
