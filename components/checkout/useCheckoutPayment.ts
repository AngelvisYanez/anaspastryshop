"use client";

import { useEffect, useRef, useState } from "react";
import { MANUAL_PROVIDERS, PROVIDER_ORDER } from "@/components/checkout/manualProviders";

export type GatewayItem = {
  provider: string;
  config: Record<string, string>;
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function useCheckoutPayment({
  enabled = true,
  amountUsd,
  initialWhatsApp = "",
}: {
  enabled?: boolean;
  amountUsd: number;
  initialWhatsApp?: string;
}) {
  const [gateways, setGateways] = useState<GatewayItem[]>([]);
  const [gatewaysLoading, setGatewaysLoading] = useState(enabled);
  const [selectedMethod, setSelectedMethod] = useState("PAGO_MOVIL");

  const [reference, setReference] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState(initialWhatsApp);
  const [whatsappMarketing, setWhatsappMarketing] = useState(false);
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const [bcvRate, setBcvRate] = useState<number | null>(null);
  const [bcvDate, setBcvDate] = useState<string | null>(null);
  const [bcvLoading, setBcvLoading] = useState(false);

  const [zoomQrUrl, setZoomQrUrl] = useState<string | null>(null);
  const zoomDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = zoomDialogRef.current;
    if (!el) return;
    if (zoomQrUrl && !el.open) el.showModal();
    else if (!zoomQrUrl && el.open) el.close();
  }, [zoomQrUrl]);

  // react-doctor-disable-next-line react-doctor/no-fetch-in-effect -- gateways and euro BCV rate must be current at checkout
  // react-doctor-disable-next-line react-doctor/no-set-state-after-await-in-effect -- cancelled guard skips updates after unmount
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    async function loadGateways() {
      try {
        const response = await fetch("/api/gateways");
        if (!response.ok) return;
        const data = await response.json();
        if (cancelled) return;
        const active: GatewayItem[] = data.gateways || [];
        setGateways(active);
        const first = PROVIDER_ORDER.find((k) => active.some((g) => g.provider === k));
        if (first) setSelectedMethod(first);
      } catch (err) {
        console.error("Error loading payment methods:", err);
      } finally {
        if (!cancelled) setGatewaysLoading(false);
      }
    }

    async function loadBcvRate() {
      try {
        const response = await fetch("/api/bcv");
        if (!response.ok) return;
        const data = await response.json();
        if (cancelled) return;
        const rate = Number(data.rate);
        if (data.success && Number.isFinite(rate) && rate > 0) {
          setBcvRate(rate);
          setBcvDate(data.date || null);
        }
      } catch (err) {
        console.error("Error loading BCV rate:", err);
      } finally {
        if (!cancelled) setBcvLoading(false);
      }
    }

    setGatewaysLoading(true);
    setBcvLoading(true);
    void loadGateways();
    void loadBcvRate();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const activeGateway = gateways.find((g) => g.provider === selectedMethod);
  const config = activeGateway?.config || {};

  const effectiveBcvRate = bcvRate;
  const totalBolivares =
    effectiveBcvRate && amountUsd > 0 ? round2(amountUsd * effectiveBcvRate) : null;

  const availableManual = MANUAL_PROVIDERS.filter((mp) =>
    gateways.some((g) => g.provider === mp.key)
  );

  async function handleReceiptUpload(file: File, onError: (msg: string) => void) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onError("Solo se aceptan imágenes.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onError("El archivo no debe superar 5MB.");
      return;
    }
    setUploadingReceipt(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
        reader.readAsDataURL(file);
      });
      setReceiptImage(dataUrl);
    } catch {
      onError("Error al leer el comprobante.");
    } finally {
      setUploadingReceipt(false);
    }
  }

  return {
    gateways,
    gatewaysLoading,
    selectedMethod,
    setSelectedMethod,
    reference,
    setReference,
    phoneNumber,
    setPhoneNumber,
    whatsappNumber,
    setWhatsappNumber,
    whatsappMarketing,
    setWhatsappMarketing,
    receiptImage,
    setReceiptImage,
    uploadingReceipt,
    bcvRate,
    bcvDate,
    bcvLoading,
    zoomQrUrl,
    setZoomQrUrl,
    zoomDialogRef,
    activeGateway,
    config,
    effectiveBcvRate,
    totalBolivares,
    availableManual,
    handleReceiptUpload,
  };
}
