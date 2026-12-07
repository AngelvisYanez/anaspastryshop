import { expect, it, vi } from "vitest";
import { POST } from "@/app/api/checkout/course/route";
import { stripe } from "@/lib/stripe";

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "student" } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    curso: { findUnique: async () => ({ title: "Pastelería", description: "Curso", price: 50 }) },
    coursePurchase: { findUnique: async () => null, upsert: async () => ({}) },
  },
}));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    checkout: {
      sessions: {
        create: vi.fn().mockResolvedValue({ url: "https://checkout.stripe.test/session", payment_intent: "pi_test" }),
      },
    },
  },
}));

it("uses the public site for both Stripe return URLs", async () => {
  vi.stubEnv("NEXTAUTH_URL", "https://anaspastryshop.vercel.app");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://anaspastryshop.com/");
  try {
    const response = await POST(new Request("https://anaspastryshop.com/api/checkout/course", {
      method: "POST",
      body: JSON.stringify({ cursoId: "course-1" }),
    }));

    expect(response.ok).toBe(true);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(expect.objectContaining({
      success_url: "https://anaspastryshop.com/pagar/confirmacion?session_id={CHECKOUT_SESSION_ID}&type=course",
      cancel_url: "https://anaspastryshop.com/cursos/course-1",
    }));
  } finally {
    vi.unstubAllEnvs();
  }
});
