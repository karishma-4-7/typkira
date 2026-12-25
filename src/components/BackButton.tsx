import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { navigateBackOrFallback } from "./backNavigation";

interface BackButtonProps {
  fallbackTo?: string;
  label?: string;
  className?: string;
}

export function BackButton({ fallbackTo = "/", label = "Back", className = "app-back-button" }: BackButtonProps) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className={className}
      onClick={() => navigateBackOrFallback(navigate, fallbackTo)}
    >
      <ArrowLeft size={15} /> {label}
    </button>
  );
}
