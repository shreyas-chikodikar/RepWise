import "./preview.css";
import add from "@material-symbols/svg-400/rounded/add.svg";
import back from "@material-symbols/svg-400/rounded/arrow_back.svg";
import category from "@material-symbols/svg-400/rounded/category.svg";
import notification from "@material-symbols/svg-400/rounded/notifications.svg";
import palette from "@material-symbols/svg-400/rounded/palette.svg";
import remove from "@material-symbols/svg-400/rounded/remove.svg";
import reset from "@material-symbols/svg-400/rounded/restart_alt.svg";
import textFields from "@material-symbols/svg-400/rounded/text_fields.svg";
import touch from "@material-symbols/svg-400/rounded/touch_app.svg";
import tune from "@material-symbols/svg-400/rounded/tune.svg";
import { type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { Wordmark } from "../app/Shell";
import { Button, Card, Icon, IconButton, iconAction } from "../shared/Actions";
import { EmptyState, ErrorState, LoadingState, Progress, Toast } from "../shared/Feedback";
import { Chip, Choice, Field, Segments } from "../shared/Fields";
import { ConfirmDialog, Overlay } from "../shared/Overlay";

function Panel({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <Card className="space-y-5">
      <h2 className="flex items-center gap-2 text-title">
        <span className="flex text-aqua">
          <Icon src={icon} />
        </span>
        {title}
      </h2>
      {children}
    </Card>
  );
}

function Inputs({ notify }: { notify: (message: string) => void }) {
  const [name, setName] = useState("");
  const [count, setCount] = useState("8");
  const [checked, setChecked] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const countRef = useRef<HTMLInputElement>(null);
  const nameError = name.trim() ? undefined : "Enter a name.";
  const countError =
    Number.isInteger(Number(count)) && Number(count) >= 1 && Number(count) <= 20
      ? undefined
      : "Enter a whole number from 1 to 20.";
  return (
    <Panel icon={textFields} title="Inputs">
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setChecked(true);
          if (nameError) nameRef.current?.focus();
          else if (countError) countRef.current?.focus();
          else notify("Both sample fields are valid.");
        }}
      >
        <Field
          ref={nameRef}
          label="Name"
          placeholder="Sample name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={checked ? nameError : undefined}
        />
        <Field
          ref={countRef}
          type="number"
          inputMode="numeric"
          min={1}
          max={20}
          step={1}
          required
          label="Count"
          hint="Whole numbers from 1 to 20"
          value={count}
          onChange={(e) => setCount(e.target.value)}
          error={checked ? countError : undefined}
        />
        <Button type="submit" variant="secondary">
          Check fields
        </Button>
      </form>
    </Panel>
  );
}

function Selection() {
  const [unit, setUnit] = useState<"kg" | "lb">("kg");
  const [tags, setTags] = useState(["Upper"]);
  return (
    <Panel title="Selection" icon={tune}>
      <Segments
        label="Weight unit"
        options={["kg", "lb"] as const}
        value={unit}
        onChange={setUnit}
      />
      <fieldset>
        <legend className="mb-2 font-medium">Filter chips</legend>
        <div className="flex flex-wrap gap-2">
          {["Upper", "Lower", "Core"].map((tag) => (
            <Chip
              label={tag}
              key={tag}
              selected={tags.includes(tag)}
              onChange={(active) =>
                setTags((current) =>
                  active ? [...current, tag] : current.filter((t) => t !== tag),
                )
              }
            />
          ))}
        </div>
      </fieldset>
      <div className="divide-y divide-divider">
        <Choice label="Include a note" />
        <Choice label="Show details" kind="switch" defaultChecked />
      </div>
    </Panel>
  );
}

const modes = ["Empty", "Loading", "Error"] as const;
function Feedback() {
  const [mode, setMode] = useState<(typeof modes)[number]>("Empty");
  const [progress, setProgress] = useState(60);
  return (
    <Panel title="Feedback" icon={category}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <IconButton
          icon={remove}
          label="Decrease progress"
          disabled={progress === 0}
          onClick={() => setProgress(progress - 10)}
        />
        <div className="order-first min-w-0 basis-full @min-[17rem]:order-none @min-[17rem]:grow @min-[17rem]:basis-0">
          <Progress label="Progress" value={progress} />
        </div>
        <IconButton
          icon={add}
          label="Increase progress"
          disabled={progress === 100}
          onClick={() => setProgress(progress + 10)}
        />
      </div>
      <Segments label="Preview state" options={modes} value={mode} onChange={setMode} />
      <Card elevated>
        {mode === "Empty" && <EmptyState title="No items" description="Items will appear here." />}
        {mode === "Loading" && <LoadingState label="Loading items…" />}
        {mode === "Error" && (
          <ErrorState
            title="Unable to load"
            description="This example shows an error with a recovery action."
            action={
              <Button variant="outline" onClick={() => setMode("Empty")}>
                Clear error
              </Button>
            }
          />
        )}
      </Card>
    </Panel>
  );
}

