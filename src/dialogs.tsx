import * as Gtk from '@gtkx/gi/gtk';
import { AdwAboutDialog, AdwShortcutsDialog, AdwShortcutsItem, AdwShortcutsSection } from '@gtkx/jsx/adw';
import metadata from '../package.json' with { type: 'json' };
import { ACCELERATORS } from './shortcuts.js';

interface DialogProps {
  readonly onClose: () => void;
}

export function AboutDialog({ onClose }: DialogProps) {
  return (
    <AdwAboutDialog
      applicationName="Armory"
      applicationIcon="dev.ztluwu.armory"
      version={metadata.version}
      developerName="ZTL-UwU"
      comments="Control center for ASUS ROG laptops. Works through the asusd service of asusctl."
      website="https://github.com/ZTL-UwU/Armory"
      issueUrl="https://github.com/ZTL-UwU/Armory/issues"
      licenseType={Gtk.License.MIT_X11}
      links={[
        { title: 'asusctl', url: 'https://asus-linux.org' },
      ]}
      onClosed={onClose}
    />
  );
}

export function ShortcutsDialog({ onClose }: DialogProps) {
  return (
    <AdwShortcutsDialog onClosed={onClose}>
      <AdwShortcutsSection title="General">
        <AdwShortcutsItem title="Next Performance Mode" accelerator={ACCELERATORS.nextMode} />
        <AdwShortcutsItem title="Keyboard Shortcuts" accelerator={ACCELERATORS.shortcuts} />
        <AdwShortcutsItem title="Close Window" accelerator={ACCELERATORS.close} />
        <AdwShortcutsItem title="Quit" accelerator={ACCELERATORS.quit} />
      </AdwShortcutsSection>
      <AdwShortcutsSection title="Fan Curves">
        <AdwShortcutsItem title="Select Next Point" accelerator="Page_Down" />
        <AdwShortcutsItem title="Select Previous Point" accelerator="Page_Up" />
        <AdwShortcutsItem title="Move Selected Point" accelerator="Left Right Up Down" />
      </AdwShortcutsSection>
    </AdwShortcutsDialog>
  );
}
