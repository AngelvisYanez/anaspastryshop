"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { registerUser } from "@/lib/actions/auth";
import type { CheckoutStep } from "@/components/checkout/CheckoutStepIndicator";

export async function registerAndSignInForCheckout(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return "La contraseña debe tener al menos 8 caracteres";

  formData.set("email", email);
  const result = await registerUser(formData);
  const existingAccount = result.error === "El correo ya está registrado";
  if (result.error && !existingAccount) return result.error;

  const session = await signIn("credentials", { email, password, redirect: false });
  if (!session?.ok || session.error) {
    return existingAccount
      ? "Este correo ya tiene cuenta. Revisa tu contraseña e inténtalo de nuevo."
      : "Tu cuenta se creó. Vuelve a enviar el formulario con la misma contraseña para completar tu compra.";
  }
  return null;
}

export function useCheckoutRegister(setStep: (step: CheckoutStep) => void, onRegisteredWhatsApp?: (number: string) => void) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const whatsappNumber = String(formData.get("whatsappNumber") ?? "").trim();

    try {
      const accountError = await registerAndSignInForCheckout(formData);
      if (accountError) {
        setError(accountError);
        return;
      }

      onRegisteredWhatsApp?.(whatsappNumber);
      setStep(2);
    } catch (err) {
      console.error("[checkout] register/sign-in failed:", err);
      setError(
        "No pudimos completar el registro ahora. Revisa tu conexión e inténtalo de nuevo."
      );
    } finally {
      setLoading(false);
    }
  }

  return { loading, setLoading, error, setError, handleRegister };
}
