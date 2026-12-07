"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShoppingBag, CheckCircle } from "lucide-react";
import { createBulkCourseInscriptions, type PaymentMethod } from "@/lib/actions/inscription";
import PageHero from "@/components/PageHero";
import { ZoomQrDialog } from "@/components/ZoomQrDialog";
import { CheckoutAccountTabs, type AccountMode } from "@/components/checkout/CheckoutAccountTabs";
import { CheckoutCouponField } from "@/components/checkout/CheckoutCouponField";
import { CheckoutErrorBanner } from "@/components/checkout/CheckoutErrorBanner";
import { CheckoutWhatsAppField } from "@/components/checkout/CheckoutRegisterForm";
import { useCheckoutPayment } from "@/components/checkout/useCheckoutPayment";
import { useCheckoutCoupon } from "@/components/checkout/useCheckoutCoupon";
import { registerAndSignInForCheckout, signInForCheckout } from "@/components/checkout/useCheckoutRegister";
import { validateManualPayment } from "@/components/checkout/validateManualPayment";
import { useCart } from "@/components/cart/CartContext";
import { BolsaOrderSummary, type BagCourse } from "./BolsaOrderSummary";
import { BolsaPaymentStep, BolsaSuccessStep } from "./BolsaCheckoutSteps";

export type { BagCourse };

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function distributeAmounts(prices: number[], finalTotal: number): number[] {
  const rawTotal = prices.reduce((a, b) => a + b, 0);
  if (finalTotal >= rawTotal || prices.length === 0) {
    return prices.map((p) => round2(p));
  }
  const scale = finalTotal / rawTotal;
  const amounts = prices.map((p) => round2(p * scale));
  const diff = round2(finalTotal - amounts.reduce((a, b) => a + b, 0));
  amounts[amounts.length - 1] = round2(amounts[amounts.length - 1] + diff);
  return amounts;
}

