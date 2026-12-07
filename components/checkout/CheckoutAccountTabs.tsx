"use client";

import { useId } from "react";
import Link from "next/link";
import { CheckoutAccountFields } from "@/components/checkout/CheckoutRegisterForm";
import { CheckoutErrorBanner } from "@/components/checkout/CheckoutErrorBanner";

const tabs = [
  { mode: "register", label: "Soy cliente nuevo" },
  { mode: "login", label: "Ya tengo cuenta" },
] as const;

export type AccountMode = (typeof tabs)[number]["mode"];

const inputClassName = "w-full rounded-2xl border border-card-border bg-background px-4 py-4 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-accent";

export function CheckoutAccountTabs({ idPrefix, mode, onChange, loading, loginError }: {
  idPrefix: string;
  mode: AccountMode;
  onChange: (mode: AccountMode) => void;
  loading: boolean;
  loginError: string | null;
}) {
  const id = useId();
  const showingLogin = mode === "login";

  return (
    <>
      <div role="tablist" aria-label="Tipo de cuenta" className="grid grid-cols-2 gap-1 rounded-2xl border border-card-border bg-section-alt p-1">
        {tabs.map(({ mode: value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`${id}-${value}`}
            aria-controls={`${id}-${value}-panel`}
            aria-selected={value === mode}
            tabIndex={value === mode ? 0 : -1}
            onClick={() => onChange(value)}
            onKeyDown={(event) => {
              const next = {
                ArrowLeft: value === "login" ? "register" : "login",
                ArrowRight: value === "login" ? "register" : "login",
                Home: "register",
                End: "login",
              }[event.key] as AccountMode | undefined;
              if (!next) return;
              event.preventDefault();
              onChange(next);
              document.getElementById(`${id}-${next}`)?.focus();
            }}
            className="min-h-11 rounded-xl px-2 py-2 text-sm font-bold text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent aria-selected:bg-accent-solid aria-selected:text-white"
          >
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-register-panel`} aria-labelledby={`${id}-register`} hidden={showingLogin}>
        <fieldset disabled={showingLogin} className="min-w-0 space-y-4">
          <legend className="sr-only">Datos de registro</legend>
          <p className="text-sm text-muted">Crearemos tu cuenta al enviar el comprobante. Podrás usarla para acceder a tus cursos.</p>
          <CheckoutAccountFields idPrefix={idPrefix} passwordLabel="Crea tu contraseña" />
        </fieldset>
      </div>

      <div role="tabpanel" id={`${id}-login-panel`} aria-labelledby={`${id}-login`} hidden={!showingLogin}>
        {showingLogin && (
          <div className="space-y-4">
            <div>
              <label htmlFor={`${id}-identifier`} className="mb-2 block text-sm font-semibold">Correo o nombre de usuario</label>
              <input id={`${id}-identifier`} name="identifier" autoComplete="username" required className={inputClassName} />
            </div>
            <div>
              <label htmlFor={`${id}-password`} className="mb-2 block text-sm font-semibold">Contraseña</label>
              <input id={`${id}-password`} name="loginPassword" type="password" autoComplete="current-password" required className={inputClassName} />
            </div>
            <Link href="/olvide-mi-contrasena" className="inline-block text-sm font-semibold text-accent underline underline-offset-2">
              ¿Olvidaste tu contraseña?
            </Link>
            <CheckoutErrorBanner error={loginError} />
            <button type="submit" disabled={loading} aria-busy={loading} className="w-full rounded-2xl bg-accent-solid px-4 py-4 font-bold text-white hover:bg-accent-solid-hover disabled:opacity-50">
              {loading ? "Iniciando sesión…" : "Iniciar sesión y continuar"}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
