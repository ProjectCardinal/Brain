use cardinal_replay::review::read_case;
use serde_json::{json, Value};
use std::{fs, process::Command};

const CASE: &str = include_str!("../examples/review.json");
fn sample() -> Value {
    serde_json::from_str(CASE).unwrap()
}

#[test]
fn native_review_export_is_reusable_without_overwriting() {
    let dest = std::env::temp_dir().join(format!("studio-track-{}.json", std::process::id()));
    let run = || {
        Command::new(env!("CARGO_BIN_EXE_cardinal-replay"))
            .args(["track", "examples/review.json"])
            .arg(&dest)
            .output()
            .unwrap()
    };
    assert!(run().status.success());
    assert!(!run().status.success());
    let bytes = fs::read(&dest).unwrap();
    let track = cardinal_replay::read(&bytes[..]).unwrap();
    assert_eq!(track.duration(), 400);
    assert_eq!(track.frame(252).unwrap().actions.len(), 2);
    assert!(!String::from_utf8(bytes).unwrap().contains("flaggedUtcMs"));
    fs::remove_file(dest).unwrap();
}

#[test]
fn paper_case_has_expected_bookmarks() {
    let review = read_case(CASE.as_bytes()).unwrap();
    let r = &review.report;
    assert_eq!(
        (r.flag_tick, r.sample_count, r.elapsed_ms),
        (200, 251, 20000)
    );
    assert_eq!((r.peak_swings, r.strikes, r.swing_tick), (13, 1, Some(252)));
    assert_eq!((r.max_step_mm, r.step_tick), (Some(1320), Some(299)));
    assert_eq!(r.cuts, [345]);
    assert_eq!(r.excluded_steps, 1);
    assert!(review.html().contains(&r.id));
    assert!(!review.html().contains("json\">null</script>"));
}
#[test]
fn skip_special_and_slow_intervals() {
    let mut c = sample();
    c["specialTicks"] = json!([299]);
    c["elapsedMs"][52] = json!(10140);
    let r = read_case(c.to_string().as_bytes()).unwrap().report;
    assert_eq!(r.max_step_mm, Some(120));
    assert_eq!(r.slow_ticks, [202]);
    assert_eq!(r.excluded_steps, 5);
}
#[test]
fn incomplete_history_is_marked() {
    let mut c = sample();
    c["recording"]["duration"] = json!(399);
    c["recording"]["tracks"][0].as_array_mut().unwrap().pop();
    c["elapsedMs"].as_array_mut().unwrap().pop();
    assert!(read_case(c.to_string().as_bytes()).is_err());
    c["ending"] = json!("disconnect");
    c["lostEvents"] = json!(true);
    let r = read_case(c.to_string().as_bytes()).unwrap().report;
    assert!(r.lost_events);
    assert_eq!(r.ending, "disconnect");
}
#[test]
fn reject_invalid_envelopes() {
    for (key, value) in [
        ("version", json!(2)),
        ("id", json!("bad")),
        ("specialTicks", json!([1])),
        ("reason", json!("unexpected")),
        ("flagTick", json!(201)),
        ("elapsedMs", json!([0])),
    ] {
        let mut c = sample();
        c[key] = value;
        assert!(read_case(c.to_string().as_bytes()).is_err());
    }
    let mut c = sample();
    c["recording"]["actions"][16]["at"] = Value::Null;
    assert!(read_case(c.to_string().as_bytes()).is_err());
    assert!(read_case(&vec![b' '; 262145][..]).is_err());
}
#[test]
fn inbox_skips_pending_and_existing_and_recovers_after_bad_case() {
    let root = std::env::temp_dir().join(format!("cardinal-test-{}", std::process::id()));
    let spool = root.join("spool");
    let out = root.join("out");
    fs::create_dir(&root).unwrap();
    fs::create_dir(&spool).unwrap();
    let name = format!("flag-{}", sample()["id"].as_str().unwrap());
    let run = || {
        Command::new(env!("CARGO_BIN_EXE_cardinal-replay"))
            .arg("inbox")
            .arg(&spool)
            .arg(&out)
            .output()
            .unwrap()
            .status
            .success()
    };
    fs::write(spool.join(format!("{name}.part")), CASE).unwrap();
    assert!(run());
    assert_eq!(fs::read_dir(&out).unwrap().count(), 0);
    fs::write(spool.join(format!("{name}.json")), CASE).unwrap();
    let wrong = spool.join("flag-00000000-0000-4000-8000-000000000002.json");
    fs::write(&wrong, CASE).unwrap();
    assert!(!run());
    let html = out.join(format!("{name}.html"));
    assert!(fs::read_to_string(&html).unwrap().contains("peakSwings"));
    fs::remove_file(wrong).unwrap();
    fs::write(&html, "keep").unwrap();
    assert!(run());
    assert_eq!(fs::read_to_string(html).unwrap(), "keep");
    fs::remove_dir_all(root).unwrap();
}
