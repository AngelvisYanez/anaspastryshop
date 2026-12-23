import { NextResponse } from "next/server";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const SITE_CONFIG_TAG = "site-config";

async function getSiteConfig() {
  "use cache";
  cacheLife("hours");
  cacheTag(SITE_CONFIG_TAG);
  return prisma.siteConfig.findFirst();
}

export async function GET() {
  const config = await getSiteConfig();
  return NextResponse.json(config ?? {
    siteName: "Ana's Pastry Shop",
    ctaText: "Ver Talleres Presenciales",
    ctaUrl: "/cursos",
    navItems: [],
  });
}

export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user || (session.user as any).role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const [body, config] = await Promise.all([req.json(), prisma.siteConfig.findFirst()]);

  const data = {
    siteName: body.siteName,
    logoUrl: body.logoUrl ?? null,
    ctaText: body.ctaText,
    ctaUrl: body.ctaUrl,
    instagramUrl: body.instagramUrl ?? null,
    linkedinUrl: body.linkedinUrl ?? null,
    tiktokUrl: body.tiktokUrl ?? null,
    navItems: body.navItems ?? [],
  };

  const updated = config
    ? await prisma.siteConfig.update({ where: { id: config.id }, data })
    : await prisma.siteConfig.create({ data });

  revalidateTag(SITE_CONFIG_TAG, { expire: 0 });
  return NextResponse.json(updated);
}
