use cardinal_replay::{read, Kind, Recording, MAX_BYTES};
use std::io::Read;
fn demo() -> Recording {
    serde_json::from_str(include_str!("../examples/encounter.json")).unwrap()
}

#[test]
fn expanded_json_can_be_reopened_without_drift() {
    let replay = demo().compile().unwrap();
    let data = serde_json::to_vec(&replay).unwrap();
    let restored = read(data.as_slice()).unwrap();
    assert_eq!(serde_json::to_vec(&restored).unwrap(), data);
}

#[test]
fn exact_seek_and_order() {
    let replay = demo().compile().unwrap();
    let end = replay.frame(148).unwrap();
    assert_eq!(
        end.actions.iter().map(|a| a.kind).collect::<Vec<_>>(),
        [Kind::Hit, Kind::Defeat]
    );
    assert_eq!(end.players[1].hp, 0);
    assert_eq!(replay.frame(29).unwrap().players[1].hp, 2000);
    assert_eq!(replay.frame(30).unwrap().players[1].hp, 1300);
    assert_eq!(replay.frame(148).unwrap(), end);
    assert!(replay.frame(161).is_none());
    assert_eq!(replay.frame(160).unwrap().players[2].item, "crossbow");
}

#[test]
fn replay_is_deterministic_and_pure() {
    let a = demo().compile().unwrap();
    let b = demo().compile().unwrap();
    assert_eq!(a.html(), b.html());
    for t in (0..=160).rev() {
        assert_eq!(a.frame(t), b.frame(t));
    }
    assert_eq!(
        a.actions()
            .iter()
            .filter(|a| a.kind == Kind::HandOff)
            .count(),
        1
    );
    assert!(a.html().contains("Relative positions"));
    assert!(!a.html().contains("__CARDINAL_"));
}

#[test]
fn shortest_rotation_and_no_blending_over_cuts() {
    let mut r = demo();
    let a = &mut r.tracks[0];
    a[0].yaw = 1790;
    a[1].yaw = -1790;
    a[2].cut = true;
    let replay = r.compile().unwrap();
    assert_eq!(replay.frame(5).unwrap().players[0].yaw, -1800);
    assert_eq!(
        replay.frame(19).unwrap().players[0].pos,
        replay.frame(10).unwrap().players[0].pos
    );
    assert!(replay.frame(20).unwrap().players[0].cut);
    assert!(!replay.frame(21).unwrap().players[0].cut);
}

#[test]
fn observed_health_wins_over_claimed_amount() {
    let mut r = demo();
    r.actions[2].amount = 50000;
    r.tracks[1].retain(|p| p.t > 35 || p.t < 30);
    let replay = r.compile().unwrap();
    assert_eq!(replay.frame(30).unwrap().players[1].hp, 2000);
    assert_eq!(
        replay.frame(30).unwrap().players[1].pos,
        replay.frame(29).unwrap().players[1].pos
    );
}

#[test]
fn invalid_timelines_fail_closed() {
    fn reject(bad: fn(&mut Recording)) {
        let mut r = demo();
        bad(&mut r);
        assert!(r.compile().is_err())
    }
    reject(|r| r.version = 2);
    reject(|r| r.hz = 60);
    reject(|r| r.duration = 3601);
    reject(|r| r.tracks.clear());
    reject(|r| r.tracks[1].clear());
    reject(|r| r.tracks[0][0].t = 1);
    reject(|r| r.tracks[0][1].t = 0);
    reject(|r| r.tracks[1][0].pos[2] = i32::MIN);
    reject(|r| r.tracks[1][0].item = "</script>".into());
    reject(|r| r.tracks[1][0].hp = 2001);
    reject(|r| r.actions[2].target = Some(99));
    reject(|r| r.actions[2].target = None);
    reject(|r| r.actions[2].t = 0);
    reject(|r| r.actions[1].detail = "</script>".into());
    reject(|r| r.actions.last_mut().unwrap().t = 161);
}

#[test]
fn bounded_input_and_schema() {
    let raw = include_str!("../examples/encounter.json");
    assert!(read(raw.as_bytes()).is_ok());
    for s in [
        raw.replace("\"selection\"", "\"execute\""),
        raw.replace("\"version\":1", "\"version\":1,\"player\":\"alice\""),
        raw[..100].to_string(),
    ] {
        assert!(read(s.as_bytes()).is_err());
    }
    assert!(read(std::io::repeat(0).take(MAX_BYTES + 1))
        .unwrap_err()
        .contains("8 MiB"));
}

#[test]
fn max_length_and_players() {
    let mut r = demo();
    r.duration = 3600;
    r.tracks.resize(8, r.tracks[0].clone());
    let replay = r.compile().unwrap();
    assert_eq!(replay.frame(3600).unwrap().players.len(), 8);
}
