import type { VariantValue } from '@gtkx/gi/glib';
import type { RemoteObject } from '../dbus/remote-object.js';
import { AdwSwitchRow } from '@gtkx/jsx/adw';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';

type BooleanProperty<P> = { [K in keyof P]: P[K] extends 'b' ? K : never }[keyof P] & string;

export interface RemoteSwitchRowProps<P extends Record<string, string>> {
  readonly object: RemoteObject<P>;
  readonly property: BooleanProperty<P>;
  readonly title: string;
  readonly subtitle?: string;
  readonly sensitive?: boolean;
}

/** A switch for a boolean property of a D-Bus object. Renders nothing when the object does not have it. */
export function RemoteSwitchRow<P extends Record<string, string>>({
  object,
  property,
  title,
  subtitle = '',
  sensitive = true,
}: RemoteSwitchRowProps<P>) {
  const attempt = useAttempt();
  const isActive = useRemote(object)[property] as boolean | undefined;

  if (isActive === undefined)
    return null;

  return (
    <AdwSwitchRow
      title={title}
      subtitle={subtitle}
      sensitive={sensitive}
      active={isActive}
      onNotifyActive={active => void attempt(() => object.set(property, active as VariantValue<P[typeof property]>))}
    />
  );
}
