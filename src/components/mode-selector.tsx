import { AdwPreferencesGroup, AdwToggle, AdwToggleGroup } from '@gtkx/jsx/adw';
import { describeProfile, sortProfiles } from '../asusd/platform.js';
import { useDevices } from '../hooks/asusd.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';

/** Switches the laptop's performance mode. */
export function ModeSelector() {
  const { platform } = useDevices();
  const { PlatformProfile: profile, PlatformProfileChoices: choices } = useRemote(platform);
  const attempt = useAttempt();

  if (profile === undefined || !choices)
    return null;

  return (
    <AdwPreferencesGroup title="Performance Mode" description={describeProfile(profile).description}>
      <AdwToggleGroup
        accessibleLabel="Performance mode"
        homogeneous
        activeName={String(profile)}
        onNotifyActiveName={(name) => {
          if (name !== null && name !== String(profile))
            void attempt(() => platform.set('PlatformProfile', Number(name)));
        }}
      >
        {sortProfiles(choices).map((choice) => {
          const { label, iconName } = describeProfile(choice);
          return <AdwToggle key={choice} name={String(choice)} label={label} iconName={iconName} />;
        })}
      </AdwToggleGroup>
    </AdwPreferencesGroup>
  );
}
