import type { Context } from '@gtkx/cairo';
import type { CurvePoint } from '../asusd/fan-curves.js';
import * as Adw from '@gtkx/gi/adw';
import * as Gdk from '@gtkx/gi/gdk';
import * as Gtk from '@gtkx/gi/gtk';
import * as PangoCairo from '@gtkx/gi/pangocairo';
import { GtkDrawingArea, GtkEventControllerFocus, GtkEventControllerKey, GtkGestureDrag } from '@gtkx/jsx/gtk';
import { useRef, useState } from 'react';
import { MAX_TEMPERATURE, MIN_TEMPERATURE, movePoint } from '../asusd/fan-curves.js';
import { useDraft } from '../hooks/use-draft.js';

const HEIGHT = 260;
const MARGIN = {
  top: 16,
  right: 20,
  bottom: 28,
  left: 52,
};
const GRAB_DISTANCE = 28;
const TEMPERATURE_TICKS = [20, 40, 60, 80, 100];
const SPEED_TICKS = [0, 25, 50, 75, 100];

interface Size {
  readonly width: number;
  readonly height: number;
}

interface Drag {
  readonly index: number;
  readonly startX: number;
  readonly startY: number;
  /** The curve as it was, so a point pushed along returns when the dragged one does. */
  readonly points: readonly CurvePoint[];
}

const plotWidth = (size: Size) => size.width - MARGIN.left - MARGIN.right;
const plotHeight = (size: Size) => size.height - MARGIN.top - MARGIN.bottom;

function toX(temperature: number, size: Size) {
  return MARGIN.left + (temperature - MIN_TEMPERATURE) / (MAX_TEMPERATURE - MIN_TEMPERATURE) * plotWidth(size);
}
const toY = (speed: number, size: Size) => MARGIN.top + (1 - speed / 100) * plotHeight(size);

function toPoint(x: number, y: number, size: Size): CurvePoint {
  return {
    temperature: MIN_TEMPERATURE + (x - MARGIN.left) / plotWidth(size) * (MAX_TEMPERATURE - MIN_TEMPERATURE),
    speed: (1 - (y - MARGIN.top) / plotHeight(size)) * 100,
  };
}

const describePoint = ({ temperature, speed }: CurvePoint) => `${temperature} °C, ${speed}%`;

export interface FanCurveChartProps {
  readonly label: string;
  readonly points: readonly CurvePoint[];
  /** Marks the current temperature when it is known. */
  readonly temperature: number | null;
  readonly sensitive: boolean;
  readonly onCommit: (points: readonly CurvePoint[]) => void;
}

