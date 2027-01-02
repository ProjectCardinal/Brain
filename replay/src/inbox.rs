use cardinal_replay::review::read_case;
use std::{
    fs::{self, File},
    io::Write,
    path::Path,
};

// Each CLI process handles one case at a time. An interrupted export never looks complete.
pub fn process(input: &Path, output: &Path) -> Result<(), String> {
    fs::create_dir_all(output).map_err(|e| e.to_string())?;
    if fs::canonicalize(input).map_err(|e| e.to_string())?
        == fs::canonicalize(output).map_err(|e| e.to_string())?
    {
        return Err("keep the HTML output separate from the capture spool".into());
    }
    let mut failures = 0;
    for (index, entry) in fs::read_dir(input).map_err(|e| e.to_string())?.enumerate() {
        if index >= 128 {
            return Err("spool exceeds 128 entries".into());
        }
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name();
        let Some(id) = name
            .to_str()
            .and_then(|n| n.strip_prefix("flag-"))
            .and_then(|n| n.strip_suffix(".json"))
        else {
            continue;
        };
        if id.len() != 36
            || !id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
            || !entry.file_type().is_ok_and(|t| t.is_file())
        {
            continue;
        }
        let out = output.join(format!("flag-{id}.html"));
        if out.try_exists().map_err(|e| e.to_string())? {
            continue;
        }
        let result = (|| -> Result<(), String> {
            let review = read_case(File::open(entry.path()).map_err(|e| e.to_string())?)?;
            if review.report.id != id {
                return Err("filename and case ID differ".into());
            }
            let part = out.with_extension("part");
            let mut file = File::create_new(&part).map_err(|e| e.to_string())?;
            file.write_all(review.html().as_bytes())
                .map_err(|e| e.to_string())?;
            file.sync_all().map_err(|e| e.to_string())?;
            drop(file);
            fs::rename(part, out).map_err(|e| e.to_string())?;
            Ok(())
        })();
        match result {
            Ok(()) => println!("review ready {id}"),
            Err(e) => {
                failures += 1;
                eprintln!("review failed {id}: {e}")
            }
        }
    }
    if failures > 0 {
        Err(format!("{failures} failed review(s)"))
    } else {
        Ok(())
    }
}
