"use client";

import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import type { JourActivite } from "@/lib/statistiques";

// Noir en clair, jaune en sombre (--chart-1 suit le thème)
const config = { actifs: { label: "Élèves actifs", color: "var(--chart-1)" } } satisfies ChartConfig;
const date = (jour: string) => new Date(`${jour}T12:00:00Z`);

// Courbe d'activité : des comptes quotidiens, donc des segments droits d'un jour à l'autre (une courbe lissée
// inventerait des valeurs entre deux jours), trait de 2 px noir (jaune en sombre), aire à plat à 8 %, grille en filet,
// graduations en mono 11 px. Deux repères seulement : le pic, point cerclé annoté (titre du live de ce jour-là, sinon «
// pic »), et la moyenne en pointillé neutre, dite par la légende sous la courbe. Pas de point sur chaque jour :
// l'infobulle donne la valeur au survol comme au clavier (flèches, après Tab dans le graphique). Les jours affichés
// sont complets : la courbe s'arrête à hier. Sans animation d'entrée : la courbe est peinte dès le premier rendu (une
// capture prise pendant l'animation ne montrait que le pic), et le mouvement réduit est respecté d'office.
export default function CourbeActivite({ donnees, pic, moyenne }: { donnees: JourActivite[]; pic?: JourActivite | null; moyenne?: number | null }) {
  return (
    <div className="grid gap-3">
      <ChartContainer config={config} className="aspect-auto h-[240px] w-full">
        <AreaChart data={donnees} margin={{ top: 24, right: 22, bottom: 0, left: -18 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="jour"
            tickLine={false}
            axisLine={false}
            minTickGap={28}
            tickMargin={8}
            tick={{ fontFamily: "var(--font-mono)", fontSize: 11, fill: "var(--ink-3)" }}
            tickFormatter={(jour: string) => format(date(jour), "d MMM", { locale: fr }).replace(".", "")}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={44}
            tick={{ fontFamily: "var(--font-mono)", fontSize: 11, fill: "var(--ink-3)" }}
          />
          <ChartTooltip
            cursor={{ stroke: "var(--ink-3)", strokeDasharray: "3 3" }}
            content={
              <ChartTooltipContent
                labelFormatter={(_, charge) => {
                  const jour = charge?.[0]?.payload as JourActivite | undefined;
                  const libelle = format(date(String(jour?.jour ?? "")), "EEEE d MMMM", { locale: fr });
                  return jour?.live ? `${libelle} · ${jour.live}` : libelle;
                }}
              />
            }
          />
          <Area
            dataKey="actifs"
            type="linear"
            stroke="var(--color-actifs)"
            strokeWidth={2}
            fill="var(--color-actifs)"
            fillOpacity={0.08}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }}
            isAnimationActive={false}
          />
          {moyenne ? <ReferenceLine y={moyenne} stroke="var(--ink-3)" strokeDasharray="3 4" ifOverflow="extendDomain" /> : null}
          {pic && pic.actifs > 0 ? (
            <ReferenceDot
              x={pic.jour}
              y={pic.actifs}
              r={4}
              fill="var(--surface)"
              stroke="var(--color-actifs)"
              strokeWidth={2}
              ifOverflow="extendDomain"
              label={{
                value: pic.live ?? "pic",
                position: "top",
                offset: 10,
                fill: "var(--ink-2)",
                fontSize: 11,
                fontFamily: "var(--font-sans)",
              }}
            />
          ) : null}
        </AreaChart>
      </ChartContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3" aria-hidden="true">
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full bg-chart-1" />
          Élèves actifs
        </span>
        {moyenne ? (
          <span className="inline-flex items-center gap-2">
            <span className="w-4 border-t border-dashed border-ink-3" />
            Moyenne de la période
          </span>
        ) : null}
      </div>
    </div>
  );
}
