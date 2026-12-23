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
| DM-1701 | Yes | 96% / 99.7% | Spanish, satellite tracking, GPS |
| MD-380 | Yes, without Pager TX | 69% / 84% | Nothing. Pager TX needs P25, NXDN or YSF |
| MD-UV380 | Yes | 97% / 98% | Spanish, satellite tracking, USRP link |
| MD-9600 | Yes | 97.5% / 92% | Satellite tracking, SNMP, USRP link, rig control, APRS iGate, split-frequency hotspot |
| AT-D578UV / D578UVA | Not yet | Out of RAM by 8.5 / 6.7 KB | To be decided |
| DM-32UV and other C-SKY radios | Not measured | | |

### 4. System Stats on the GD32 and AT32 radios

System Stats didn't build on these platforms because FreeRTOS's idle task handle wasn't enabled there.

| Files |
|---|
| `platform/gd32f30x/FreeRTOSConfig.h`, `platform/at32f43x/FreeRTOSConfig.h` |

## Staying up to date

Sync this fork with Down Under (**Sync fork** on GitHub, or merge `upstream/downunder` in GitHub Desktop), commit your
own changes first, then run `git submodule update --init`. Changes from Down Under that touch the files above may need
merging by hand.

## Reporting problems

Problems with the changes above: [this fork's issues](https://github.com/amills9/RadioFoundryDownUnder/issues).
Anything else: [Down Under's issues](https://github.com/penguinzephyr/RadioFoundryDownUnder/issues).
