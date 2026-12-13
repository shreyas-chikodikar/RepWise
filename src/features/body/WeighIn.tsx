import { useRef, useState } from "react";
import { storageHelp } from "../../application/storage";
import type { Measurement, Version } from "../../data/database";
import { repository, StaleData } from "../../data/repository";
import { parseKg, readingDate, validDay } from "../../domain/body";
import { localDay } from "../../domain/dates";
import { Button } from "../../shared/Actions";
import { Field } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";
import { useToday } from "../../shared/useToday";

interface Props {
  version: Version;
  weights: Measurement[];
  editing?: Measurement;
  onClose: (savedDay?: string) => void;
}

export function useWeighIn(version: Version, weights: Measurement[]) {
  const [editor, setEditor] = useState<Props>();
  const [saved, setSaved] = useState<string>();
  function open(editing?: Measurement) {
    // Hold the opened snapshot through live updates from other tabs.
    setSaved(undefined);
    setEditor({
      version,
      weights,
      editing,
      onClose(day) {
        setEditor(undefined);
        setSaved(day);
      },
    });
  }
  return {
    open,
    editor: editor && <WeighIn {...editor} />,
    status: (
      <p role="status" className="my-2 text-label text-success empty:hidden">
        {saved && `Weigh-in saved for ${readingDate(saved)}.`}
      </p>
    ),
  };
}

function WeighIn({ version, weights, editing, onClose }: Props) {
  const today = localDay(useToday());
  const [day, setDay] = useState(editing?.day ?? today);
  const find = (date: string) => weights.find((w) => w.day === date);
  const existing = find(day);
  const original = editing ?? existing;
  const conflict = editing && existing && existing.day !== editing.day;
  const [value, setValue] = useState(String(original?.kg ?? ""));
  const [note, setNote] = useState(original?.note ?? "");
  const [error, setError] = useState<{ message: string; stale: boolean }>();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const kg = parseKg(value);
  const valid = validDay(day, today);
  const disabled = saving || error?.stale || !valid || !kg || conflict;

  function select(date: string) {
    const row = find(date);
    if (!editing && (row || existing)) {
      setValue(String(row?.kg ?? ""));
      setNote(row?.note ?? "");
    }
    setDay(date);
  }

  async function save() {
    if (busy.current || disabled || !kg) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await repository.saveMeasurement(version, { day, kg, note }, original);
      onClose(day);
    } catch (reason) {
      setError({
        stale: reason instanceof StaleData,
        message:
          reason instanceof StaleData
            ? staleMessage
            : `Couldn’t save this weigh-in. ${storageHelp(reason)}`,
      });
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <Overlay
      sheet
      title={original ? "Correct weigh-in" : "Log body weight"}
      onDismiss={() => {
        if (!busy.current) onClose();
      }}
    >
      <form
        className="grid grid-cols-1 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field
          type="date"
          label="Date"
          className="min-w-0"
          required
          max={today}
          value={day}
          disabled={saving}
          onChange={(e) => select(e.target.value)}
          error={
            conflict
              ? "Another weigh-in already uses this date."
              : day && !valid
                ? "Choose today or an earlier date."
                : undefined
          }
        />
        {original && (
          <p role="status" className="text-label text-aqua">
            {editing
              ? `Editing the reading from ${readingDate(editing.day)}.`
              : "This date already has a weigh-in. Save a correction or choose another date."}
          </p>
        )}
        <Field
          label="Morning weight (kg)"
          inputMode="decimal"
          required
          value={value}
          disabled={saving}
          onChange={(e) => setValue(e.target.value)}
          placeholder="0.0"
          error={
            value && !kg ? "Enter a positive weight with up to three decimal places." : undefined
          }
        />
        <label className="grid min-w-0 gap-2 font-medium">
          Note (optional)
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={saving}
            className="min-w-0 rounded-control border border-outline bg-canvas px-3 py-2 font-normal"
          />
        </label>
        {error && (
          <p role="alert" className="text-error">
            {error.message}
          </p>
        )}
        <Button type="submit" disabled={disabled}>
          {saving ? "Saving…" : original ? "Save correction" : "Save weigh-in"}
        </Button>
      </form>
    </Overlay>
  );
}
const staleMessage = "Local data changed. Close and reopen this form to check the latest reading.";
