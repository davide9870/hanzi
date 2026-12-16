/** Barra laterale delle schermate di navigazione. */
import type { BackupStatus } from "../store/backup-status";

export type Section = "studia" | "mazzi" | "statistiche" | "dati" | "anteprima";

const ITEMS: { id: Section; label: string }[] = [
  { id: "studia", label: "Studia" },
  { id: "mazzi", label: "Mazzi" },
  { id: "statistiche", label: "Statistiche" },
  { id: "dati", label: "Dati e sincronizzazione" },
];

interface SidebarProps {
  active: Section;
  onNavigate: (s: Section) => void;
  /** Numero di ripassi da fare, in rosso accanto a "Studia". */
  due?: number;
  /** Stato del backup automatico, per la riga in fondo. */
  backup?: BackupStatus | null;
}

export function Sidebar({ active, onNavigate, due = 0, backup = null }: SidebarProps) {
  const items = import.meta.env.DEV ? [...ITEMS, { id: "anteprima" as const, label: "Anteprima componenti" }] : ITEMS;
  return (
    <nav class="sidebar" aria-label="Sezioni">
      <div class="brand">
        <span class="brand__mark hanzi" aria-hidden="true">
          字
        </span>
        <span class="brand__name">Hanzi</span>
      </div>
      <ul class="sidebar__items">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              class={`sidebar__item ${item.id === active ? "is-active" : ""}`}
              aria-current={item.id === active ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <span>{item.label}</span>
              {item.id === "studia" && due > 0 && <span class="sidebar__count num">{due}</span>}
            </button>
          </li>
        ))}
      </ul>
      <div class="sidebar__footer nota">
        <BackupLine backup={backup} />
      </div>
    </nav>
  );
}

function BackupLine({ backup }: { backup: BackupStatus | null }) {
  if (!backup) return <span>Controllo il backup…</span>;
  if (backup.error) {
    return (
      <>
        <span class="dot dot--errore" aria-hidden="true" /> Backup non riuscito
      </>
    );
  }
  if (!backup.enabled) {
    return (
      <>
        <span class="dot dot--spento" aria-hidden="true" /> Backup automatico spento
      </>
    );
  }
  const ok = backup.last !== null && new Date(backup.last).toDateString() === new Date().toDateString();
  return (
    <>
      <span class={`dot ${ok ? "" : "dot--spento"}`} aria-hidden="true" />{" "}
      {backup.last
        ? `Backup ${ok ? "di oggi" : "del " + new Date(backup.last).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}, ${new Date(backup.last).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`
        : "Nessun backup"}
    </>
  );
}
