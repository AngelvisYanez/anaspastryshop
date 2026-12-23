import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";

export const PUBLIC_PAYMENT_METHODS_TAG = "public-payment-methods";

export async function getEnabledPaymentProviders() {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_PAYMENT_METHODS_TAG);
  return prisma.paymentGatewayConfig.findMany({
    where: { isEnabled: true },
    select: { provider: true },
  });
}
