import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { signIn } from "next-auth/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Page from "@/app/pagar/bolsa/page";
import CartDrawer from "@/components/cart/CartDrawer";
import { registerAndSignInForCheckout, signInForCheckout } from "@/components/checkout/useCheckoutRegister";
import { registerUser } from "@/lib/actions/auth";
import { createBulkCourseInscriptions } from "@/lib/actions/inscription";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  findCourses: vi.fn(),
  findInscriptions: vi.fn(),
  findUser: vi.fn(),
  getImages: vi.fn(),
  clearBag: vi.fn(),
}));

vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/actions/auth", () => ({ registerUser: vi.fn() }));
vi.mock("@/lib/actions/coupons", () => ({ validateCoupon: vi.fn() }));
vi.mock("@/lib/actions/inscription", () => ({ createBulkCourseInscriptions: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    curso: { findMany: mocks.findCourses },
    inscription: { findMany: mocks.findInscriptions },
    user: { findUnique: mocks.findUser },
  },
}));
vi.mock("@/lib/data/compact-course-images", () => ({ getCompactCourseImages: mocks.getImages }));
vi.mock("@/components/cart/CartContext", () => ({
  useCart: () => ({
    items: [
      { id: "merengue-italiano", title: "Merengue Italiano", price: 45 },
      { id: "cake-de-pina", title: "Cake de Piña", price: 20 },
    ],
    isOpen: true,
    total: 65,
    closeCart: vi.fn(),
    clearBag: mocks.clearBag,
  }),
}));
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

const updatedAt = new Date("2026-11-18T00:00:00Z");
const rows = [
  { id: "course-1", slug: "cake-de-pina", title: "Cake de Piña", price: 20, isLive: false, content: null },
  { id: "course-2", slug: "merengue-italiano", title: "Merengue Italiano", price: 45, isLive: false, content: null },
  {
    id: "workshop-1", slug: "merengue-italiano-presencial", title: "Taller de Merengue", price: 70,
    isLive: true, content: '{"slug":"merengue-italiano-presencial"}',
  },
].map((course) => ({ ...course, updatedAt }));

async function renderBag(items: string) {
  const stream = await renderToReadableStream(<Page searchParams={Promise.resolve({ items })} />);
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  mocks.auth.mockResolvedValue(null);
  mocks.findCourses.mockResolvedValue(rows);
  mocks.findInscriptions.mockResolvedValue([]);
  mocks.getImages.mockResolvedValue(new Map([["course-2", "data:image/"]]));
});

describe("checkout de la bolsa", () => {
  it("envía ambas formaciones al checkout desde el botón de la bolsa", () => {
    const html = renderToStaticMarkup(<CartDrawer />);
    expect(html).toMatch(/href="\/pagar\/bolsa\?items=merengue-italiano%2Ccake-de-pina"[^>]*><span role="status">Finalizar Compra/);
  });

  it("muestra el estado de carga mientras espera los cursos", async () => {
    let finishQuery!: (courses: typeof rows) => void;
    mocks.findCourses.mockReturnValueOnce(new Promise<typeof rows>((resolve) => {
      finishQuery = resolve;
    }));
    const stream = await renderToReadableStream(
      <div>
        <Page searchParams={Promise.resolve({ items: "merengue-italiano" })} />
      </div>,
    );
    const reader = stream.getReader();
    const firstChunk = await reader.read();
    finishQuery(rows);
    const decoder = new TextDecoder();
    let checkout = "";
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      checkout += decoder.decode(chunk.value, { stream: true });
    }
    checkout += decoder.decode();

    expect(new TextDecoder().decode(firstChunk.value)).toContain("Cargando tu bolsa");
    expect(checkout).toContain("Soy cliente nuevo");
  });

  it("carga todas las formaciones sin pedir imágenes pesadas y muestra las dos opciones de cuenta", async () => {
    const html = await renderBag("merengue-italiano,cake-de-pina");

    expect(mocks.findCourses).toHaveBeenCalledWith({
      where: { OR: expect.any(Array) },
      select: {
        id: true, slug: true, title: true, price: true,
        content: true, isLive: true, updatedAt: true,
      },
    });
    expect(mocks.getImages).toHaveBeenCalledWith(["course-2", "course-1"]);
    expect(html).toContain(encodeURIComponent(`/api/course-image/course-2?v=${updatedAt.getTime()}`));
    expect(html).toContain("Tu orden de compra");
    expect(html).toContain("Cake de Piña");
    expect(html).toContain("Merengue Italiano");
    expect(html).not.toContain("Taller de Merengue");
    expect(html).toContain("Soy cliente nuevo");
    expect(html).toContain("Ya tengo cuenta");
    expect(html).toContain("Confirmar Pago de la Bolsa ($65 USD)");
    const forms = html.match(/<form\b[\s\S]*?<\/form>/g);
    expect(forms).toHaveLength(1);
    expect(forms?.[0]).toContain('name="whatsappNumber"');
    expect(forms?.[0]).toContain("Captura o Comprobante de Pago");
  });

  it("precarga el contacto y descuenta del total las formaciones que el cliente ya tiene", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "student" } });
    mocks.findInscriptions.mockResolvedValue([{ cursoId: "course-1" }]);
    mocks.findUser.mockResolvedValue({ email: "alumna@example.com", whatsappNumber: "+584121234567" });

    const html = await renderBag("merengue-italiano,cake-de-pina");

    expect(mocks.getImages).toHaveBeenCalledWith(["course-2", "course-1"]);
    expect(html).toContain("alumna@example.com");
    expect(html).toContain('value="+584121234567"');
    expect(html).toContain("Se retiró una formación del total");
    expect(html).toContain("Confirmar Pago de la Bolsa ($45 USD)");
    expect(html).not.toContain("Cake de Piña");
    expect(html).not.toContain('name="password"');
  });

  it("pide entrar por la pestaña de cuenta existente para poder revisar el total", async () => {
    vi.mocked(registerUser).mockResolvedValue({ error: "El correo ya está registrado" });
    const form = new FormData();
    form.set("email", "alumna@example.com");
    form.set("password", "contraseña-ejemplo");

    expect(await registerAndSignInForCheckout(form, { requireLoginForExistingAccount: true }))
      .toContain("Ya tengo cuenta");
    expect(signIn).not.toHaveBeenCalled();
    expect(createBulkCourseInscriptions).not.toHaveBeenCalled();
    expect(mocks.clearBag).not.toHaveBeenCalled();
  });

  it("inicia sesión con las credenciales sin registrar un pago y devuelve errores de acceso", async () => {
    const form = new FormData();
    form.set("identifier", " alumna ");
    form.set("loginPassword", "contraseña-ejemplo");
    vi.mocked(signIn)
      .mockResolvedValueOnce({ ok: true, status: 200, error: undefined, code: undefined, url: null })
      .mockResolvedValueOnce({ ok: false, status: 401, error: "CredentialsSignin", code: "credentials", url: null });

    expect(await signInForCheckout(form)).toBeNull();
    expect(signIn).toHaveBeenCalledWith("credentials", {
      email: "alumna", password: "contraseña-ejemplo", redirect: false,
    });
    expect(await signInForCheckout(form)).toContain("Revisa tu correo o usuario");
    expect(registerUser).not.toHaveBeenCalled();
    expect(createBulkCourseInscriptions).not.toHaveBeenCalled();
    expect(mocks.clearBag).not.toHaveBeenCalled();
  });
});
