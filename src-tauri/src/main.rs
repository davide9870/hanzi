// Su Windows evita la finestra del terminale in più nella versione finale.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    hanzi_lib::run()
}
