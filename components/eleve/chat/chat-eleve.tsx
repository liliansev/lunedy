import { chatDeLEleve } from "@/lib/chat";
import { WidgetChat } from "@/components/eleve/chat/widget-chat";

// Bulle du chat d'aide (lib/chat.ts), posée par les layouts de l'espace élève et de la leçon, sous <Suspense> : elle lit
// la session. Rien n'est rendu (ni script chargé) quand une condition manque.
export async function ChatEleve() {
  const chat = await chatDeLEleve().catch((erreur: unknown) => {
    console.error("[chat] bulle non préparée", erreur);
    return null;
  });
  return chat ? <WidgetChat {...chat} /> : null;
}