export default function ComponentPreview() {
  const [overlay, setOverlay] = useState<"sheet" | "confirm" | null>(null);
  const [message, notify] = useState("");
  const [sampleKey, resetSamples] = useState(0);
  const [size, setSize] = useState("Medium");
  const dismiss = () => setOverlay(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  function showMessage(text: string) {
    if (document.activeElement instanceof HTMLElement) returnFocus.current = document.activeElement;
    notify(text);
  }
  return (
    <div className="safe-frame @container mx-auto max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-4">
        <div className="flex items-center gap-2">
          <Link to="/" aria-label="Back to Home" className={iconAction}>
            <Icon src={back} />
          </Link>
          <span className="flex text-[1.375rem]">
            <Wordmark />
          </span>
        </div>
        <Link
          to="/dev/styles"
          aria-label="Style preview"
          className="inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-full bg-selected @min-[21rem]:px-4 font-medium text-aqua hover:bg-raised"
        >
          <Icon src={palette} size={20} />
          <span className="@max-[21rem]:sr-only">Style preview</span>
        </Link>
      </header>
      <main className="pb-24">
        <h1
          tabIndex={-1}
          className="mt-8 text-[1.375rem] @min-[14rem]:text-screen @min-[36rem]:text-value"
        >
          Component preview
        </h1>
        <p className="mt-2 mb-6 text-muted">
          Try the controls. Sample values reset when you leave this page.
        </p>
        <div className="grid gap-4 @min-[42rem]:grid-cols-2 sm:gap-5">
          <Panel title="Actions" icon={touch}>
            <div className="grid gap-3">
              <Button onClick={() => setOverlay("sheet")}>
                <Icon src={tune} size={20} />
                Open sheet
              </Button>
              <Button
                variant="secondary"
                onClick={() => showMessage("This is a sample notification.")}
              >
                Show toast
              </Button>
              <Button ref={resetButton} variant="outline" onClick={() => setOverlay("confirm")}>
                <Icon src={reset} size={20} />
                Reset samples
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button className="grow" disabled>
                  Disabled
                </Button>
                <IconButton
                  label="Preview notification"
                  icon={notification}
                  onClick={() => showMessage("Icon button activated.")}
                />
              </div>
            </div>
            <p className="text-label text-muted">Selected size · {size}</p>
          </Panel>
          <Inputs key={`inputs-${sampleKey}`} notify={showMessage} />
          <Selection key={`selection-${sampleKey}`} />
          <Feedback key={`feedback-${sampleKey}`} />
        </div>
      </main>
      {overlay === "sheet" && (
        <Overlay title="Sample size" onDismiss={dismiss} sheet>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSize(String(new FormData(e.currentTarget).get("size")));
              dismiss();
            }}
          >
            <fieldset className="mb-5">
              <legend className="mb-2 text-muted">Choose a size for the preview.</legend>
              {["Small", "Medium", "Large"].map((option) => (
                <Choice
                  key={option}
                  label={option}
                  kind="radio"
                  name="size"
                  value={option}
                  defaultChecked={option === size}
                />
              ))}
            </fieldset>
            <Button type="submit" className="w-full">
              Apply size
            </Button>
          </form>
        </Overlay>
      )}
      {overlay === "confirm" && (
        <ConfirmDialog
          title="Reset samples?"
          description="This restores all preview fields and controls to their initial values."
          confirmLabel="Reset"
          onDismiss={dismiss}
          onConfirm={() => {
            resetSamples((key) => key + 1);
            setSize("Medium");
            dismiss();
            returnFocus.current = resetButton.current;
            notify("Sample controls reset.");
          }}
        />
      )}
      <Toast
        message={message}
        onDismiss={() => {
          notify("");
          returnFocus.current?.focus();
        }}
      />
    </div>
  );
}
