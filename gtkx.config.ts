import { defineConfig } from '@gtkx/config';

export default defineConfig({
  applicationId: 'dev.ztluwu.armory',
  applicationIcon: 'data/icons',
  future: { v3ControlledRestore: true },
  deploy: {
    name: 'Armory',
    summary: 'Control your ASUS ROG laptop',
    description: [
      'Armory sets the performance mode, fan curves, power limits, graphics mode, battery charge limit and lighting of ASUS ROG laptops.',
      'It works through the asusd service of asusctl, which has to be installed and running.',
    ],
    developer: { id: 'dev.ztluwu', name: 'ZTL-UwU' },
    categories: ['Settings', 'HardwareSettings'],
    targets: ['flatpak'],
    minimumLibraryVersions: { 'Gtk-4.0': '4.20', 'Adw-1': '1.9' },
    flatpak: {
      finishArgs: [
        '--system-talk-name=xyz.ljones.Asusd',
        '--system-talk-name=org.freedesktop.UPower',
        '--talk-name=org.gnome.Mutter.DisplayConfig',
        '--talk-name=org.gnome.SessionManager',
      ],
    },
  },
});
