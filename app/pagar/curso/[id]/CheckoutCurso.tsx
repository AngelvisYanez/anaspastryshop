"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ChevronLeft } from "lucide-react";
import { createCourseInscription, type PaymentMethod } from "@/lib/actions/inscription";
import type { WorkshopDetails } from "@/lib/utils/workshop";
import { ZoomQrDialog } from "@/components/ZoomQrDialog";
import { useCheckoutPayment } from "@/components/checkout/useCheckoutPayment";
import { useCheckoutCoupon } from "@/components/checkout/useCheckoutCoupon";
import { registerAndSignInForCheckout } from "@/components/checkout/useCheckoutRegister";
import { CheckoutWhatsAppField } from "@/components/checkout/CheckoutRegisterForm";
import { CheckoutCouponField } from "@/components/checkout/CheckoutCouponField";
import { CheckoutErrorBanner } from "@/components/checkout/CheckoutErrorBanner";
import { validateManualPayment } from "@/components/checkout/validateManualPayment";
import { MetaTrackEvent } from "@/components/MetaTrackEvent";
import { CursoPaymentStep, CursoSuccessStep } from "./CursoCheckoutSteps";
import { CursoAccountTabs, type AccountMode } from "./CursoAccountTabs";
import { CursoOrderSummary } from "./CursoOrderSummary";

interface CourseProps {
  id: string;
  title: string;
  price: number;
  totalHours: number;
}

