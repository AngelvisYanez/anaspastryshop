import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { getCompactCourseImages } from "@/lib/data/compact-course-images";
import { courseImageUrl } from "@/lib/data/course-image-url";
import { resolveCourseCover } from "@/lib/data/onlineCourseCovers";
import { parseWorkshopDetails } from "@/lib/utils/workshop";
import { bagIdLookupOr, resolveBagCourse } from "@/lib/utils/bagCourseLookup";
import { MetaTrackEvent } from "@/components/MetaTrackEvent";
import CheckoutBolsa from "./CheckoutBolsa";

type SearchParams = Promise<{ items?: string | string[] }>;

export const metadata = {
  title: "Pago de tu Bolsa",
  description: "Finaliza el pago de todos los cursos online y workshops presenciales de tu bolsa.",
};

async function BolsaCheckoutContent({ searchParams }: { searchParams: SearchParams }) {
  const { items } = await searchParams;
  if (typeof items !== "string") {
    redirect("/cursos");
  }

  const requestedIds = [...new Set(items.split(",").map((id) => id.trim()).filter(Boolean))];
  if (requestedIds.length === 0) {
    redirect("/cursos");
  }

  const [session, coursesDB] = await Promise.all([
    auth().catch((error) => {
      console.error("[pagar/bolsa] auth unavailable:", error);
      return null;
    }),
    prisma.curso.findMany({
      where: { OR: bagIdLookupOr(requestedIds) },
      select: {
        id: true,
        slug: true,
        title: true,
        price: true,
        content: true,
        isLive: true,
        updatedAt: true,
      },
    }),
  ]);

  const orderedCourseRows = requestedIds
    .map((id) => resolveBagCourse(coursesDB, id))
    .filter((course) => course !== undefined);
  const courseRows = [...new Map(orderedCourseRows.map((course) => [course.id, course])).values()];
  if (courseRows.length === 0) {
    redirect("/cursos");
  }

  const userId = session?.user?.id;
  const [approved, profile] = userId
    ? await Promise.all([
        prisma.inscription.findMany({
          where: { userId, cursoId: { in: courseRows.map((course) => course.id) }, status: "APPROVED" },
          select: { cursoId: true },
        }),
        prisma.user.findUnique({
          where: { id: userId },
          select: { email: true, whatsappNumber: true },
        }),
      ])
    : [[], null];

  const approvedIds = new Set(approved.map((entry) => entry.cursoId));
  const payable = courseRows.filter((course) => !approvedIds.has(course.id));
  if (payable.length === 0) {
    redirect("/mis-cursos");
  }

  const images = await getCompactCourseImages(payable.map((course) => course.id));
  const courses = payable.map((course) => {
    const { isWorkshop } = parseWorkshopDetails(course.content, course.isLive, course.title);
    return {
      id: course.id,
      title: course.title,
      price: course.price,
      isWorkshop,
      image: resolveCourseCover({
        title: course.title,
        slug: course.slug ?? undefined,
        image: courseImageUrl(course.id, images.get(course.id), course.updatedAt),
        isWorkshop,
      }),
    };
  });

  return (
    <>
      <MetaTrackEvent
        event="InitiateCheckout"
        params={{
          value: courses.reduce((sum, course) => sum + course.price, 0),
          currency: "USD",
          content_type: "product",
          content_ids: courses.map((course) => course.id),
          num_items: courses.length,
        }}
      />
      <CheckoutBolsa
        key={JSON.stringify(courses.map(({ id, price }) => [id, price]))}
        courses={courses}
        skippedApproved={courseRows.length - courses.length}
        initialAccount={profile ? {
          email: profile.email,
          whatsappNumber: profile.whatsappNumber ?? undefined,
        } : undefined}
      />
    </>
  );
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <BolsaCheckoutContent searchParams={searchParams} />
    </Suspense>
  );
}
