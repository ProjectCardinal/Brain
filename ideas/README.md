# Project Cardinal feature proposals

The 200 retained selections are in [shortlist.csv](shortlist.csv). A fresh browser starts with these saved. Existing local choices stay intact. Use [delivery.csv](delivery.csv) for feature coverage and [the report](../STUDIO_REPORT.md) for rollout limits.

![The searchable feature catalog](preview.png)

Open index.html locally to search 1,020 ideas across 63 areas. Filter by domain and area, save favorites and export the saved selection as CSV. Favorites stay in browser storage where supported. Export to keep a portable copy. The source is features.tsv, a UTF-8 tab-separated table. Rebuild from Brain with `python ideas/build.py`.

| Domain | Ideas | Focus |
| --- | ---: | --- |
| Brain | 270 | Services, economies, administration and persistent state |
| Neuron | 270 | Controls, feedback, accessibility and player experience |
| World | 300 | Encounters, exploration, crafting and multiplayer systems |
| Beyond | 180 | Tools, plugins, community projects and offline experiences |

These are proposals, not a list of shipped features. IDs follow row order within each domain. Append entries to preserve existing shortlists. Evaluate content and production requirements with the floor team before scheduling a feature.