export default function CheckoutBolsa({
  courses,
  skippedApproved,
  initialAccount,
}: {
  courses: BagCourse[];
  skippedApproved: number;
  initialAccount?: { email: string; whatsappNumber?: string };
}) {
  const router = useRouter();
  const { clearBag } = useCart();
  const [mode, setMode] = useState<AccountMode>("register");
  const [registeredAccount, setRegisteredAccount] = useState<typeof initialAccount>();
  const [refreshing, startRefresh] = useTransition();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const submitting = useRef(false);

  const account = initialAccount ?? registeredAccount;
  const showingLogin = !account && mode === "login";
  const busy = loading || refreshing;
  const total = courses.reduce((sum, course) => sum + course.price, 0);
  const coupon = useCheckoutCoupon(total, { cursoIds: courses.map((course) => course.id) });
  const pay = useCheckoutPayment({ amountUsd: coupon.effectivePrice });
  const submitLabel = `Confirmar Pago${coupon.appliedCoupon ? "" : " de la Bolsa"} ($${coupon.effectivePrice} USD)`;

  async function handleReceiptUpload(file: File) {
    setError(null);
    await pay.handleReceiptUpload(file, setError);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || busy || submitted) return;
    const form = new FormData(event.currentTarget);

    if (showingLogin) {
      submitting.current = true;
      setLoading(true);
      setLoginError(null);
      try {
        const loginError = await signInForCheckout(form);
        if (loginError) {
          setLoginError(loginError);
          return;
        }
        startRefresh(() => router.refresh());
      } finally {
        submitting.current = false;
        setLoading(false);
      }
      return;
    }

    if (coupon.couponLoading || pay.uploadingReceipt || !pay.activeGateway) return;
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

        const accountError = await registerAndSignInForCheckout(form, { requireLoginForExistingAccount: true });
        if (accountError) {
          setError(accountError);
          return;
        }
        setRegisteredAccount({ email: String(form.get("email")), whatsappNumber });
      }

      const amounts = distributeAmounts(courses.map((course) => course.price), coupon.effectivePrice);
      const result = await createBulkCourseInscriptions({
        items: courses.map((course, index) => ({ cursoId: course.id, amountPaid: amounts[index] })),
        method: pay.selectedMethod as PaymentMethod,
        reference: pay.reference.trim(),
        phoneNumber: pay.selectedMethod === "PAGO_MOVIL" ? pay.phoneNumber.trim() : undefined,
        whatsappNumber,
        whatsappMarketing: pay.whatsappMarketing,
        receiptImage: pay.receiptImage || undefined,
      });
      if (!result.success) {
        setError(result.error ?? "No pudimos registrar el comprobante. Inténtalo de nuevo.");
        return;
      }

      clearBag();
      setSubmitted(true);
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
      <PageHero
        backHref="/cursos"
        backLabel="Volver al Catálogo"
        badge={
          <div className="flex items-center justify-center gap-2 bg-white/15 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10 w-fit mx-auto text-xs font-semibold text-white/90">
            <ShoppingBag size={16} className="text-pink-200" />
            <span>
              {courses.length} {courses.length === 1 ? "Formación" : "Formaciones"} en tu Bolsa
            </span>
          </div>
        }
        title={submitted ? "¡Comprobante de inscripción recibido!" : "Tu orden de compra"}
        className="mb-12"
      />

      {submitted ? (
        <div className="mx-auto max-w-xl px-4">
          <BolsaSuccessStep
            courses={courses}
            selectedMethod={pay.selectedMethod}
            reference={pay.reference}
            effectivePrice={coupon.effectivePrice}
            appliedCoupon={coupon.appliedCoupon}
          />
        </div>
      ) : (
        <div className="mx-auto grid max-w-5xl gap-5 px-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
          <aside aria-label="Resumen de compra" className="space-y-4 lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1 lg:self-start">
            {skippedApproved > 0 && (
              <div className="flex items-center gap-2 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700 dark:border-green-800 dark:bg-green-950/20 dark:text-green-400">
                <CheckCircle size={16} className="shrink-0" aria-hidden="true" />
                {skippedApproved === 1
                  ? "Se retiró una formación del total porque ya tienes acceso."
                  : `Se retiraron ${skippedApproved} formaciones del total porque ya tienes acceso.`}
              </div>
            )}
            <BolsaOrderSummary
              courses={courses}
              total={total}
              effectivePrice={coupon.effectivePrice}
              appliedCoupon={coupon.appliedCoupon}
            />
            {!showingLogin && (
              <fieldset disabled={busy} className="min-w-0">
                <legend className="sr-only">Cupón de descuento</legend>
                <CheckoutCouponField
                  inputId="bolsa-coupon"
                  couponInput={coupon.couponInput}
                  onCouponInput={coupon.setCouponInput}
                  applied={!!coupon.appliedCoupon}
                  loading={coupon.couponLoading}
                  message={coupon.couponMessage}
                  onApply={coupon.handleApplyCoupon}
                  onRemove={coupon.handleRemoveCoupon}
                  onUsePromo={courses.length >= 2 ? () => coupon.setCouponInput("TODOSLOSCURSOS") : undefined}
                />
              </fieldset>
            )}
          </aside>

          <form method="post" onSubmit={handleSubmit} className="min-w-0 lg:col-start-1 lg:row-start-1">
            <fieldset disabled={busy} className="min-w-0 space-y-5">
              <legend className="sr-only">Datos de la compra</legend>
              <section aria-labelledby="bag-account-heading" className="space-y-4 rounded-3xl border border-card-border bg-card p-5 shadow-sm sm:p-7">
                <h2 id="bag-account-heading" className="text-lg font-bold text-foreground">Datos de contacto</h2>
                {account ? (
                  <>
                    <p className="break-all text-sm text-muted">{account.email}</p>
                    <CheckoutWhatsAppField key={account.email} id="bolsa-whatsapp" defaultValue={account.whatsappNumber} />
                  </>
                ) : (
                  <CheckoutAccountTabs
                    idPrefix="bolsa"
                    mode={mode}
                    onChange={setMode}
                    loading={busy}
                    loginError={loginError}
                  />
                )}
              </section>

              {!showingLogin && (
                <BolsaPaymentStep
                  effectivePrice={coupon.effectivePrice}
                  couponLoading={coupon.couponLoading}
                  pay={pay}
                  loading={busy}
                  submitLabel={submitLabel}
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