/** A fan curve whose points move with the pointer, or with the arrow keys. */
export function FanCurveChart({ label, points, temperature, sensitive, onCommit }: FanCurveChartProps) {
  // Changes from the keyboard come in steps, and are written once they pause. A drag is written when it ends.
  const [settled, settle] = useDraft(points, onCommit);
  const [dragged, setDragged] = useState<readonly CurvePoint[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  const shown = dragged ?? settled;
  const selectedPoint = selected === null
    ? undefined
    : shown[selected];

  const sizeOf = (gesture: Gtk.GestureDrag): Size => {
    const area = gesture.getWidget();
    return { width: area?.getWidth() ?? 0, height: area?.getHeight() ?? 0 };
  };

  const handleDragBegin = (x: number, y: number, gesture: Gtk.GestureDrag) => {
    const size = sizeOf(gesture);
    const distances = settled.map(point => Math.hypot(toX(point.temperature, size) - x, toY(point.speed, size) - y));
    const closest = Math.min(...distances);
    gesture.getWidget()?.grabFocus();
    if (closest > GRAB_DISTANCE) {
      setSelected(null);
      return;
    }
    // Keeps the page from scrolling along with a touch.
    gesture.setState(Gtk.EventSequenceState.CLAIMED);
    // Points can lie on top of each other, where only the last one can still move right and up.
    const index = distances.lastIndexOf(closest);
    dragRef.current = {
      index,
      startX: x,
      startY: y,
      points: settled,
    };
    setSelected(index);
  };

  const handleDragUpdate = (offsetX: number, offsetY: number, gesture: Gtk.GestureDrag) => {
    if (!dragRef.current)
      return;
    const { index, startX, startY, points: original } = dragRef.current;
    setDragged(movePoint(original, index, toPoint(startX + offsetX, startY + offsetY, sizeOf(gesture))));
  };

  const handleDragEnd = () => {
    dragRef.current = null;
    if (dragged)
      settle(dragged);
    setDragged(null);
  };

  const handleKey = (key: number): boolean => {
    const last = settled.length - 1;
    if (key === Gdk.KEY_Page_Down || key === Gdk.KEY_Page_Up) {
      const step = key === Gdk.KEY_Page_Down
        ? 1
        : -1;
      setSelected(selected === null
        ? 0
        : Math.min(Math.max(selected + step, 0), last));
      return true;
    }

    const point = selected === null
      ? undefined
      : settled[selected];
    if (selected === null || !point)
      return false;
    const moves: Record<number, CurvePoint> = {
      [Gdk.KEY_Left]: { ...point, temperature: point.temperature - 1 },
      [Gdk.KEY_Right]: { ...point, temperature: point.temperature + 1 },
      [Gdk.KEY_Up]: { ...point, speed: point.speed + 1 },
      [Gdk.KEY_Down]: { ...point, speed: point.speed - 1 },
    };
    const target = moves[key];
    if (!target)
      return false;
    settle(movePoint(settled, selected, target));
    return true;
  };

  return (
    <GtkDrawingArea
      accessibleRole={Gtk.AccessibleRole.IMG}
      accessibleLabel={`${label} fan curve: ${shown.map(describePoint).join('; ')}`}
      accessibleDescription={selectedPoint
        ? `Selected point: ${describePoint(selectedPoint)}`
        : ''}
      contentHeight={HEIGHT}
      hexpand
      focusable
      sensitive={sensitive}
      drawFunc={(area, cr, width, height) => drawChart(area, cr, { width, height }, {
        points: shown,
        selected: sensitive && (isFocused || dragged)
          ? selected
          : null,
        temperature,
        isDimmed: !sensitive,
      })}
      controllers={(
        <>
          <GtkGestureDrag onDragBegin={handleDragBegin} onDragUpdate={handleDragUpdate} onDragEnd={handleDragEnd} />
          <GtkEventControllerKey onKeyPressed={handleKey} />
          <GtkEventControllerFocus onEnter={() => setIsFocused(true)} onLeave={() => setIsFocused(false)} />
        </>
      )}
    />
  );
}

interface Drawing {
  readonly points: readonly CurvePoint[];
  readonly selected: number | null;
  readonly temperature: number | null;
  readonly isDimmed: boolean;
}

function drawChart(area: Gtk.DrawingArea, cr: Context, size: Size, { points, selected, temperature, isDimmed }: Drawing) {
  const text = area.getColor();
  const accent = isDimmed
    ? text
    : Adw.StyleManager.getDefault().getAccentColorRgba();
  const strength = isDimmed ? 0.5 : 1;
  const setTextColor = (alpha: number) => cr.setSourceRgba(text.red, text.green, text.blue, alpha);
  const setAccentColor = (alpha: number) => cr.setSourceRgba(accent.red, accent.green, accent.blue, alpha * strength);

  const write = (content: string, x: number, y: number, alignX: number, alignY: number) => {
    const layout = area.createPangoLayout(content);
    const [width, height] = layout.getPixelSize();
    cr.moveTo(x - width * alignX, y - height * alignY);
    PangoCairo.showLayout(cr, layout);
    return { width, height };
  };

  const left = MARGIN.left;
  const right = size.width - MARGIN.right;
  const bottom = size.height - MARGIN.bottom;

  cr.setLineWidth(1);
  for (const speed of SPEED_TICKS) {
    const y = Math.round(toY(speed, size)) + 0.5;
    setTextColor(0.12);
    cr.moveTo(left, y);
    cr.lineTo(right, y);
    cr.stroke();
    setTextColor(0.6);
    write(`${speed}%`, left - 8, y, 1, 0.5);
  }
  for (const tick of TEMPERATURE_TICKS) {
    const x = Math.round(toX(tick, size)) + 0.5;
    setTextColor(0.12);
    cr.moveTo(x, MARGIN.top);
    cr.lineTo(x, bottom);
    cr.stroke();
    setTextColor(0.6);
    write(`${tick}°`, x, bottom + 6, 0.5, 0);
  }

  const [first] = points;
  const last = points.at(-1);
  if (!first || !last)
    return;

  // Below the first point and above the last one, the fan holds their speed.
  const trace = () => {
    cr.moveTo(left, toY(first.speed, size));
    for (const point of points)
      cr.lineTo(toX(point.temperature, size), toY(point.speed, size));
    cr.lineTo(right, toY(last.speed, size));
  };
  trace();
  cr.lineTo(right, bottom);
  cr.lineTo(left, bottom);
  cr.closePath();
  setAccentColor(0.15);
  cr.fill();
  trace();
  setAccentColor(1);
  cr.setLineWidth(2);
  cr.stroke();

  if (temperature !== null && temperature >= MIN_TEMPERATURE && temperature <= MAX_TEMPERATURE) {
    const x = toX(temperature, size);
    setTextColor(0.5);
    cr.setLineWidth(1);
    cr.setDash([4, 4], 0);
    cr.moveTo(x, MARGIN.top);
    cr.lineTo(x, bottom);
    cr.stroke();
    cr.setDash([], 0);
  }

  points.forEach((point, index) => {
    const x = toX(point.temperature, size);
    const y = toY(point.speed, size);
    if (index === selected) {
      setAccentColor(0.3);
      cr.arc(x, y, 11, 0, 2 * Math.PI);
      cr.fill();
    }
    setAccentColor(1);
    cr.arc(x, y, 5, 0, 2 * Math.PI);
    cr.fill();
  });

  const active = selected === null
    ? undefined
    : points[selected];
  if (active) {
    const x = toX(active.temperature, size);
    const y = toY(active.speed, size);
    setTextColor(1);
    // The curve only rises, so the space above and to the left of a point is free, except at the edges.
    const isNearLeft = x < left + 110;
    const isNearTop = y < MARGIN.top + 24;
    write(describePoint(active), isNearLeft
      ? x + 14
      : x - 14, isNearTop
      ? y + 12
      : y - 12, isNearLeft ? 0 : 1, isNearTop ? 0 : 1);
  }
}
