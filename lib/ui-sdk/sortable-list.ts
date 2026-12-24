import { createChange, createReorder, definePrimitive, type ChangeDetails, type ReorderDraft, type ReorderMessage, type ReorderReason } from "@ui-sdk/core";

// Liste réordonnable (modules et leçons du constructeur, étapes d'une check-list) sur createReorder. Les lignes portent
// d'autres contrôles (titre, menu) : le glisser et le clavier passent par une poignée, un bouton à part dans chaque
// ligne, et la ligne n'a pas de rôle composite (liste à poignées, comme le conseille la doc Core).
// Clavier sur la poignée : Espace ou Entrée saisit, flèches, Début et Fin déplacent, Espace ou Entrée pose, Échap remet,
// Tab remet et continue. Chaque étape est annoncée aux lecteurs d'écran, en français par défaut.

type Orientation = "vertical" | "horizontal" | "grid";

type SortableListOptions = {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[], details: ChangeDetails<ReorderReason>) => void;
  orientation?: Orientation;
  preview?: boolean;
  disabled?: boolean;
  label?: (key: string) => string | undefined;
  message?: (message: ReorderMessage) => string;
};

const INSTRUCTIONS = "Espace pour saisir, flèches pour déplacer, Espace pour poser, Échap pour annuler.";

function messageFr({ type, label, count, position, total }: ReorderMessage): string {
  const nom = count > 1 ? `${label} et ${count - 1} autre${count > 2 ? "s" : ""}` : label;
  const place = `position ${position} sur ${total}`;
  if (type === "grab") return `${nom} saisi, ${place}. Flèches pour déplacer, Espace pour poser, Échap pour annuler.`;
  if (type === "move") return `${nom}, ${place}.`;
  if (type === "drop") return `${nom} posé en ${place}.`;
  return `Déplacement annulé, ${nom} revient en ${place}.`;
}

const sortableList = definePrimitive({
  name: "sortable-list",
  options: {
    value: "list",
    defaultValue: "list",
    onValueChange: "callback",
    orientation: "string",
    preview: "boolean",
    disabled: "boolean",
    label: "value",
    message: "value",
  },
  controlled: ["value"],
  state: (options: SortableListOptions) => ({
    value: options.value ?? options.defaultValue ?? [],
    moving: null as ReorderDraft | null,
  }),
  sync: (options) => (options.value === undefined ? {} : { value: options.value }),
  api: (context) => {
    const change = createChange(context);
    const options = () => context.options();
    const reorder = createReorder<{ value: string[]; moving: ReorderDraft | null }, { value: string; disabled?: boolean }>(context, {
      slot: "item",
      key: "value",
      draft: "moving",
      set: (value, details) => change("value", value, details),
      orientation: () => options().orientation ?? "vertical",
      preview: options().preview ?? false,
      disabled: (item) => Boolean(options().disabled || item.props.disabled),
      label: (key) => options().label?.(key),
      message: (message) => (options().message ?? messageFr)(message),
    });
    return { reorder, move: (key: string, index: number) => reorder.move(key, index) };
  },
  slots: (slot) => ({
    root: slot<object, { order: string[]; moving: string | null }>({
      state: (state, { api }) => ({ order: api.reorder.order(state), moving: state.moving?.key ?? null }),
      attrs: (state) => ({ "data-dragging": state.moving?.pointer ? "" : undefined, "data-moving": state.moving ? "" : undefined }),
    }),
    item: slot<{ value: string; disabled?: boolean }, { moving: boolean; dragging: boolean }>({
      props: { value: "string", disabled: "boolean" },
      state: (state, { api, key }) => ({ moving: api.reorder.moving(state, key), dragging: api.reorder.dragging(state, key) }),
      attrs: (state, { api, key }) => ({
        "data-moving": api.reorder.moving(state, key) ? "" : undefined,
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
      }),
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<{ value: string }, { moving: boolean }>({
      props: { value: { kind: "string", from: "item", required: true } },
      state: (state, { api, key }) => ({ moving: api.reorder.moving(state, key) }),
      attrs: (state, { api, key, props }) => ({
        type: "button",
        "aria-pressed": String(api.reorder.moving(state, key)),
        "aria-description": INSTRUCTIONS,
        "data-moving": api.reorder.moving(state, key) ? "" : undefined,
        "data-value": props.value,
      }),
      on: {
        keydown: (event, { api, key }) => {
          api.reorder.keydown(event as KeyboardEvent, key);
        },
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event as PointerEvent, key),
      },
    }),
  }),
  agent: { actions: ["move"] },
});

export { sortableList, messageFr as messageReorder, type SortableListOptions };
