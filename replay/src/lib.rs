//! Compile observed player state into deterministic 20 Hz replay tracks.
//! Coordinates are relative milliblocks, angles tenths of degrees and HP hundredths.
pub mod review;
use serde::{Deserialize, Serialize};
use std::io::Read;

pub const MAX_BYTES: u64 = 8 * 1024 * 1024;
pub const MAX_TICK: u32 = 3600;
pub const MAX_PLAYERS: usize = 8;

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Recording {
    #[serde(default)]
    pub synthetic: bool,
    pub version: u8,
    pub hz: u8,
    pub duration: u32,
    pub tracks: Vec<Vec<Pose>>,
    pub actions: Vec<Action>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Pose {
    pub t: u32,
    pub pos: [i32; 3],
    pub yaw: i16,
    pub pitch: i16,
    pub hp: u32,
    pub max: u32,
    pub item: String,
    pub flags: u8,
    #[serde(default)]
    pub cut: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    Swing,
    Hit,
    Strike,
    Damage,
    Heal,
    Use,
    Interact,
    Place,
    Break,
    Drop,
    Pickup,
    HandOff,
    Defeat,
    Respawn,
    Teleport,
    Ability,
    Selection,
    MapClaim,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Action {
    pub t: u32,
    pub actor: usize,
    pub kind: Kind,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<[i32; 3]>,
    #[serde(default)]
    pub detail: String,
    #[serde(default)]
    pub amount: u32,
}

#[derive(Debug, Serialize)]
pub struct Replay {
    version: u8,
    synthetic: bool,
    hz: u8,
    duration: u32,
    tracks: Vec<Vec<Pose>>,
    actions: Vec<Action>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct Frame<'a> {
    pub tick: u32,
    pub players: Vec<&'a Pose>,
    pub actions: &'a [Action],
}

fn safe_label(s: &str) -> bool {
    s.len() <= 64
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"_:-.".contains(&b))
}

fn bounded(pos: &[i32; 3]) -> bool {
    pos.iter().all(|x| x.unsigned_abs() <= 100_000_000)
}

pub fn read(reader: impl Read) -> Result<Replay, String> {
    let mut bytes = Vec::new();
    reader
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "read failed")?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("file exceeds 8 MiB".into());
    }
    let rec: Recording = serde_json::from_slice(&bytes).map_err(|e| {
        format!(
            "invalid v1 record at line {}, column {}",
            e.line(),
            e.column()
        )
    })?;
    rec.compile()
}

impl Recording {
    pub fn compile(self) -> Result<Replay, String> {
        if self.version != 1 || self.hz != 20 {
            return Err("expected v1 at 20 Hz".into());
        }
        if self.duration > MAX_TICK
            || !(1..=MAX_PLAYERS).contains(&self.tracks.len())
            || self.actions.len() > 8192
        {
            return Err("duration, player or event limit exceeded".into());
        }
        for (i, track) in self.tracks.iter().enumerate() {
            if track.first().map(|p| p.t) != Some(0)
                || track.last().is_some_and(|p| p.t > self.duration)
                || track.windows(2).any(|w| w[0].t >= w[1].t)
            {
                return Err(format!(
                    "track {i}: expected tick zero then increasing samples within duration"
                ));
            }
            for p in track {
                if p.hp > p.max
                    || p.max == 0
                    || p.max > 100_000_000
                    || p.flags > 7
                    || !(-1800..=1800).contains(&p.yaw)
                    || !(-900..=900).contains(&p.pitch)
                    || !bounded(&p.pos)
                    || p.item.is_empty()
                    || !safe_label(&p.item)
                {
                    return Err(format!("track {i}: invalid sample at tick {}", p.t));
                }
            }
        }
        let mut previous = 0;
        for (i, a) in self.actions.iter().enumerate() {
            if a.t < previous
                || a.t > self.duration
                || a.actor >= self.tracks.len()
                || a.target.is_some_and(|id| id >= self.tracks.len())
                || matches!(a.kind, Kind::Hit | Kind::HandOff) && a.target.is_none()
                || matches!(
                    a.kind,
                    Kind::Place | Kind::Break | Kind::Strike | Kind::Damage
                ) && a.at.is_none()
                || a.at.is_some_and(|pos| !bounded(&pos))
                || !safe_label(&a.detail)
                || a.amount > 100_000_000
            {
                return Err(format!("invalid action at index {i}"));
            }
            previous = a.t;
        }
        let tracks = self
            .tracks
            .into_iter()
            .map(|s| expand(s, self.duration))
            .collect();
        Ok(Replay {
            version: self.version,
            synthetic: self.synthetic,
            hz: self.hz,
            duration: self.duration,
            actions: self.actions,
            tracks,
        })
    }
}

// Walk keyframes once. Never infer HP from hits: final damage may be absorbed or cancelled.
fn expand(samples: Vec<Pose>, duration: u32) -> Vec<Pose> {
    let mut i = 0;
    (0..=duration)
        .map(|t| {
            if samples.get(i + 1).is_some_and(|p| p.t == t) {
                i += 1;
            }
            let a = &samples[i];
            let mut p = a.clone();
            p.t = t;
            p.cut = t == a.t && a.cut;
            if let Some(b) = samples.get(i + 1).filter(|b| !b.cut && b.t - a.t <= 10) {
                let step = |delta: i32| {
                    (i64::from(delta) * i64::from(t - a.t) / i64::from(b.t - a.t)) as i32
                };
                for (axis, x) in p.pos.iter_mut().enumerate() {
                    *x += step(b.pos[axis] - a.pos[axis]);
                }
                let delta = (i32::from(b.yaw) - i32::from(a.yaw) + 1800).rem_euclid(3600) - 1800;
                if t != a.t {
                    p.yaw =
                        ((i32::from(a.yaw) + step(delta) + 1800).rem_euclid(3600) - 1800) as i16;
                    p.pitch += step(i32::from(b.pitch - a.pitch)) as i16;
                }
            }
            p
        })
        .collect()
}

impl Replay {
    pub fn duration(&self) -> u32 {
        self.duration
    }
    pub fn players(&self) -> usize {
        self.tracks.len()
    }
    pub fn actions(&self) -> &[Action] {
        &self.actions
    }
    pub fn frame(&self, tick: u32) -> Option<Frame<'_>> {
        if tick > self.duration {
            return None;
        }
        let start = self.actions.partition_point(|a| a.t < tick);
        let end = self.actions.partition_point(|a| a.t <= tick);
        Some(Frame {
            tick,
            players: self.tracks.iter().map(|t| &t[tick as usize]).collect(),
            actions: &self.actions[start..end],
        })
    }
    pub fn html(&self) -> String {
        let data = serde_json::to_string(self)
            .expect("bounded integer data")
            .replace('<', "\\u003c");
        include_str!("viewer.html")
            .replace("__CARDINAL_VIEWER__", include_str!("viewer.js"))
            .replacen("__CARDINAL_DATA__", &data, 1)
    }
}
