import { renderToStaticMarkup } from "react-dom/server";
import { signIn } from "next-auth/react";
import { describe, expect, it, vi } from "vitest";
import CheckoutCurso from "@/app/pagar/curso/[id]/CheckoutCurso";
import { CheckoutAccountTabs } from "@/components/checkout/CheckoutAccountTabs";
import { registerAndSignInForCheckout } from "@/components/checkout/useCheckoutRegister";
import { registerUser } from "@/lib/actions/auth";

vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/actions/auth", () => ({ registerUser: vi.fn() }));
vi.mock("@/lib/actions/inscription", () => ({ createCourseInscription: vi.fn() }));
vi.mock("@/lib/actions/coupons", () => ({ validateCoupon: vi.fn() }));
vi.mock("@/components/MetaTrackEvent", () => ({ MetaTrackEvent: () => null }));
vi.mock("@/components/checkout/useCheckoutPayment", async () => {
  const { MANUAL_PROVIDERS } = await import("@/components/checkout/manualProviders");
  return {
    useCheckoutPayment: () => ({
      activeGateway: true,
      availableManual: MANUAL_PROVIDERS,
      selectedMethod: "BANK_TRANSFER",
      config: {},
      reference: "",
      receiptImage: null,
    }),
  };
});

const course = { id: "c1", title: "Merengue italiano", price: 45, totalHours: 2 };

describe("compra directa de un curso", () => {
  it("muestra la orden y los métodos de pago junto al formulario de contacto", () => {
    const html = renderToStaticMarkup(<CheckoutCurso course={course} />);
    expect(html).toContain("Tu orden de compra");
    expect(html).toContain(course.title);
    expect(html).toContain("Pago Móvil");
    expect(html).toContain("Binance Pay");

    const forms = html.match(/<form\b[\s\S]*?<\/form>/g);
    expect(forms).toHaveLength(1);
    expect(forms?.[0]).toContain('name="email"');
    expect(forms?.[0]).toContain('name="password"');
    expect(forms?.[0]).toContain('name="whatsappNumber"');
    expect(forms?.[0]).toContain("Soy cliente nuevo");
    expect(forms?.[0]).toContain("Ya tengo cuenta");
    expect(forms?.[0]).not.toContain('name="identifier"');
    expect(forms?.[0]).toContain("Captura o Comprobante de Pago");
    expect(forms?.[0]).toContain("Enviar comprobante y confirmar orden");
  });

  it("pide solo las credenciales de acceso en la pestaña de cuentas existentes", () => {
    const html = renderToStaticMarkup(
      <CheckoutAccountTabs idPrefix="curso" mode="login" onChange={() => {}} loading={false} loginError={null} />,
    );
    expect(html).toMatch(/autocomplete="username"/i);
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toContain("Iniciar sesión y continuar");
    expect(html).toMatch(/hidden=""><fieldset disabled=""/);
  });

  it("precarga el contacto cuando el alumno ya inició sesión", () => {
    const html = renderToStaticMarkup(
      <CheckoutCurso course={course} initialAccount={{ email: "alumna@example.com", whatsappNumber: "+584121234567" }} />,
    );
    expect(html).toContain("alumna@example.com");
    expect(html).toContain('value="+584121234567"');
    expect(html).not.toContain('name="password"');
  });

  it("permite usar una cuenta existente con el mismo formulario", async () => {
    vi.mocked(registerUser).mockResolvedValue({ error: "El correo ya está registrado" });
    vi.mocked(signIn).mockResolvedValue({ ok: true, status: 200, url: null } as never);
    const form = new FormData();
    form.set("email", " Alumna@Example.com ");
    form.set("password", "contraseña-ejemplo");

    expect(await registerAndSignInForCheckout(form)).toBeNull();
    expect(signIn).toHaveBeenCalledWith("credentials", {
      email: "alumna@example.com",
      password: "contraseña-ejemplo",
      redirect: false,
    });
  });
});
