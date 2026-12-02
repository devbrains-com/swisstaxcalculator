# Research of the cantonal rules (tax year 2026)

Official sources of the pension capital rules (topic A) and the income / fortune tax deductions
of employed persons (topic B) of all cantons, researched with Firecrawl (cantonal tax laws, tax
handbooks, official instructions, ESTV canton sheets). Every rule is given with its article, the
verbatim quote and the URL; rules without an official source are marked "NOT FOUND" and the values
taken from the ESTV data are labelled as such.

| Report | Cantons |
| --- | --- |
| [central.md](central.md) | LU, NW, SZ, ZG, UR, OW |
| [romandie.md](romandie.md) | FR, VD, VS, GE, NE, JU |
| [northwest.md](northwest.md) | BE, BL, BS, SO, AG |
| [east.md](east.md) | ZH, SH, TG, SG |
| [alpine.md](alpine.md) | AR, AI, GL, GR, TI |

The scripts in [scripts/](scripts/) reproduce the ESTV reference results
(`data/fixtures/capital/2026.json`, `data/fixtures/detailed/2026.json`) from the researched rules
and the parsed ESTV data (`data/parsed/2026/`), run them from the repository root with python 3.

| [law-audit-2026.md](law-audit-2026.md) | Audit: implementation vs. law (all cantons), corrections |
