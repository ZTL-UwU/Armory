import * as Adw from '@gtkx/gi/adw';
import * as Gio from '@gtkx/gi/gio';
import * as Gtk from '@gtkx/gi/gtk';
import { rootElement } from '@gtkx/react';
import { render, screen, userEvent, waitFor } from '@gtkx/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import schema from '../data/dev.ztluwu.armory.gschema.xml';
import { App } from '../src/app.js';
import { MockLaptop } from './support/mock-laptop.js';

let laptop: MockLaptop;
let isRunning = false;

async function startLaptop() {
  laptop = await MockLaptop.start();
  isRunning = true;
}

async function stopLaptop() {
  if (isRunning)
    await laptop.stop();
  isRunning = false;
}

beforeEach(async () => {
  const settings = Gio.Settings.new(schema.id);
  for (const key of Object.keys(schema.keys))
    settings.reset(key);
  await startLaptop();
});

afterEach(stopLaptop);

async function openApp(page?: string) {
  await render(<App />, { container: rootElement });
  await screen.findByText('Performance Mode');
  if (page)
    await userEvent.click(screen.getAllByText(page)[0]!);
}

const findToggle = (name: string) => screen.findByRole(Gtk.AccessibleRole.RADIO, { name });
const findSwitch = (name: string) => screen.findByRole(Gtk.AccessibleRole.SWITCH, { name, as: Adw.SwitchRow });
const findSlider = (name: string) => screen.findByRole(Gtk.AccessibleRole.SLIDER, { name, as: Gtk.Scale });

describe('performance mode', () => {
  it('is set from the overview and follows changes made elsewhere', async () => {
    await openApp();
    await userEvent.click(await findToggle('Quiet'));
    await waitFor(() => expect(laptop.platform.values.PlatformProfile).toBe(2));

    laptop.platform.change('PlatformProfile', 1);
    expect(await screen.findByText('Highest power limits and faster fans')).toBeVisible();
  });

  it('stays as it is when the mode for the other power source is chosen', async () => {
    await openApp('Automation');
    const [, onBattery] = await screen.findAllByRole(Gtk.AccessibleRole.COMBO_BOX, { name: 'Performance Mode', as: Adw.ComboRow });
    await userEvent.selectOptions(onBattery!, 2);
    await waitFor(() => expect(laptop.platform.values.PlatformProfileOnBattery).toBe(0));

    await userEvent.selectOptions(onBattery!, 3);
    await waitFor(() => expect(laptop.platform.values.PlatformProfileOnBattery).toBe(1));
    await waitFor(() => expect(laptop.platform.values.PlatformProfile).toBe(0));
  });
});

describe('fans and power', () => {
  it('unlocks power limits with custom fan curves, and locks them again', async () => {
    await openApp('Fans & Power');
    expect(await findSwitch('Custom Power Limits')).toBeDisabled();

    await userEvent.click(await findSwitch('Custom Fan Curves'));
    await waitFor(() => expect(laptop.curves[0]!.every(curve => curve[3])).toBe(true));
    await userEvent.click(await findSwitch('Custom Power Limits'));
    await waitFor(() => expect(laptop.platform.values.EnablePptGroup).toBe(true));

    await userEvent.slide(await findSlider('Sustained Limit'), 55);
    await waitFor(() => expect(laptop.armoury.ppt_pl1_spl!.values.CurrentValue).toBe(55));

    await userEvent.click(await findSwitch('Custom Fan Curves'));
    await waitFor(() => expect(laptop.curves[0]!.some(curve => curve[3])).toBe(false));
    expect(laptop.platform.values.EnablePptGroup).toBe(false);
  });

  it('writes a limit once for a slider that passes several values', async () => {
    laptop.curves[0] = laptop.curves[0]!.map(([fan, speeds, temperatures]) => [fan, speeds, temperatures, true]);
    laptop.platform.values.EnablePptGroup = true;
    await openApp('Fans & Power');
    const slider = await findSlider('Sustained Limit');
    for (const value of [50, 52, 58])
      await userEvent.slide(slider, value);
    await waitFor(() => expect(laptop.armoury.ppt_pl1_spl!.writes).toEqual([
      ['CurrentValue', 58],
    ]));
  });

  it('moves a point of the curve with the keyboard', async () => {
    laptop.curves[0] = laptop.curves[0]!.map(([fan, speeds, temperatures]) => [fan, speeds, temperatures, true]);
    await openApp('Fans & Power');
    const chart = await screen.findByRole(Gtk.AccessibleRole.IMG, { name: /^CPU fan curve/, as: Gtk.DrawingArea });
    await userEvent.keyboard(chart, '{PageDown}{ArrowLeft}{ArrowLeft}');
    await waitFor(() => expect(laptop.curves[0]![0]![2][0]).toBe(45));
    expect(laptop.curves[0]![1]![2][0]).toBe(47);
  });
});

describe('the fan curve chart', () => {
  it('moves a point under the pointer and writes it when the drag ends', async () => {
    laptop.curves[0] = laptop.curves[0]!.map(([fan, speeds, temperatures]) => [fan, speeds, temperatures, true]);
    await openApp('Fans & Power');
    const chart = await screen.findByRole(Gtk.AccessibleRole.IMG, { name: /^CPU fan curve/, as: Gtk.DrawingArea });
    // The plot spans 20 to 100 °C between its margins, and the last point is at 76 °C and 63%.
    const plotWidth = chart.getWidth() - 72;
    const plotHeight = chart.getHeight() - 44;
    await userEvent.drag(chart, plotWidth * 10 / 80, -plotHeight * 0.2, {
      startX: 52 + plotWidth * 56 / 80,
      startY: 16 + plotHeight * 0.37,
    });
    await waitFor(() => expect(laptop.curves[0]![0]![2][7]).toBe(86));
    expect(laptop.curves[0]![0]![1][7]).toBe(Math.round(0.83 * 255));
  });
});

