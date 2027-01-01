mod inbox;
use std::path::Path;
use std::{
    env,
    fs::File,
    io::{self, Write},
    process::ExitCode,
};

fn run() -> Result<(), String> {
    let args: Vec<String> = env::args().skip(1).collect();
    let usage = "usage: cardinal-replay check FILE | frame FILE TICK | html FILE NEW_OUTPUT.html | json FILE [NEW_TRACK.json] | report CASE | track CASE [NEW_TRACK.json] | review CASE NEW_OUTPUT.html | inbox SPOOL OUTPUT_DIR";
    let [mode, file, rest @ ..] = args.as_slice() else {
        return Err(usage.into());
    };
    if let ("inbox", [out]) = (mode.as_str(), rest) {
        return inbox::process(Path::new(file), Path::new(out));
    }
    if matches!(mode.as_str(), "report" | "review" | "track") {
        let review =
            cardinal_replay::review::read_case(File::open(file).map_err(|e| e.to_string())?)?;
        return match (mode.as_str(), rest) {
            ("track", paths) => write_track(&review.replay, paths),
            ("report", []) => serde_json::to_writer_pretty(io::stdout(), &review.report)
                .map_err(|e| e.to_string()),
            ("review", [path]) if path.to_ascii_lowercase().ends_with(".html") => {
                export(path, review.html())
            }
            _ => Err(usage.into()),
        };
    }
    let replay = cardinal_replay::read(File::open(file).map_err(|e| e.to_string())?)?;
    match (mode.as_str(), rest) {
        ("check", []) => println!(
            "OK v1: {} players, {} ticks, {} actions",
            replay.players(),
            replay.duration(),
            replay.actions().len()
        ),
        ("frame", [t]) => {
            let tick = t.parse().map_err(|_| "expected unsigned tick")?;
            let frame = replay.frame(tick).ok_or("tick outside recording")?;
            serde_json::to_writer(io::stdout(), &frame).map_err(|e| e.to_string())?;
        }
        ("json", paths) => write_track(&replay, paths)?,
        ("html", [path]) if path.to_ascii_lowercase().ends_with(".html") => {
            export(path, replay.html())?;
        }
        _ => return Err(usage.into()),
    }
    Ok(())
}

fn write_track(replay: &cardinal_replay::Replay, paths: &[String]) -> Result<(), String> {
    match paths {
        [] => serde_json::to_writer(io::stdout().lock(), replay).map_err(|e| e.to_string()),
        [path] if path.ends_with(".json") => export(
            path,
            serde_json::to_string(replay).map_err(|e| e.to_string())?,
        ),
        _ => Err("expected an optional new .json filename".into()),
    }
}

fn export(path: &str, data: String) -> Result<(), String> {
    let mut out = File::create_new(path).map_err(|e| e.to_string())?;
    out.write_all(data.as_bytes()).map_err(|e| e.to_string())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("{e}");
            ExitCode::FAILURE
        }
    }
}
