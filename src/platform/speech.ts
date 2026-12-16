/** Voce di sistema (speechSynthesis) in cinese, offline sul Mac. Condivisa dalle piattaforme. */
let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;

function voices(): Promise<SpeechSynthesisVoice[]> {
  voicesReady ??= new Promise((resolve) => {
    const s = window.speechSynthesis;
    const now = s.getVoices();
    if (now.length) return resolve(now);
    const done = () => resolve(s.getVoices());
    s.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500); // alcuni WebView non lanciano mai l'evento
  });
  return voicesReady;
}

export const speechAvailable = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Legge un testo cinese. `rate` 1 = normale, 0.6 = lento. */
export async function speakChinese(text: string, rate = 1): Promise<void> {
  if (!speechAvailable()) return;
  const s = window.speechSynthesis;
  s.cancel();
  const list = await voices();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.rate = rate;
  const v = list.find((x) => x.lang.replace("_", "-") === "zh-CN") ?? list.find((x) => x.lang.startsWith("zh"));
  if (v) u.voice = v;
  s.speak(u);
}

/** Nome della voce cinese di sistema che useremo, o null se non ce n'è nessuna. */
export async function chineseVoiceName(): Promise<string | null> {
  if (!speechAvailable()) return null;
  const list = await voices();
  const v = list.find((x) => x.lang.replace("_", "-") === "zh-CN") ?? list.find((x) => x.lang.startsWith("zh"));
  return v ? v.name : null;
}
