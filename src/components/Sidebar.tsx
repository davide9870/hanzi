/** Barra laterale delle schermate di navigazione. */
import { platform } from "../platform";

const ITEMS = [
  { id: "studia", label: "Studia" },
  { id: "mazzi", label: "Mazzi" },
  { id: "statistiche", label: "Statistiche" },
  { id: "dati", label: "Dati e sincronizzazione" },
] as const;

export function Sidebar({ active }: { active: string }) {
  return (
    <nav class="sidebar" aria-label="Sezioni">
      <div class="brand">
        <span class="brand__mark hanzi" aria-hidden="true">
          字
        </span>
        <span class="brand__name">Hanzi</span>
      </div>
      <ul class="sidebar__items">
        {ITEMS.map((item) => (
          <li key={item.id}>
            <span class={`sidebar__item ${item.id === active ? "is-active" : ""} is-disabled`}>{item.label}</span>
          </li>
        ))}
        <li>
          <span class={`sidebar__item ${active === "anteprima" ? "is-active" : ""}`}>Anteprima componenti</span>
        </li>
      </ul>
      <div class="sidebar__footer nota">
        <span class="dot" aria-hidden="true" /> {platform.kind === "tauri" ? "App per Mac" : "Nel browser"}
      </div>
    </nav>
  );
}
