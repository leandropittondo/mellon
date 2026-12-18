fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        swift();
    }
    tauri_build::build()
}

/// The part of meetings that only Swift can do (see swift/Meeting.swift).
fn swift() {
    const FROM: &str = "swift/Meeting.swift";
    println!("cargo:rerun-if-changed={FROM}");
    let out = std::env::var("OUT_DIR").unwrap();
    let arch = match std::env::var("CARGO_CFG_TARGET_ARCH").as_deref() {
        Ok("aarch64") => "arm64",
        _ => "x86_64",
    };
    let xcrun = |args: &[&str]| {
        let done = std::process::Command::new("xcrun").args(["--sdk", "macosx"]).args(args).env_remove("SDKROOT").output().expect("Xcode's command line tools are needed");
        assert!(done.status.success(), "{}", String::from_utf8_lossy(&done.stderr));
        String::from_utf8_lossy(&done.stdout).trim().to_string()
    };
    let target = format!("{arch}-apple-macosx13.0");
    let lib = format!("{out}/libmeeting.a");
    xcrun(&["swiftc", "-O", "-swift-version", "5", "-parse-as-library", "-module-name", "Meeting", "-target", &target, "-emit-library", "-static", FROM, "-o", &lib]);
    println!("cargo:rustc-link-search=native={out}");
    println!("cargo:rustc-link-search=native={}/usr/lib/swift", xcrun(&["--show-sdk-path"]));
    println!("cargo:rustc-link-lib=static=meeting");
    // Where macOS keeps the Swift runtime.
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
}
