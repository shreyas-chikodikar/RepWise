import "./preview.css";
import category from "@material-symbols/svg-400/rounded/category.svg";
import check from "@material-symbols/svg-400/rounded/check.svg";
import success from "@material-symbols/svg-400/rounded/check_circle.svg";
import code from "@material-symbols/svg-400/rounded/code.svg";
import copy from "@material-symbols/svg-400/rounded/content_copy.svg";
import error from "@material-symbols/svg-400/rounded/error.svg";
import fitness from "@material-symbols/svg-400/rounded/fitness_center.svg";
import info from "@material-symbols/svg-400/rounded/info.svg";
import palette from "@material-symbols/svg-400/rounded/palette.svg";
import reset from "@material-symbols/svg-400/rounded/restart_alt.svg";
import type from "@material-symbols/svg-400/rounded/text_fields.svg";
import tune from "@material-symbols/svg-400/rounded/tune.svg";
import warning from "@material-symbols/svg-400/rounded/warning.svg";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { Wordmark } from "../app/Shell";
import { Button, Icon } from "../shared/Actions";
import { Segments } from "../shared/Fields";
import { hex } from "./palette";
import wave from "./wave.svg";

function Title({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <h2 className="flex flex-wrap items-center gap-2.5 text-title">
      <span className="flex text-aqua">
        <Icon src={icon} />
      </span>
      {children}
    </h2>
  );
}

const swatches = [
  ["Aqua Splash", "aqua"],
  ["Background", "canvas"],
  ["Surface", "surface"],
  ["Elevated", "raised"],
  ["Primary text", "ink"],
  ["Secondary", "muted"],
  ["Button ink", "on-aqua"],
] as const;