export default function CheckoutCurso({
  course,
  workshopInfo,
  initialAccount,
}: {
  course: CourseProps;
  workshopInfo?: WorkshopDetails;
  initialAccount?: { email: string; whatsappNumber?: string };
}) {
  const router = useRouter();
  const [mode, setMode] = useState<AccountMode>("register");
  const [registeredAccount, setRegisteredAccount] = useState<typeof initialAccount>();
  const account = initialAccount ?? registeredAccount;
  const showingLogin = !account && mode === "login";
  const [refreshing, startRefresh] = useTransition();
  const [inscriptionId, setInscriptionId] = useState<string>();
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const coupon = useCheckoutCoupon(course.price, { cursoIds: [course.id] });
  const pay = useCheckoutPayment({ amountUsd: coupon.effectivePrice });

  const isWorkshop =
    workshopInfo?.isWorkshop ?? /workshop|taller|presencial/i.test(course.title);
  async function handleReceiptUpload(file: File) {
    setError(null);
    await pay.handleReceiptUpload(file, setError);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current || refreshing) return;
    const form = new FormData(e.currentTarget);
    if (showingLogin) {
      submitting.current = true;
      setLoading(true);
      setLoginError(null);
      try {
        const result = await signIn("credentials", {
          email: String(form.get("identifier") ?? "").trim(),
          password: String(form.get("loginPassword") ?? ""),
          redirect: false,
        });
        if (!result?.ok || result.error) {
          setLoginError("Revisa tu correo o usuario y contraseña e inténtalo de nuevo.");
          return;
        }
        startRefresh(() => router.refresh());
      } catch {
        setLoginError("No pudimos iniciar sesión. Revisa tu conexión e inténtalo de nuevo.");
      } finally {
        submitting.current = false;
        setLoading(false);
      }
      return;
    }

    if (coupon.couponLoading || pay.uploadingReceipt) return;
    setError(null);

    const validationError = validateManualPayment({
      reference: pay.reference,
      selectedMethod: pay.selectedMethod,
      phoneNumber: pay.phoneNumber,
      receiptImage: pay.receiptImage,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    const whatsappNumber = String(form.get("whatsappNumber") ?? "").replace(/[\s()-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(whatsappNumber)) {
      setError("Ingresa un WhatsApp válido con código de país (ej. +584121234567).");
      return;
    }

    submitting.current = true;
    setLoading(true);
    try {
      if (!account) {
        const name = String(form.get("name") ?? "").trim();
        if (!name) {
          setError("Ingresa tu nombre completo.");
          return;
        }
        form.set("name", name);
        form.set("whatsappNumber", whatsappNumber);
        const accountError = await registerAndSignInForCheckout(form);
        if (accountError) {
          setError(accountError);
          return;
        }
        setRegisteredAccount({ email: String(form.get("email")), whatsappNumber });
      }

      const result = await createCourseInscription({
        cursoId: course.id,
        method: pay.selectedMethod as PaymentMethod,
        reference: pay.reference.trim(),
        phoneNumber: pay.selectedMethod === "PAGO_MOVIL" ? pay.phoneNumber.trim() : undefined,
        whatsappNumber,
        whatsappMarketing: pay.whatsappMarketing,
        amountPaid: coupon.effectivePrice,
        receiptImage: pay.receiptImage || undefined,
      });
      if (!result.inscriptionId) {
        setError(result.error ?? "No pudimos registrar el comprobante. Inténtalo de nuevo.");
        return;
      }
      setInscriptionId(result.inscriptionId);
      window.scrollTo(0, 0);
    } catch {
      setError("No pudimos completar el envío. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <main id="main-content" className="min-h-screen bg-background pb-16">
      <MetaTrackEvent
        event="InitiateCheckout"
        params={{
          value: course.price,
          currency: "USD",
          content_type: "product",
          content_ids: [course.id],
          content_name: course.title,
        }}
      />
      <header className="bg-gradient-to-b from-brand-purple to-brand-purple-deep px-4 pt-24 pb-6 text-white sm:pb-8 xl:pt-36">
        <div className="mx-auto max-w-5xl">
          <Link href={`/cursos/${course.id}`} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-white/85 hover:text-white">
            <ChevronLeft size={16} aria-hidden="true" /> Volver al detalle
          </Link>
          <h1 className="font-display text-3xl font-black tracking-tight sm:text-4xl">
            {inscriptionId ? "Comprobante recibido" : "Tu orden de compra"}
          </h1>
        </div>
      </header>

      {inscriptionId ? (
        <div className="mx-auto mt-6 max-w-xl px-4">
          <CursoSuccessStep
            course={course}
            inscriptionId={inscriptionId}
            isWorkshop={isWorkshop}
            workshopInfo={workshopInfo}
            selectedMethod={pay.selectedMethod}
            reference={pay.reference}
            effectivePrice={coupon.effectivePrice}
            appliedCoupon={coupon.appliedCoupon}
          />
        </div>
      ) : (
        <div className="mx-auto mt-6 grid max-w-5xl gap-5 px-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
          <aside aria-label="Resumen de compra" className="space-y-4 lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1 lg:self-start">
            <CursoOrderSummary course={course} isWorkshop={isWorkshop} workshopInfo={workshopInfo} appliedCoupon={coupon.appliedCoupon} />
            {!showingLogin && (
              <fieldset disabled={loading} className="min-w-0">
                <legend className="sr-only">Cupón de descuento</legend>
                <CheckoutCouponField
                  inputId="curso-coupon"
                  couponInput={coupon.couponInput}
                  onCouponInput={coupon.setCouponInput}
                  applied={!!coupon.appliedCoupon}
                  loading={coupon.couponLoading}
                  message={coupon.couponMessage}
                  onApply={coupon.handleApplyCoupon}
                  onRemove={coupon.handleRemoveCoupon}
                />
              </fieldset>
            )}
          </aside>

          <form method="post" onSubmit={handleSubmit} className="min-w-0 lg:col-start-1 lg:row-start-1">
            <fieldset disabled={loading || refreshing} className="min-w-0 space-y-5">
              <legend className="sr-only">Datos de la compra</legend>
              <section aria-labelledby="course-account-heading" className="space-y-4 rounded-3xl border border-card-border bg-card p-5 shadow-sm sm:p-7">
                <h2 id="course-account-heading" className="text-lg font-bold text-foreground">Datos de contacto</h2>
                {account ? (
                  <>
                    <p className="break-all text-sm text-muted">{account.email}</p>
                    <CheckoutWhatsAppField key={account.email} id="curso-whatsapp" defaultValue={account.whatsappNumber} />
                  </>
                ) : (
                  <CursoAccountTabs mode={mode} onChange={setMode} loading={loading || refreshing} loginError={loginError} />
                )}
              </section>

              {!showingLogin && (
                <CursoPaymentStep
                  effectivePrice={coupon.effectivePrice}
                  couponLoading={coupon.couponLoading}
                  pay={pay}
                  loading={loading}
                  submitLabel="Enviar comprobante y confirmar orden"
                  onReceiptUpload={handleReceiptUpload}
                  submitFeedback={<CheckoutErrorBanner error={error} />}
                />
              )}
            </fieldset>
          </form>
        </div>
      )}

      <ZoomQrDialog
        dialogRef={pay.zoomDialogRef}
        url={pay.zoomQrUrl}
        onClose={() => pay.setZoomQrUrl(null)}
      />
    </main>
  );
}
