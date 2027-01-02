//! Release-mode CPU probe. Input is already in memory, no server or disk included.
use cardinal_replay::review::read_case;
use std::{hint::black_box, time::Instant};
fn main() {
    let bytes = include_bytes!("review.json");
    let mut ns = Vec::with_capacity(2000);
    for _ in 0..2000 {
        let start = Instant::now();
        let case = read_case(black_box(&bytes[..])).unwrap();
        drop(black_box(case.html()));
        ns.push(start.elapsed().as_nanos());
    }
    ns.sort_unstable();
    println!(
        "Case bytes={} trials={} ns/case p50={} p95={} p99={} max={}",
        bytes.len(),
        ns.len(),
        ns[1000],
        ns[1900],
        ns[1980],
        ns[1999]
    );
}
