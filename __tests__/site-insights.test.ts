import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/site-insights/route";
import { prisma } from "@/lib/prisma";

vi.mock("@/lib/prisma", () => ({
  prisma: { siteInsightEvent: { createMany: vi.fn() } },
}));

describe("ingesta de analítica", () => {
  it("guarda una vista y conserva los clics en celdas distintas de un mismo lote", async () => {
    const view = { kind: "PAGE_VIEW" };
    const section = { kind: "SECTION_VIEW", section: "portada" };
    const click = { kind: "CLICK", section: "portada", cell: 11 };
    const response = await POST(new Request("http://localhost/api/site-insights", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin", "content-type": "application/json" },
      body: JSON.stringify({
        path: "/",
        mobile: true,
        events: [view, view, section, section, click, click, { ...click, cell: 12 }],
      }),
    }));

    expect(response.status).toBe(204);
    expect(prisma.siteInsightEvent.createMany).toHaveBeenCalledExactlyOnceWith({
      data: [
        { path: "/", mobile: true, kind: "PAGE_VIEW", section: null, cell: null },
        { path: "/", mobile: true, kind: "SECTION_VIEW", section: "portada", cell: null },
        { path: "/", mobile: true, kind: "CLICK", section: "portada", cell: 11 },
        { path: "/", mobile: true, kind: "CLICK", section: "portada", cell: 12 },
      ],
    });
  });
});
