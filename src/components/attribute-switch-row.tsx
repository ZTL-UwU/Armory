import { AdwSwitchRow } from '@gtkx/jsx/adw';
import { isToggle } from '../asusd/armoury.js';
import { useDevices } from '../hooks/asusd.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';

export interface AttributeSwitchRowProps {
  /** Name of the firmware attribute, such as `boot_sound`. */
  readonly name: string;
  readonly title: string;
  readonly subtitle: string;
}

/** A switch for an on/off firmware attribute. Renders nothing on a laptop without it. */
export function AttributeSwitchRow({ name, title, subtitle }: AttributeSwitchRowProps) {
  const attribute = useDevices().armoury.get(name);
  const snapshot = useRemote(attribute);
  const attempt = useAttempt();

  if (!attribute || !isToggle(snapshot))
    return null;

  return (
    <AdwSwitchRow
      title={title}
      subtitle={subtitle}
      active={snapshot.CurrentValue === 1}
      onNotifyActive={active => void attempt(() => attribute.set('CurrentValue', active ? 1 : 0))}
    />
  );
}
