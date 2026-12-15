//! Parte nativa di Hanzi. Per ora apre la finestra e attiva i plugin
//! per le finestre di dialogo (scegliere un file) e per leggere/scrivere file.
//! Tutta la logica dell'app sta nell'interfaccia (src/), così si può
//! riusare anche su Android.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("errore all'avvio di Hanzi");
}
