import type { RemoteObject, Snapshot } from '../dbus/remote-object.js';
import { useSyncExternalStore } from 'react';

const EMPTY = {};
const subscribeToNothing = () => () => {};
const getNothing = () => EMPTY;

/** The current properties of a D-Bus object, or none of them for a missing object. */
export function useRemote<P extends Record<string, string>>(object: RemoteObject<P> | null | undefined): Snapshot<P> {
  return useSyncExternalStore<Snapshot<P>>(
    object?.subscribe ?? subscribeToNothing,
    object?.getSnapshot ?? getNothing,
  );
}
