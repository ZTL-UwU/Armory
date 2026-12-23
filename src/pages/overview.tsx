import type { LaptopInfo } from '../system/laptop.js';
import type { Readings } from '../system/sensors.js';
import * as Gtk from '@gtkx/gi/gtk';
import { AdwActionRow, AdwPreferencesGroup } from '@gtkx/jsx/adw';
import { GtkFlowBox, GtkFlowBoxChild } from '@gtkx/jsx/gtk';
import { useEffect, useState } from 'react';
import { describeFan } from '../asusd/fan-curves.js';
import { AttributeSwitchRow } from '../components/attribute-switch-row.js';
import { ModeSelector } from '../components/mode-selector.js';
import { Page } from '../components/page.js';
import { Tile } from '../components/tile.js';
import { useDevices } from '../hooks/asusd.js';
import { useBattery } from '../hooks/power-supply.js';
import { useReadings } from '../hooks/use-readings.js';
import { useRemote } from '../hooks/use-remote.js';
import { batteryDraw, describeBatteryState } from '../system/battery.js';
import { readLaptopInfo } from '../system/laptop.js';

interface TileContent {
  readonly title: string;
  readonly value: string;
  readonly detail?: string;
}

const formatPower = (watts: number) => `${watts.toFixed(1)} W`;

function describeReadings(readings: Readings): TileContent[] {
  const { cpuTemperature, cpuUsage, packagePower, integratedGpuTemperature, isDedicatedGpuActive, fans } = readings;
  const tiles: TileContent[] = [];

  if (cpuTemperature !== null) {
    tiles.push({
      title: 'CPU',
      value: `${Math.round(cpuTemperature)} °C`,
      detail: [
        cpuUsage === null
          ? null
          : `${Math.round(cpuUsage)}%`,
        packagePower === null
          ? null
          : formatPower(packagePower),
      ].filter(part => part !== null).join(', '),
    });
  }
  if (integratedGpuTemperature !== null) {
    tiles.push({
      title: 'Integrated GPU',
      value: `${Math.round(integratedGpuTemperature)} °C`,
    });
  }
  if (isDedicatedGpuActive !== null) {
    tiles.push({
      title: 'Dedicated GPU',
      value: isDedicatedGpuActive ? 'Active' : 'Suspended',
      detail: isDedicatedGpuActive ? 'Drawing power' : 'Saving power',
    });
  }
  for (const { fan, rpm } of fans) {
    tiles.push({
      title: `${describeFan(fan)} fan`,
      value: rpm === 0
        ? 'Stopped'
        : `${rpm}`,
      detail: rpm === 0
        ? ''
        : 'RPM',
    });
  }

  return tiles;
}

function Monitor() {
  const readings = useReadings();
  const battery = useRemote(useBattery());
  const tiles = readings
    ? describeReadings(readings)
    : [];
  const draw = batteryDraw(battery);

  if (battery.Percentage !== undefined) {
    tiles.push({
      title: 'Battery',
      value: `${Math.round(battery.Percentage)}%`,
      detail: draw
        ? `${formatPower(Math.abs(draw))} ${draw > 0
          ? 'out'
          : 'in'}`
        : describeBatteryState(battery),
    });
  }

  if (tiles.length === 0)
    return null;

  return (
    <AdwPreferencesGroup title="Monitor">
      <GtkFlowBox
        selectionMode={Gtk.SelectionMode.NONE}
        homogeneous
        minChildrenPerLine={2}
        maxChildrenPerLine={4}
        columnSpacing={12}
        rowSpacing={12}
      >
        {tiles.map(tile => (
          <GtkFlowBoxChild key={tile.title} focusable={false}>
            <Tile {...tile} />
          </GtkFlowBoxChild>
        ))}
      </GtkFlowBox>
    </AdwPreferencesGroup>
  );
}

function PropertyRow({ title, value }: { title: string; value: string | null | undefined }) {
  return value
    ? <AdwActionRow title={title} subtitle={value} subtitleSelectable useMarkup={false} cssClasses={['property']} />
    : null;
}

function Laptop() {
  const { platform } = useDevices();
  const { Version: version } = useRemote(platform);
  const [info, setInfo] = useState<LaptopInfo | null>(null);

  useEffect(() => {
    void readLaptopInfo().then(setInfo);
  }, []);

  return (
    <AdwPreferencesGroup title="This Laptop">
      <AttributeSwitchRow
        name="boot_sound"
        title="Startup Sound"
        subtitle="Play the ROG sound when the laptop turns on"
      />
      <PropertyRow title="Model" value={info?.model} />
      <PropertyRow title="Processor" value={info?.processor} />
      <PropertyRow title="BIOS" value={info?.biosVersion} />
      <PropertyRow title="Kernel" value={info?.kernel} />
      <PropertyRow title="asusd" value={version} />
    </AdwPreferencesGroup>
  );
}

export function OverviewPage() {
  return (
    <Page>
      <ModeSelector />
      <Monitor />
      <Laptop />
    </Page>
  );
}
