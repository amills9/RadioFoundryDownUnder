<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 The RadioFoundry Authors -->
# About this fork

This is [amills9](https://github.com/amills9)'s (VK2PPM) fork of
[RadioFoundry Down Under](https://github.com/penguinzephyr/RadioFoundryDownUnder). It follows Down Under as closely as
possible: the same README, the same release build and the same tools, plus the changes below. Each change is meant to
be offered back to Down Under once it has been checked on a radio.

The base firmware is the work of the [RadioFoundry authors](AUTHORS), and Down Under is the work of its author. Both
remain [MIT licensed](LICENSE), and so are the changes in this fork.

> [!WARNING]
> The changes below build and pass the host tests, but have not yet been checked on a radio.

## Changes

Each change is listed with the files it touches, so it can be shared on its own. Files shared by more than one change
are listed under each.

### 1. Signal Finder (Custom Tools 9)

A receive-only sweep of a manual range or a preset (NSW, VIC, UHF CB) that tries every mode the radio receives on each
frequency and lists the P25 NAC and site, NXDN RAN, YSF DG-ID, or an FM carrier's strength. DMR is not written yet.
Switch: `CONFIG_SIGNAL_FINDER=y`. Spec: [docs/spec/signal-finder.md](docs/spec/signal-finder.md).

P25 Site Finder and P25T Roam now take their NSW and VIC lists from the shared preset file, so Signal Finder uses the
same lists. Their behavior is unchanged.

| Area | Files |
|---|---|
| Sweep engine (new) | `core/finder/finder.c`, `finder.h`, `finder_modes.c`, `finder_presets.c`, `finder_presets.h` |
| Shared presets | `core/p25/p25_discovery.c`, `core/p25/p25_discovery.h` |
| Radio | `core/radio/radio.h`, `radio_sm.c`, `radio_sm.h`, `radio_task.c` |
| Screen | `core/ui/ui_menus.c`, `ui_nav.h`, `ui_app.c` |
| Translations | `core/ui/lang/es.po`, `fr.po`, `it.po`, `zh.po` |
| Build | `Makefile`, `config/features.mk`, `core/config.h` |
| Tests | `tests/host/finderTest.c` (new), `tests/host/Makefile`, `radioCoreTest.c`, `uiFlowTest.c`, `sim/ui_sim.c`, `tests/hil/features.toml` |
| Docs | `docs/spec/signal-finder.md` (new), `docs/user/10-messages-and-signaling.md`, `docs/user/README.md`, `docs/build-config.md`, `README.md` (one table row) |

### 2. Pager TX without the full bench diagnostics

Pager TX keys through the raw air sessions (`AIR_RAW`) only. It no longer needs `CONFIG_BENCH_DIAG=y`, which also
built the backlight test and audio probe, about 4 KB of RAM Pager TX doesn't use. `CONFIG_PAGER_TX=y` on its own is
enough. Signal Finder and Pager TX each refuse to start while the other holds the radio.

| Area | Files |
|---|---|
| Build | `config/features.mk` |
| Radio | `core/radio/radio_sm.c` (the Signal Finder check) |
| Docs | `docs/spec/pocsag-tx.md`, `docs/build-config.md` |

### 3. One switch for every radio

`make BOARD=<radio> CONFIG_DU_TOOLS=y` builds every Custom Tool the radio's hardware can run. A tool whose parent
feature is off is left out instead of failing the build. Where everything doesn't fit, the board's `DU_MAKE_ROOM` list
turns less-used features off first. `tools/du_fit.sh` builds each radio this way and reports whether it fits.
Down Under's own release build doesn't use this switch.

| Area | Files |
|---|---|
| Build | `config/features.mk` |
| Room lists | `boards/dm1701/config.mk`, `boards/dm32/config.mk`, `boards/md9600/config.mk`, `boards/mduv380/config.mk` |
| Fit report | `tools/du_fit.sh` (new) |
| Docs | `docs/build-config.md` (Down Under tools) |

Measured with `tools/du_fit.sh` and Arm GCC 15.2:

| Radio | Every tool fits | Flash / RAM | Gives up |
|---|:---:|---|---|
| DM-1701 | Yes | 97% / 99.9% | Spanish, satellite tracking, GPS |
| MD-380 | Yes, without Pager TX | 69% / 84% | Nothing. Pager TX needs P25, NXDN or YSF |
| MD-UV380 | Yes | 97% / 98% | Spanish, satellite tracking, USRP link |
| MD-9600 | Yes | 98% / 92% | Satellite tracking, SNMP, USRP link, rig control, APRS iGate, split-frequency hotspot |
| AT-D578UV / D578UVA | Not yet | Out of RAM by 8.5 / 6.7 KB | To be decided |
| DM-32UV and other C-SKY radios | Not measured | | |

## Staying up to date

While Down Under's author is away, this fork is where Down Under work happens. He will merge it, and RadioFoundry's
updates, when he returns. Until then:

- Merge Down Under's newest work in with a real merge (not a copy), so the history shows which of his commits this
  fork has. That's his `dev` branch, where his pre-releases are tagged (`v0.5.13-dev2`); his `downunder` branch
  follows it at his releases.
- Leave RadioFoundry's updates to him, unless a change here depends on one.
- Add a dated line to the log below for each merge or release.

## Versions

Releases from this fork use the Down Under version they're built on, with `-amills9.N` added: `v0.5.13-amills9.1`
is the first build on Down Under 0.5.13, `v0.5.13-amills9.2` the next, and the count starts again at `.1` on the next
Down Under version. The release workflow publishes them as pre-releases, so the Web Flasher's version list keeps
showing Down Under's own releases. Install them with **Use my own firmware build**.

## Log

| Date | What |
|---|---|
| 2026-12-22 | Signal Finder, the one switch for every radio, and Pager TX without the bench diagnostics |
| 2026-12-23 | Merged Down Under up to `a27cd84` (VIC preset, DM-32UV YSF image, release workflow, flasher updates). Signal Finder gained the VIC preset |
| 2026-12-24 | Merged Down Under `v0.5.13-dev1` (P25T Home layouts during Roam, CLI manifests). Added `-amills9.N` release tags. Releases add Signal Finder to the DM-32UV and RT3S images and a DM-1701 image with every Custom Tool. Task stacks sized for every Custom Tool on the DM-1701, MD-UV380 and MD-9600 (the stack check found the radio task short), and `tools/du_fit.sh` now runs the stack check |
| 2026-12-26 | Merged Down Under `v0.5.13-dev2` (his `dev` branch: RSSI-based P25 trunk roaming, P25 aliases, cleaner DM-32UV and DM-36 receive, Tier III without a radio ID). His roaming deepened the startup and radio call chains, so the DM-1701, MD-UV380 and MD-9600 task stacks grew to match (every Custom Tool still fits) |

## Reporting problems

Problems with the changes above: [this fork's issues](https://github.com/amills9/RadioFoundryDownUnder/issues).
Anything else: [Down Under's issues](https://github.com/penguinzephyr/RadioFoundryDownUnder/issues).
