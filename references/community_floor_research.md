# Community & Licensed Interpretations of Unshown Aincrad Floors

Research snapshot: **21 December 2026**.

This document is a source map and provenance guide, not a claim that community material is canon. It deliberately summarises community work rather than copying its maps, prose, coordinate lists, or artwork.

## What exists

### 1. Project Aincrad — Lerfing (Minecraft map)

- Planet Minecraft lists a project titled *Sword Art Online Map — Project Aincrad 100 Floors*, created by Lerfing.
- The creator’s Reddit post explicitly asked for lore help, especially for floors that had not been shown in the series. This confirms that the project intentionally explored gaps in the source material.
- The creator’s 15 November 2025 update video says the first **20 floors** were complete at that point. Planet Minecraft’s 2 February 2026 update log describes a V2 with ten additional floors, 24 dungeons, villages, snow/desert towns, and coordinate documentation.
- Treat it as a **community environment/build reference**, not a canonical lore index. Its title says “100 floors”, but the dated progress notes are the useful evidence for how much was actually built at each snapshot.

### 2. *The Last 25 Floors of Aincrad* — AllAmericanNiemand (fan fiction)

- This is an alternate-continuity fan story that deliberately changes the outcome around Floor 75 and continues into Floor 76 and beyond.
- The listing records eight chapters and publication beginning in 2018. It is useful as evidence that fans have attempted a post-75 continuation, but its premise is an alternate universe, not the author’s story.
- Use it only as a pointer to the existence of a fan interpretation. Do not copy its prose, named locations, plot beats, or original character material into ProjectCardinal.

### 3. *Sword Art Online Re: Hollow Fragment* — licensed game continuity

- Bandai Namco’s/Steam’s official listing describes Ark Sophia as a town on Floor 76 and frames the game as a journey toward Floor 100, with a separate Hollow Area.
- This is the strongest readily verifiable named reference for the 76–100 band in a licensed game, but it belongs to a **game branch**, not automatically to Reki Kawahara’s main light-novel continuity.
- ProjectCardinal may use it as a comparative design reference, but keep imported names and ideas tagged `LICENSED_GAME_BRANCH` rather than `CANON`.

### 4. Community discussion about “missing” floors

A 2022 r/swordartonline discussion asked for fan-made Aincrad floor worldbuilding. Replies mostly pointed to *Progressive* and licensed games rather than identifying a large, agreed fanon atlas for the floors the author had not described. A 2024 community thread about a 100-floor Minecraft build also shows builders asking for lore help on floors that were not depicted.

**Finding:** there is no single community-authored floor list that should be treated as a reliable canon replacement. The best approach is to borrow high-level environmental inspiration only, record provenance, and create clearly marked original ProjectCardinal floor designs for the gaps.

## Current canon update that changes the supplied references

The supplied `wiki_levels.md` marked Floor 8 as `N/A`. That is now outdated. KADOKAWA’s official product page for *Sword Art Online Progressive 10* gives the eighth-floor main town as **Frieben** and names the **Kares-O Kingdom** and its capital **Suruva**. Volume 10 was published in Japan on **10 November 2026**. Its synopsis is the basis for the Floor 8 correction in `wiki_levels.md` and `floor_biomes.md`.

Yen Press’s official page for Progressive 9 also confirms that the story remains in the Floor 7 arc and returns to Floor 4 for part of the story. This reinforces that the upper-floor story is still being filled in incrementally; the absence of a description is not a licence to mark an invented floor as canon.

## How ProjectCardinal should use these references

- `CANON_DETAIL`: may be used to populate canon reference fields.
- `CANON_MENTION`: keep the known name/event; label the surrounding terrain, villages, dungeons and creatures as original unless independently verified.
- `LICENSED_GAME_BRANCH`: retain provenance in the data record; do not silently merge it with author canon.
- `COMMUNITY_FANWORK`: cite the creator and link the work; do not copy its authored text, art, layout files or original names without permission.
- `ORIGINAL`: ProjectCardinal-created content. Keep it in `original_*.md` or `floor_biomes.json` and make the provenance unmistakable.

## Sources

See `references/sources.csv` for URLs, publication/update dates and usage notes. All fan-made builds, stories, game worlds and artwork remain their creators’ property. Use original builds and assets or obtain permission before redistributing third-party content.
