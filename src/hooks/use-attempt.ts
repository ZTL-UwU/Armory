import { useToast } from '@gtkx/components';
import { useCallback } from 'react';
import { describeError } from '../dbus/errors.js';

/** Runs an action and shows a toast when it fails. Resolves with whether it succeeded. */
export type Attempt = (action: () => Promise<unknown>) => Promise<boolean>;

export function useAttempt(): Attempt {
  const toast = useToast();

  return useCallback(async (action) => {
    try {
      await action();
      return true;
    }
    catch (error) {
      toast.show({
        title: describeError(error),
        useMarkup: false,
      });
      return false;
    }
  }, [toast]);
}
