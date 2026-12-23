import * as Gio from '@gtkx/gi/gio';

/** Opens the desktop's restart dialog, which lets the user save their work or change their mind. */
export async function requestRestart(): Promise<void> {
  const connection = await Gio.busGet(Gio.BusType.SESSION);
  await connection.call(
    'org.gnome.SessionManager',
    '/org/gnome/SessionManager',
    'org.gnome.SessionManager',
    'Reboot',
    null,
    null,
    Gio.DBusCallFlags.NONE,
    // The call returns once the user has answered the dialog.
    2 ** 31 - 1,
  );
}
