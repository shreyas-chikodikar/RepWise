import tokens from "../theme/palette.css?raw";

// Display the same hex values that Tailwind consumes, including in the contrast tests.
const colours = new Map(
  Array.from(tokens.matchAll(/--color-([\w-]+):\s*(#[\da-f]{6});/gi), ([, name, value]) => [
    name,
    value?.toUpperCase(),
  ]),
);

export function hex(token: string): string {
  const value = colours.get(token);
  if (!value) throw new Error(`Missing hex colour for ${token}`);
  return value;
}
