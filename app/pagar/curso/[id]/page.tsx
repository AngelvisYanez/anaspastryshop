import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import CheckoutCurso from "./CheckoutCurso";
import { hasFixedWorkshopSchedule, parseWorkshopDetails } from "@/lib/utils/workshop";
import { bagIdLookupOr } from "@/lib/utils/bagCourseLookup";

export const metadata = {
  title: "Inscripción & Pago",
  description: "Finaliza tu inscripción y compra tu acceso al curso online o taller presencial.",
};

async function CursoCheckoutContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [session, course] = await Promise.all([
    auth().catch((error) => {
      console.error("[pagar/curso] auth unavailable:", error);
      return null;
    }),
    prisma.curso.findFirst({
      where: { OR: bagIdLookupOr([id]) },
      select: {
        id: true, title: true, price: true, totalHours: true, content: true, isLive: true, slug: true,
      },
    }),
  ]);

  if (!course) {
    notFound();
  }

  const userId = session?.user?.id;
  const [existingApproved, profile] = userId ? await Promise.all([
    prisma.inscription.findFirst({
      where: { userId, cursoId: course.id, status: "APPROVED" },
      select: { id: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, whatsappNumber: true },
    }),
  ]) : [null, null];

  if (existingApproved) {
    redirect(`/dashboard/cursos/${course.id}`);
  }

  const workshopInfo = parseWorkshopDetails(course.content, course.isLive, course.title);

  if (
    workshopInfo.isWorkshop &&
    !hasFixedWorkshopSchedule(workshopInfo.workshopDate, workshopInfo.workshopTime)
  ) {
    const slug = workshopInfo.slug || course.slug;
    redirect(slug ? `/workshop/${slug}` : "/workshops");
  }

  return (
    <CheckoutCurso
      course={{
        id: course.id,
        title: course.title,
        price: course.price,
        totalHours: course.totalHours,
      }}
      workshopInfo={workshopInfo}
      initialAccount={profile ? {
        email: profile.email,
        whatsappNumber: profile.whatsappNumber ?? undefined,
      } : undefined}
    />
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <CursoCheckoutContent params={params} />
    </Suspense>
  );
}
