import { LoaderCircle } from "lucide-react";
import PageHero from "@/components/PageHero";

export default function BolsaLoading() {
  return (
    <main id="main-content" className="min-h-screen bg-background pb-16">
      <PageHero
        backHref="/cursos"
        backLabel="Volver al Catálogo"
        badge={<div aria-hidden="true" className="mx-auto h-8 w-36 rounded-xl bg-white/15" />}
        title="Tu orden de compra"
        className="mb-12"
      />
      <div role="status" className="mx-auto flex w-fit max-w-full items-center gap-3 px-4 text-sm font-semibold text-foreground">
        <LoaderCircle size={20} className="shrink-0 text-accent motion-safe:animate-spin" aria-hidden="true" />
        Cargando tu bolsa…
      </div>
    </main>
  );
}
