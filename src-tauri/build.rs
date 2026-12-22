fn main() {
    // Sin esto cargo no recompila al cambiar los íconos y la app conserva el anterior.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
