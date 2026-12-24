import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { type ReactNode, Suspense } from "react";
import { FournisseurContact } from "@/components/contact";
import { LancementAuClic } from "@/components/lecteur/lancement-au-clic";
import { FournisseurMarque } from "@/components/marque";
import { ModaliteClavier } from "@/components/modalite-clavier";
import { ThemeProvider } from "@/components/theme-provider";
import { ToastRegion } from "@/components/ui/toast";
import { cssAccent, type Marque, marqueCourante } from "@/lib/marque";
import { COULEURS_LUNEDY } from "@/lib/marque-base";
import { multiConstruit } from "@/lib/organisme/construction";
import { classesPolices } from "@/lib/polices";
import { contactDeRepli, lireReglages } from "@/lib/reglages";
import "./globals.css";

// Marque (lib/marque.ts) : titre, description et icônes. Les icônes sont déclarées ici et rangées dans public/ (et non
// app/icon.svg, app/favicon.ico, app/apple-icon.png, qui l'emporteraient sur toute autre marque).
// Plusieurs organismes (lib/organisme/construction.ts) : la marque dépend de l'hôte, lue à la requête.
export async function generateMetadata(): Promise<Metadata> {
  if (multiConstruit()) await connection();
  const marque = marqueCourante();
  return {
    title: { default: marque.titre, template: `%s · ${marque.nomCourt}` },
    description: marque.description,
    robots: { index: false, follow: false },
    icons: {
      icon: [
        { url: marque.icones.favicon, sizes: marque.icones.favicon === "/favicon.ico" ? "48x48" : undefined },
        ...(marque.icones.svg ? [{ url: marque.icones.svg, type: "image/svg+xml", sizes: "any" }] : []),
      ],
      apple: marque.icones.apple,
    },
  };
}

// Barre du navigateur mobile aux couleurs du fond : papier en clair, aubergine de nuit en sombre
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: COULEURS_LUNEDY.papier },
    { media: "(prefers-color-scheme: dark)", color: COULEURS_LUNEDY.papierSombre },
  ],
};

// Une base injoignable ne fait pas tomber tout le site : l'adresse par défaut, dans un cache court (lib/reglages.ts).
// L'erreur, levée dans lireReglages, n'est pas mise en cache : la requête suivante relit la base.
async function contactDuSite() {
  try {
    return (await lireReglages()).contact;
  } catch (erreur) {
    console.error("[reglages] lecture impossible dans le layout racine, repli sur l'adresse de contact par défaut", erreur);
    return contactDeRepli();
  }
}

function Fournisseurs({ marque, contact, children }: { marque: Marque; contact: string; children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <FournisseurMarque marque={marque}>
        <FournisseurContact contact={contact}>
          {children}
          <ToastRegion />
          <LancementAuClic />
          <ModaliteClavier />
        </FournisseurContact>
      </FournisseurMarque>
    </ThemeProvider>
  );
}

// Plusieurs organismes : tout le corps est rendu à la requête (rien de la marque ni des réglages dans la coquille
// prérendue, commune à tous les hôtes). Les squelettes (loading.tsx) restent sous ce corps.
async function CorpsOrganisme({ children }: { children: ReactNode }) {
  await connection();
  const marque = marqueCourante();
  const contact = await contactDuSite();
  return (
    <>
      {marque.accent ? <style dangerouslySetInnerHTML={{ __html: cssAccent(marque.accent) }} /> : null}
      <Fournisseurs marque={marque} contact={contact}>
        {children}
      </Fournisseurs>
    </>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  if (multiConstruit()) {
    return (
      <html lang="fr" suppressHydrationWarning className={classesPolices}>
        <body className="min-h-dvh">
          <Suspense fallback={null}>
            <CorpsOrganisme>{children}</CorpsOrganisme>
          </Suspense>
        </body>
      </html>
    );
  }
  const marque = marqueCourante();
  const contact = await contactDuSite();
  return (
    <html lang="fr" suppressHydrationWarning className={classesPolices}>
      {/* Couleur d'accent de la marque à la place du jaune (jetons de app/globals.css, lib/marque-base.ts) */}
      {marque.accent ? (
        <head>
          <style dangerouslySetInnerHTML={{ __html: cssAccent(marque.accent) }} />
        </head>
      ) : null}
      <body className="min-h-dvh">
        <Fournisseurs marque={marque} contact={contact}>
          {children}
        </Fournisseurs>
      </body>
    </html>
  );
}
