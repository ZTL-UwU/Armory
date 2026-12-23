import type { VariantInput, VariantValue } from '@gtkx/gi/glib';
import * as Gio from '@gtkx/gi/gio';
import { Variant } from '@gtkx/gi/glib';

const PROPERTIES = 'org.freedesktop.DBus.Properties';

/** A D-Bus interface: its name and the type signature of each property the app uses. */
export interface InterfaceSpec<P extends Record<string, string> = Record<string, string>> {
  readonly name: string;
  readonly properties: P;
}

/** Property values of a remote object. A property the service cannot provide is absent. */
export type Snapshot<P extends Record<string, string>> = {
  readonly [K in keyof P]?: VariantValue<P[K]>;
};

/**
 * One interface of one D-Bus object, as a store of its properties.
 *
 * Writes show up in the snapshot at once and are taken back when the service rejects them. A property with a write in
 * flight ignores what the service reports about it, so a late signal cannot make a control jump back.
 */
export class RemoteObject<P extends Record<string, string>> {
  readonly #listeners = new Set<() => void>();
  readonly #pendingWrites = new Map<keyof P, number>();
  /** For each refresh in flight, the properties a signal has reported since it began. */
  readonly #refreshes = new Set<Set<string>>();
  readonly #subscription: number;
  #snapshot: Snapshot<P> = {};
  #isDisposed = false;

  constructor(
    readonly connection: Gio.DBusConnection,
    readonly busName: string,
    readonly path: string,
    readonly spec: InterfaceSpec<P>,
    initial?: Record<string, Variant>,
  ) {
    if (initial)
      this.#merge(initial);

    this.#subscription = connection.signalSubscribe(
      busName,
      PROPERTIES,
      'PropertiesChanged',
      path,
      spec.name,
      Gio.DBusSignalFlags.NONE,
      (_connection, _sender, _path, _interface, _signal, parameters) => {
        const [, changed, invalidated] = parameters.deepUnpack<'(sa{sv}as)'>();
        for (const reported of this.#refreshes) {
          for (const property of Object.keys(changed))
            reported.add(property);
        }
        this.#merge(changed);
        if (invalidated.length > 0)
          this.refresh().catch(() => {});
      },
    );
  }

  /** Subscribes to an object and loads its properties. */
  static async open<P extends Record<string, string>>(
    connection: Gio.DBusConnection,
    busName: string,
    path: string,
    spec: InterfaceSpec<P>,
  ): Promise<RemoteObject<P>> {
    const object = new RemoteObject(connection, busName, path, spec);
    try {
      await object.refresh();
    }
    catch (error) {
      object.dispose();
      throw error;
    }
    return object;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly getSnapshot = (): Snapshot<P> => this.#snapshot;

  /** Reads every property again, for the values the service changes without a signal. */
  async refresh(): Promise<void> {
    const reported = new Set<string>();
    this.#refreshes.add(reported);
    try {
      const reply = await this.connection.call(
        this.busName,
        this.path,
        PROPERTIES,
        'GetAll',
        new Variant('(s)', [this.spec.name]),
        null,
        Gio.DBusCallFlags.NONE,
        -1,
      );
      const [values] = reply.deepUnpack<'(a{sv})'>();
      // GDBus can deliver a signal before a reply that was sent ahead of it, so the reply may be the older of the two.
      this.#merge(Object.fromEntries(Object.entries(values).filter(([property]) => !reported.has(property))));
    }
    finally {
      this.#refreshes.delete(reported);
    }
  }

  /**
   * Writes a property, showing the value at once unless `isDeferred` says that the service does not apply it at once.
   */
  async set<K extends keyof P & string>(
    property: K,
    value: VariantValue<P[K]>,
    { isDeferred = false }: { isDeferred?: boolean } = {},
  ): Promise<void> {
    const signature: string = this.spec.properties[property]!;
    this.#pendingWrites.set(property, (this.#pendingWrites.get(property) ?? 0) + 1);
    if (!isDeferred)
      this.#update({ [property]: value } as unknown as Snapshot<P>);

    try {
      await this.connection.call(
        this.busName,
        this.path,
        PROPERTIES,
        'Set',
        new Variant('(ssv)', [
          this.spec.name,
          property,
          new Variant(signature, value as VariantInput<string>),
        ]),
        null,
        Gio.DBusCallFlags.NONE,
        -1,
      );
    }
    finally {
      const remaining = this.#pendingWrites.get(property)! - 1;
      if (remaining > 0)
        this.#pendingWrites.set(property, remaining);
      else
        this.#pendingWrites.delete(property);
      await this.refresh().catch(() => {});
    }
  }

  /** Calls a method of the interface and resolves with its unpacked results. */
  async call<R extends string>(method: string, parameters: Variant | null = null): Promise<VariantValue<R>> {
    const reply = await this.connection.call(
      this.busName,
      this.path,
      this.spec.name,
      method,
      parameters,
      null,
      Gio.DBusCallFlags.NONE,
      -1,
    );
    return reply.deepUnpack<R>();
  }

  dispose(): void {
    if (this.#isDisposed)
      return;
    this.#isDisposed = true;
    this.connection.signalUnsubscribe(this.#subscription);
    this.#listeners.clear();
  }

  #merge(values: Record<string, Variant>): void {
    const known: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(values)) {
      if (name in this.spec.properties && !this.#pendingWrites.has(name))
        known[name] = value.deepUnpack();
    }
    this.#update(known as Snapshot<P>);
  }

  #update(values: Snapshot<P>): void {
    if (this.#isDisposed || Object.keys(values).length === 0)
      return;
    this.#snapshot = {
      ...this.#snapshot,
      ...values,
    };
    for (const listener of this.#listeners)
      listener();
  }
}
