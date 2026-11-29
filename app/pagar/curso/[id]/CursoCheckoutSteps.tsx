"use client";

import type { CouponResult } from "@/lib/actions/coupons";
import type { WorkshopDetails } from "@/lib/utils/workshop";
import GatewayDetails from "@/app/pagar/bolsa/GatewayDetails";
import { PaymentMethodsGrid } from "@/components/PaymentMethodsGrid";
import { GatewayPanel } from "@/components/GatewayPanel";
import { MANUAL_PROVIDERS } from "@/components/checkout/manualProviders";
import {
  CheckoutSuccessPanel,
  SuccessDetailRow,
} from "@/components/checkout/CheckoutSuccessPanel";

type PaySlice = {
  availableManual: { key: string; label: string; badge: string; Icon: React.ElementType }[];
  selectedMethod: string;
  setSelectedMethod: (v: string) => void;
  gatewaysLoading: boolean;
  activeGateway: unknown;
  config: Record<string, string>;
  totalBolivares: number | null;
  effectiveBcvRate: number | null;
  bcvLoading: boolean;
  bcvDate: string | null;
  reference: string;
  setReference: (v: string) => void;
  phoneNumber: string;
  setPhoneNumber: (v: string) => void;
  whatsappMarketing: boolean;
  setWhatsappMarketing: (v: boolean) => void;
  receiptImage: string | null;
  setReceiptImage: (v: string | null) => void;
  uploadingReceipt: boolean;
  setZoomQrUrl: (v: string | null) => void;
};

export function CursoPaymentStep({
  effectivePrice,
  couponLoading,
  pay,
  loading,
  submitLabel,
  onReceiptUpload,
  submitFeedback,
}: {
  effectivePrice: number;
  couponLoading: boolean;
  pay: PaySlice;
  loading: boolean;
  submitLabel: string;
  onReceiptUpload: (file: File) => void;
  submitFeedback: React.ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-5" aria-labelledby="course-payment-heading">
      <h2 id="course-payment-heading" className="text-lg font-bold text-foreground">Métodos de pago</h2>

      {pay.availableManual.length > 0 && (
        <PaymentMethodsGrid
          methods={pay.availableManual}
          selectedKey={pay.selectedMethod}
          onSelect={pay.setSelectedMethod}
        />
      )}

      <GatewayPanel loading={pay.gatewaysLoading} hasGateway={!!pay.activeGateway}>
        <GatewayDetails
          selectedMethod={pay.selectedMethod}
          config={pay.config}
          effectivePrice={effectivePrice}
          totalBolivares={pay.totalBolivares}
          effectiveBcvRate={pay.effectiveBcvRate}
          bcvLoading={pay.bcvLoading}
          bcvDate={pay.bcvDate}
          reference={pay.reference}
          onReference={pay.setReference}
          phoneNumber={pay.phoneNumber}
          onPhoneNumber={pay.setPhoneNumber}
          whatsappMarketing={pay.whatsappMarketing}
          onWhatsappMarketing={pay.setWhatsappMarketing}
          receiptImage={pay.receiptImage}
          onReceiptChange={pay.setReceiptImage}
          uploadingReceipt={pay.uploadingReceipt}
          onUpload={onReceiptUpload}
          loading={loading}
          onZoomQr={pay.setZoomQrUrl}
          submitLabel={submitLabel}
          submitDisabled={couponLoading}
          submitFeedback={submitFeedback}
        />
      </GatewayPanel>
    </section>
  );
}

export function CursoSuccessStep({
  course,
  inscriptionId,
  isWorkshop,
  workshopInfo,
  selectedMethod,
  reference,
  effectivePrice,
  appliedCoupon,
}: {
  course: { id: string; title: string };
  inscriptionId: string;
  isWorkshop: boolean;
  workshopInfo?: WorkshopDetails;
  selectedMethod: string;
  reference: string;
  effectivePrice: number;
  appliedCoupon: CouponResult | null;
}) {
  return (
    <CheckoutSuccessPanel
      description={
        <p>Recibimos el comprobante para <strong>{course.title}</strong>.</p>
      }
      details={
        <>
          <SuccessDetailRow label="Orden:" value={<span className="break-all font-mono">{inscriptionId}</span>} />
          <SuccessDetailRow label="Programa:" value={course.title} />
          <SuccessDetailRow
            label="Modalidad:"
            value={isWorkshop ? "Workshop Presencial" : "Curso Online"}
          />
          {isWorkshop && workshopInfo?.location && (
            <SuccessDetailRow label="Ubicación:" value={workshopInfo.location} />
          )}
          <SuccessDetailRow
            label="Método:"
            value={
              MANUAL_PROVIDERS.find((p) => p.key === selectedMethod)?.label ?? selectedMethod
            }
          />
          <SuccessDetailRow
            label="Referencia:"
            value={<span className="font-mono">{reference}</span>}
          />
          <SuccessDetailRow
            label="Monto Pagado:"
            value={
              <span className="font-mono text-emerald-600 dark:text-emerald-400">
                ${effectivePrice} USD
                {appliedCoupon && ` (Cupón: ${appliedCoupon.code})`}
              </span>
            }
          />
          <SuccessDetailRow
            label="Estado:"
            value={
              <span className="bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold px-2 py-0.5 rounded-full text-[11px] uppercase">
                Pendiente de verificación
              </span>
            }
          />
        </>
      }
      primaryHref={`/dashboard/cursos/${course.id}`}
      primaryLabel="Ver Contenido en el Dashboard"
    />
  );
}
