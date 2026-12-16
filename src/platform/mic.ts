/** Stato del permesso del microfono, senza mostrare la richiesta. */
export async function microphoneState(): Promise<"granted" | "denied" | "prompt" | "unknown"> {
  try {
    const status = await navigator.permissions.query({ name: "microphone" as PermissionName });
    return status.state;
  } catch {
    // WebKit (Mac) non sa rispondere: il permesso si chiede al primo uso.
    return "unknown";
  }
}
