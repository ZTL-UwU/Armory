import * as Gio from '@gtkx/gi/gio';
import { Variant } from '@gtkx/gi/glib';

export interface MockMethod {
  /** Signatures of the arguments, and of the results. */
  readonly in?: readonly string[];
  readonly out?: readonly string[];
  readonly run: (...args: any[]) => unknown;
}

export interface MockInterface {
  readonly name: string;
  readonly properties?: Record<string, string>;
  readonly values?: Record<string, unknown>;
  readonly methods?: Record<string, MockMethod>;
  readonly signals?: readonly string[];
  /** Runs in place of storing a written value. Throwing rejects the write. */
  readonly write?: (object: MockObject, property: string, value: unknown) => void;
}

function describe({ name, properties = {}, methods = {}, signals = [] }: MockInterface): string {
  const args = (types: readonly string[] = [], direction: string) =>
    types.map((type, index) => `<arg type="${type}" name="${direction}${index}" direction="${direction}"/>`).join('');
  return `<node><interface name="${name}">
    ${Object.entries(methods).map(([method, spec]) => `<method name="${method}">${args(spec.in, 'in')}${args(spec.out, 'out')}</method>`).join('')}
    ${signals.map(signal => `<signal name="${signal}"/>`).join('')}
    ${Object.entries(properties).map(([property, type]) => `<property name="${property}" type="${type}" access="readwrite"/>`).join('')}
  </interface></node>`;
}

/** An object exported on the test bus, whose properties the test reads and changes directly. */
export class MockObject {
  readonly values: Record<string, unknown>;
  /** Properties written over D-Bus, in order. */
  readonly writes: [string, unknown][] = [];
  readonly #exported: Gio.DBusExportedObject;

  constructor(connection: Gio.DBusConnection, readonly path: string, readonly spec: MockInterface) {
    this.values = { ...spec.values };
    const implementation: Record<string, unknown> = {};

    for (const [method, { run }] of Object.entries(spec.methods ?? {}))
      implementation[method] = run;
    for (const property of Object.keys(spec.properties ?? {})) {
      Object.defineProperty(implementation, property, {
        enumerable: true,
        get: () => this.values[property],
        set: (value: unknown) => {
          this.writes.push([property, value]);
          if (spec.write)
            spec.write(this, property, value);
          else
            this.change(property, value);
        },
      });
    }

    this.#exported = Gio.exportDBusObject(connection, path, describe(spec), spec.name, implementation as never);
  }

  /** Changes a property and tells the clients. */
  change(property: string, value: unknown): void {
    this.values[property] = value;
    this.#exported.emitPropertyChanged(property as never);
  }

  emit(signal: string): void {
    this.#exported.emitSignal(signal as never);
  }

  /** The properties as `GetManagedObjects` returns them. */
  pack(): Record<string, Variant> {
    return Object.fromEntries(Object.entries(this.spec.properties ?? {})
      .map(([property, type]) => [
        property,
        new Variant(type, this.values[property] as never),
      ]));
  }

  dispose(): void {
    this.#exported[Symbol.dispose]();
  }
}
