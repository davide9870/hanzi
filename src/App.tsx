/**
 * Guscio dell'app: barra laterale + contenuto.
 * Per ora c'è solo la pagina di anteprima dei componenti; le schermate
 * vere (Studia, Mazzi, Statistiche, Dati) arrivano quando ci sono i dati.
 */
import { Sidebar } from "./components/Sidebar";
import { Preview } from "./pages/Preview";

export function App() {
  return (
    <div class="shell">
      <Sidebar active="anteprima" />
      <main class="content">
        <Preview />
      </main>
    </div>
  );
}
