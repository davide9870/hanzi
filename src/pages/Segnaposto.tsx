export function Segnaposto({ titolo, testo }: { titolo: string; testo: string }) {
  return (
    <div class="page">
      <h1>{titolo}</h1>
      <p class="nota">{testo}</p>
    </div>
  );
}
