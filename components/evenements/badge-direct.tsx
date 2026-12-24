import { Badge } from "@/components/ui/badge";

// Badge « En direct » : voile corail, corail encre, Inter 12 px 600 en casse normale, point à onde de 1,6 s (coupée
// quand l'utilisateur réduit les animations). Une source pour la liste et le calendrier de l'élève et pour la liste de
// l'admin.
export function BadgeDirect({ className }: { className?: string }) {
  return (
    <Badge variant="direct" className={className}>
      En direct
    </Badge>
  );
}
