<div align="center">
  <img src="./data/icons/hicolor/scalable/apps/dev.ztluwu.armory.svg" width="128" height="128" alt="Armory logo">

  # Armory

  A control center for ASUS ROG laptops on Linux, in the spirit of [G-Helper](https://github.com/seerge/g-helper).
  Built with [GTKX](https://gtkx.dev) and Adwaita on top of [asusctl](https://gitlab.com/asus-linux/asusctl).

  <img width="980" src="demo.png" alt="The Fans & Power page, with a custom fan curve">
</div>

> [!NOTE]
> Armory is in active development and has only been tried on a ROG Zephyrus G14 (2024).

## Features

- **Overview**: performance mode, CPU and GPU temperature, fan speeds, power draw, startup sound
- **Fans & Power**: a fan curve editor for each fan and mode, CPU and GPU power limits, energy preference
- **Graphics & Display**: Eco, Standard and Ultimate graphics, refresh rate of the built-in display, panel overdrive
- **Battery**: charge limit, one-time full charge, health and power draw
- **Keyboard**: brightness, lighting effects with their colors, speed and direction, and when the keyboard is lit
- **Light Bar**: animation, brightness and triggers of the Slash lighting on the lid
- **Automation**: performance mode, keyboard brightness and refresh rate that follow the charger

Armory shows only what your laptop supports.

## Requirements

- `asusd` 6.5 or newer from asusctl, installed and running
- GTK 4.20 and libadwaita 1.9 or newer
- [Node.js](https://nodejs.org) 26.7 or newer, and [Bun](https://bun.sh) to install the packages
- GNOME, for the refresh rate and the restart button. Everything else works on other desktops.

## Run it

```bash
bun install
bun run build
bun run start
```

## Good to know

- Graphics modes take effect after a restart, because that is when `asusd` applies them.
- `asusd` accepts custom power limits only while custom fan curves are on for the current mode.
- A refresh rate lasts until you log out. Your GNOME display settings stay as they are.
- `asusd` switches the performance mode with the charger by itself. The keyboard brightness and the refresh rate need Armory to be running, for which it can stay in the background.
- Armory does not read the temperature of the dedicated GPU, since asking for it would wake the GPU up.

## Development

| Command             | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `bun run dev`       | Run the app with fast refresh                       |
| `bun run typecheck` | Generate the bindings and check the types           |
| `bun run lint`      | Lint the project                                    |
| `bun run test`      | Run the tests, which need `sway` and `dbus-daemon`  |
| `bun run deploy`    | Build a Flatpak                                     |

The tests run the app against a mock laptop on a private D-Bus, so they never touch your hardware.
