import { expect, test } from "vitest";
import { hex } from "../dev/palette";

function luminance(token: string) {
  const colour = hex(token);
  const linear = (start: number) => {
    const value = Number.parseInt(colour.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

const surfaces = ["canvas", "surface", "raised"];
const text = ["ink", "muted", "aqua", "success", "warning", "error", "info"];

test.each([
  ...surfaces.flatMap((bg) => text.map((fg) => [fg, bg, 4.5] as const)),
  ...surfaces.flatMap((bg) => ["focus", "outline"].map((fg) => [fg, bg, 3] as const)),
  ...["aqua", "hover", "pressed"].map((bg) => ["on-aqua", bg, 4.5] as const),
  ["aqua", "selected", 4.5] as const,
  ["muted", "disabled", 4.5] as const,
])("%s against %s meets %s:1", (foreground, background, minimum) => {
  const a = luminance(foreground);
  const b = luminance(background);
  expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(minimum);
});