function Palette() {
  const [feedback, setFeedback] = useState("");
  async function copyColour(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(`Copied ${value}`);
    } catch {
      setFeedback(`Copy unavailable. Hex value ${value}`);
    }
  }
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Title icon={palette}>Colour palette</Title>
        <p role="status" className="text-label text-muted">
          {feedback || "Tap to copy hex"}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 @min-[17rem]:grid-cols-2 @min-[33rem]:grid-cols-3 @min-[59rem]:grid-cols-7">
        {swatches.map(([name, token]) => {
          const value = hex(token);
          const copied = feedback === `Copied ${value}`;
          return (
            <button
              type="button"
              key={token}
              onClick={() => copyColour(value)}
              aria-label={`Copy ${name} ${value}`}
              className="group flex flex-col rounded-control border border-divider bg-surface text-left transition-colors first:col-span-full hover:border-aqua active:bg-selected @min-[59rem]:first:col-span-1"
            >
              <span
                className="h-10 w-full rounded-t-[inherit] sm:h-20"
                style={{ backgroundColor: value }}
              />
              <span className="flex w-full grow flex-col justify-between gap-0.5 border-t border-divider px-3 py-2 sm:gap-1.5 sm:py-3">
                <span className="text-body font-medium">{name}</span>
                <span className="flex flex-wrap items-center justify-between gap-1 font-mono text-label text-muted group-hover:text-aqua">
                  {value}
                  <Icon src={copied ? check : copy} size={16} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const specimens = [
  ["Upper body", "font-display text-screen font-extrabold tracking-tight", "Manrope · 26"],
  ["Incline DB press", "font-display text-title font-bold", "Manrope · 18"],
  ["3 sets × 10 reps", "text-body", "Roboto · 15"],
  ["Last session", "text-label text-muted", "Roboto · 13"],
] as const;

function Typography({ pounds }: { pounds: boolean }) {
  return (
    <section className="rounded-card bg-surface p-[min(5vw,1.25rem)] @min-[36rem]:p-6">
      <Title icon={type}>Typography</Title>
      <div className="mt-5 divide-y divide-divider">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <p
            aria-live="polite"
            aria-atomic="true"
            className="font-display text-value font-extrabold tracking-tight tabular-nums"
          >
            {pounds ? "181.9" : "82.5"} <span className="text-aqua">{pounds ? "lb" : "kg"}</span>
          </p>
          <span className="text-label text-muted">Manrope · 28–36</span>
        </div>
        {specimens.map(([text, style, label]) => (
          <div
            key={text}
            className="flex flex-wrap items-center justify-between gap-2 py-3 last:pb-0"
          >
            <span className={style}>{text}</span>
            <span className="text-label text-muted">{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Controls({ pounds, onChange }: { pounds: boolean; onChange: (next: boolean) => void }) {
  const [completed, setCompleted] = useState(false);
  return (
    <section className="flex flex-col gap-5 rounded-card bg-surface p-[min(5vw,1.25rem)] @min-[36rem]:p-6">
      <Title icon={tune}>Controls</Title>
      <Segments
        label="Weight unit"
        options={["kg", "lb"]}
        value={pounds ? "lb" : "kg"}
        onChange={(unit) => onChange(unit === "lb")}
      />
      <div className="grid gap-3">
        <Button aria-pressed={completed} onClick={() => setCompleted(!completed)}>
          <Icon src={completed ? success : check} size={21} />
          Complete
        </Button>
        <div className="flex flex-wrap gap-3">
          <Button
            className="flex-auto"
            variant="outline"
            onClick={() => {
              setCompleted(false);
              onChange(false);
            }}
          >
            <Icon src={reset} size={20} />
            Reset
          </Button>
          <Button className="flex-auto" disabled>
            Disabled
          </Button>
        </div>
      </div>
    </section>
  );
}

const states = [
  ["Success", "success", success],
  ["Warning", "warning", warning],
  ["Error", "error", error],
  ["Info", "info", info],
] as const;

function Feedback() {
  return (
    <section className="rounded-card bg-surface p-[min(5vw,1.25rem)] @min-[36rem]:p-6">
      <Title icon={info}>Feedback</Title>
      <ul className="mt-5 grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,7.25rem),1fr))] @min-[22rem]:grid-cols-2">
        {states.map(([name, token, symbol]) => (
          <li
            key={token}
            className="flex items-center gap-2 rounded-control px-2 py-3 sm:gap-3 sm:p-3"
            style={{ color: hex(token), backgroundColor: `${hex(token)}12` }}
          >
            <Icon src={symbol} />
            <div>
              <p className="font-semibold">{name}</p>
              <p className="font-mono text-label">{hex(token)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Scale() {
  return (
    <section className="rounded-card bg-surface p-[min(5vw,1.25rem)] @min-[36rem]:p-6">
      <Title icon={category}>Sizing</Title>
      <div className="mt-5 grid gap-4">
        {(
          [
            ["Icon size", [16, 20, 24, 32]],
            ["Corner radius", [14, 20, 24]],
            ["Spacing", [4, 8, 12, 16, 24, 32]],
          ] as const
        ).map(([name, sizes]) => (
          <div key={name} className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-body font-medium">{name}</span>
            <div className="flex flex-wrap items-end gap-3 sm:gap-5">
              {sizes.map((size) => (
                <span key={size} className="grid justify-items-center gap-1 text-label text-muted">
                  <span className="flex h-8 items-end text-aqua">
                    {name === "Icon size" ? (
                      <Icon src={fitness} size={size} />
                    ) : name === "Spacing" ? (
                      <span className="h-3 bg-aqua" style={{ width: size }} />
                    ) : (
                      <span
                        className="h-8 w-10 border-t-2 border-l-2 border-aqua bg-selected"
                        style={{ borderTopLeftRadius: size }}
                      />
                    )}
                  </span>
                  {size}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function StylePreview() {
  const [pounds, setPounds] = useState(false);
  return (
    <div className="safe-frame @container mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-5">
        <span className="flex text-[1.375rem]">
          <Wordmark />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1.5 text-label font-medium text-muted">
          <Icon src={code} size={18} />
          Development
        </span>
      </header>
      <main>
        <div className="flex min-h-32 items-center justify-between gap-2 sm:min-h-44">
          <div className="max-w-full shrink-0 space-y-2 py-7">
            <h1 tabIndex={-1} className="text-[clamp(2rem,1.5rem+2vw,3rem)] tracking-[-0.045em]">
              Style preview
            </h1>
            <p className="flex flex-wrap items-center gap-2.5 text-body text-muted">
              <span className="font-medium text-aqua">Aqua Splash</span>
              <span aria-hidden="true">/</span>Dark theme
            </p>
          </div>
          <img alt="" src={wave} className="min-w-0 flex-1 max-w-[65%] h-[18vw] max-h-40" />
        </div>
        <Palette />
        <div className="mt-6 grid gap-4 @min-[42rem]:grid-cols-2 sm:gap-5">
          <Typography pounds={pounds} />
          <Controls pounds={pounds} onChange={setPounds} />
          <Feedback />
          <Scale />
        </div>
        <Link
          className="mt-6 inline-flex min-h-touch items-center text-aqua underline"
          to="/dev/components"
        >
          Back to components
        </Link>
      </main>
    </div>
  );
}
