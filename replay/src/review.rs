//! Evidence summaries only. There are no enforcement decisions here.
use crate::{Kind, Recording, Replay};
use serde::{Deserialize, Serialize};
use std::io::Read;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Case {
    version: u8,
    id: String,
    reason: String,
    flag_tick: u32,
    flagged_utc_ms: u64,
    ping_ms: u32,
    ending: String,
    lost_events: bool,
    elapsed_ms: Vec<u64>,
    special_ticks: Vec<u32>,
    recording: Recording,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub id: String,
    pub reason: String,
    pub flag_tick: u32,
    pub flagged_utc_ms: u64,
    pub ping_ms: u32,
    pub ending: String,
    pub lost_events: bool,
    pub sample_count: usize,
    pub elapsed_ms: u64,
    pub excluded_steps: u32,
    pub strikes: usize,
    pub peak_swings: usize,
    pub swing_tick: Option<u32>,
    pub max_step_mm: Option<u32>,
    pub step_tick: Option<u32>,
    pub cuts: Vec<u32>,
    pub special_ticks: Vec<u32>,
    pub slow_ticks: Vec<u32>,
}

pub struct Review {
    pub report: Report,
    pub replay: Replay,
}

pub fn read_case(input: impl Read) -> Result<Review, String> {
    let mut bytes = Vec::new();
    input
        .take(262145)
        .read_to_end(&mut bytes)
        .map_err(|_| "case read failed")?;
    if bytes.len() > 262144 {
        return Err("case exceeds 256 KiB".into());
    }
    let c: Case = serde_json::from_slice(&bytes).map_err(|_| "invalid case JSON")?;
    let duration = c.recording.duration;
    if c.version != 1
        || c.flag_tick > 200
        || !(c.flag_tick..=c.flag_tick + 200).contains(&duration)
        || c.id.len() != 36
        || c.id.bytes().enumerate().any(|(i, b)| {
            if [8, 13, 18, 23].contains(&i) {
                b != b'-'
            } else {
                !b.is_ascii_hexdigit()
            }
        })
        || !matches!(
            c.reason.as_str(),
            "combat" | "movement" | "interaction" | "other"
        )
        || !matches!(
            c.ending.as_str(),
            "complete" | "disconnect" | "shutdown" | "world_change"
        )
        || (c.ending == "complete" && duration != c.flag_tick + 200)
        || c.ping_ms > 60000
        || c.flagged_utc_ms > 8_640_000_000_000_000
        || c.recording.tracks.len() != 1
        || c.recording.actions.len() > 384
    {
        return Err("invalid review envelope".into());
    }
    let samples = &c.recording.tracks[0];
    if samples.len() > 252
        || samples.len() != c.elapsed_ms.len()
        || c.elapsed_ms.first() != Some(&0)
        || c.elapsed_ms.windows(2).any(|p| p[0] > p[1])
        || samples.last().map(|p| p.t) != Some(duration)
        || !samples.iter().any(|p| p.t == c.flag_tick)
        || samples.windows(2).any(|pair| {
            pair[1].t <= pair[0].t
                || pair[1].t - pair[0].t > if pair[1].t > c.flag_tick { 1 } else { 4 }
        })
        || c.special_ticks.len() > samples.len()
        || c.special_ticks.windows(2).any(|a| a[0] >= a[1])
        || c.special_ticks
            .iter()
            .any(|t| samples.binary_search_by_key(t, |p| p.t).is_err())
    {
        return Err("invalid review sampling history".into());
    }
    let sample_count = samples.len();
    let ticks: Vec<_> = samples.iter().map(|p| p.t).collect();
    let replay = c.recording.compile()?;
    let mut report = Report {
        id: c.id,
        reason: c.reason,
        flag_tick: c.flag_tick,
        flagged_utc_ms: c.flagged_utc_ms,
        ping_ms: c.ping_ms,
        ending: c.ending,
        lost_events: c.lost_events,
        sample_count,
        elapsed_ms: *c.elapsed_ms.last().unwrap(),
        excluded_steps: 0,
        strikes: 0,
        peak_swings: 0,
        swing_tick: None,
        max_step_mm: None,
        step_tick: None,
        cuts: vec![],
        special_ticks: c.special_ticks,
        slow_ticks: vec![],
    };
    // Only raw consecutive post-flag samples can contribute to the step statistic.
    let track = &replay.tracks[0];
    for (i, pair) in ticks.windows(2).enumerate() {
        let (a, b) = (&track[pair[0] as usize], &track[pair[1] as usize]);
        if b.cut {
            report.cuts.push(b.t);
        }
        let dt = c.elapsed_ms[i + 1] - c.elapsed_ms[i];
        if dt > u64::from(b.t - a.t) * 80 {
            report.slow_ticks.push(b.t);
        }
        if b.t <= c.flag_tick {
            continue;
        }
        if b.cut
            || a.hp == 0
            || b.hp == 0
            || !(25..=80).contains(&dt)
            || [a.t, b.t]
                .iter()
                .any(|t| report.special_ticks.binary_search(t).is_ok())
        {
            report.excluded_steps += 1;
            continue;
        }
        let x = i64::from(b.pos[0] - a.pos[0]);
        let z = i64::from(b.pos[2] - a.pos[2]);
        let step = ((x * x + z * z) as u64).isqrt() as u32;
        if report.max_step_mm.is_none_or(|m| step > m) {
            report.max_step_mm = Some(step);
            report.step_tick = Some(b.t);
        }
    }
    let mut swings = std::collections::VecDeque::new();
    for event in replay.actions() {
        match event.kind {
            Kind::Strike => report.strikes += 1,
            Kind::Swing => {
                while swings.front().is_some_and(|&start| event.t - start >= 20) {
                    swings.pop_front();
                }
                swings.push_back(event.t);
                if swings.len() > report.peak_swings {
                    report.peak_swings = swings.len();
                    report.swing_tick = Some(event.t);
                }
            }
            _ => (),
        }
    }
    Ok(Review { report, replay })
}

impl Review {
    pub fn html(&self) -> String {
        let report = serde_json::to_string(&self.report)
            .unwrap()
            .replace('<', "\\u003c");
        self.replay.html().replacen(
            "id=\"report\" type=\"application/json\">null",
            &format!("id=\"report\" type=\"application/json\">{report}"),
            1,
        )
    }
}