describe('graphics', () => {
  it('queues a mode for the next restart and can take it back', async () => {
    await openApp('Graphics & Display');
    await userEvent.click(await findToggle('Eco'));
    expect(await screen.findByText('Restart to switch from Standard to Eco graphics')).toBeVisible();
    expect(laptop.armoury.dgpu_disable!.values).toMatchObject({ CurrentValue: 0, QueuedGpuValue: 1 });

    await userEvent.click(await findToggle('Standard'));
    await waitFor(() => expect(laptop.armoury.dgpu_disable!.values.QueuedGpuValue).toBe(-1));
  });

  it('changes the refresh rate, by hand and with the power source', async () => {
    await openApp('Graphics & Display');
    await userEvent.click(await findToggle('60 Hz'));
    await waitFor(() => expect(laptop.refreshRate).toBe(60));

    await userEvent.click(await findToggle('Auto'));
    await waitFor(() => expect(laptop.refreshRate).toBe(120));
    laptop.setOnBattery(true);
    await waitFor(() => expect(laptop.refreshRate).toBe(60));
  });
});

describe('battery', () => {
  it('sets the charge limit', async () => {
    await openApp('Battery');
    await userEvent.slide(await findSlider('Charge Limit'), 60);
    await waitFor(() => expect(laptop.platform.values.ChargeControlEndThreshold).toBe(60));
  });
});

describe('keyboard', () => {
  it('shows only the settings an effect has', async () => {
    await openApp('Keyboard');
    expect(await screen.findByText('Second Color')).toBeVisible();
    const effect = await screen.findByRole(Gtk.AccessibleRole.COMBO_BOX, { name: 'Effect', as: Adw.ComboRow });
    await userEvent.selectOptions(effect, 3);
    expect(await screen.findByText('Direction')).toBeVisible();
    expect(screen.queryByText('First Color')).toBeNull();
    expect(laptop.aura.values.LedMode).toBe(3);
  });

  it('dims with the power source, and only when that changes', async () => {
    Gio.Settings.new(schema.id).setInt('keyboard-brightness-battery', 0);
    Gio.Settings.new(schema.id).setInt('keyboard-brightness-ac', 3);
    await openApp();
    // The battery appears once UPower has answered, and with it the power source.
    await screen.findByText('38.4 W in');
    expect(laptop.aura.writes).toEqual([]);
    laptop.setOnBattery(true);
    await waitFor(() => expect(laptop.aura.values.Brightness).toBe(0));
  });
});

describe('looking around', () => {
  it('changes nothing on the laptop', async () => {
    laptop.curves[0] = laptop.curves[0]!.map(([fan, speeds, temperatures]) => [fan, speeds, temperatures, true]);
    laptop.platform.values.EnablePptGroup = true;
    const curves = structuredClone(laptop.curves);
    await openApp();
    for (const page of [
      'Fans & Power',
      'Graphics & Display',
      'Battery',
      'Keyboard',
      'Light Bar',
      'Automation',
      'Overview',
    ]) {
      await userEvent.click(screen.getAllByText(page)[0]!);
      // Longer than a slider waits before it writes.
      await new Promise(resolve => setTimeout(resolve, 600));
    }
    for (const object of [
      laptop.platform,
      laptop.aura,
      laptop.slash,
      ...Object.values(laptop.armoury),
    ])
      expect(object.writes).toEqual([]);
    expect(laptop.curves).toEqual(curves);
    expect(laptop.displayConfigs).toEqual([]);
  }, 15_000);
});

describe('the window', () => {
  it('hides instead of closing while Armory runs in the background', async () => {
    Gio.Settings.new(schema.id).setBoolean('run-in-background', true);
    await openApp();
    const [window] = Gtk.Window.listToplevels().filter(toplevel => toplevel instanceof Adw.ApplicationWindow);
    window!.close();
    await waitFor(() => expect(window!.getVisible()).toBe(false));

    // Launching the app a second time activates the running one.
    Gio.Application.getDefault()!.activate();
    await waitFor(() => expect(window!.getVisible()).toBe(true));
  });

  it('opens its dialogs from the menu actions', async () => {
    await openApp();
    const [window] = Gtk.Window.listToplevels().filter(toplevel => toplevel instanceof Adw.ApplicationWindow);
    window!.activateAction('win.shortcuts', null);
    expect(await screen.findByText('Next Performance Mode')).toBeVisible();
    window!.activateAction('win.about', null);
    expect(await screen.findByText('ZTL-UwU')).toBeVisible();
  });
});

describe('errors', () => {
  it('are shown, and the control returns to the real value', async () => {
    await openApp('Fans & Power');
    await userEvent.click(await findSwitch('Custom Fan Curves'));
    await waitFor(() => expect(laptop.curves[0]![0]![3]).toBe(true));
    // Another program turns the curves off, which asusd does not report.
    laptop.curves[0] = laptop.curves[0]!.map(([fan, speeds, temperatures]) => [fan, speeds, temperatures, false]);
    const limits = await findSwitch('Custom Power Limits');
    await userEvent.click(limits);
    await waitFor(() => expect(laptop.platform.writes).toContainEqual(['EnablePptGroup', true]));
    await waitFor(() => expect(limits).not.toBeChecked());
  });
});

describe('the asusd service', () => {
  it('is waited for when it stops', async () => {
    await openApp();
    await stopLaptop();
    expect(await screen.findByText('Cannot Reach asusd')).toBeVisible();
    await startLaptop();
    expect(await screen.findByText('Performance Mode')).toBeVisible();
  });
});
