import { expect, type Page } from "@playwright/test";
import type { Session } from "../src/data/database";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const origin = "http://127.0.0.1:4174";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const weight = (page: Page) => page.getByLabel("Weight (kg per DB)");
const reps = (page: Page) => page.getByRole("textbox", { name: "Reps", exact: true });
const saved = (page: Page) =>
  expect(page.getByText("Saved on this device", { exact: true })).toBeVisible();
const option = (page: Page, group: string, name: string) =>
  page
    .getByRole("group", {
      name: group === "Reps in reserve (RIR)" ? /^Reps in reserve \(RIR\)/ : group,
      exact: true,
    })
    .locator("label")
    .filter({ hasText: new RegExp(`^${name}$`) });

async function sessions(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Session[]>((resolve, reject) => {
        const db = indexedDB.open("RepWise");
        db.onerror = () => reject(db.error);
        db.onsuccess = () => {
          const read = db.result.transaction("sessions").objectStore("sessions").getAll();
          read.onsuccess = () => resolve(read.result);
          read.onerror = () => reject(read.error);
          db.result.close();
        };
      }),
  );
}
async function failWrite(page: Page) {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "control") {
        IDBObjectStore.prototype.put = put;
        throw new DOMException("No space", "QuotaExceededError");
      }
      return put.call(this, value, key);
    };
  });
}
async function repeat(page: Page, name: string) {
  await button(page, name).evaluate((el) => {
    if (!(el instanceof HTMLButtonElement)) throw new Error("Expected button");
    el.click();
    el.click();
  });
}
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test("Upper B survives offline close, failed save, double retry, Undo and a pending next set", async ({
  page,
  context,
}) => {
  await page.goto(origin);
  await page.getByRole("radio", { name: /Upper B/ }).check();
  await button(page, "Save next workout").click();
  await expect(button(page, "Start workout")).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await button(page, "Back").tap();
  await button(page, "Start workout").tap();
  await option(page, "Sleep", "Good").tap();
  await option(page, "Energy", "Low").tap();
  await option(page, "Soreness", "Mild").tap();
  await button(page, "Back").tap();
  await button(page, "Chest").tap();
  await saved(page);
  await screenshot(page, "check-in");
  await page.reload();
  await expect(button(page, "Chest")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("radio", { name: "Good" })).toBeChecked();
  await button(page, "Continue").tap();
  await expect(page.getByText(/3 × 8–12 reps · Target RIR 2/)).toBeVisible();
  await expect(page.getByText(/No matching set yet/)).toBeVisible();
  await expect(page.getByText(/plan minimum/)).toBeVisible();
  await expect(weight(page)).toHaveValue("");
  await weight(page).fill("20");
  await reps(page).fill("10");
  await option(page, "Reps in reserve (RIR)", "2").tap();
  await saved(page);
  await screenshot(page, "upper-b");
  const url = page.url();
  await failWrite(page);
  await repeat(page, "Complete set");
  await expect(page.getByRole("alert")).toContainText("Storage is full");
  await expect(weight(page)).toHaveValue("20");
  await expect(reps(page)).toHaveValue("10");
  expect((await sessions(page))[0]).toMatchObject({
    completedWorkingSets: 0,
    log: { sets: [], unfinished: { 0: { weight: "20", amount: "10", rir: "2" } } },
  });
  await repeat(page, "Retry");
  await expect(page.getByText("Set 2 of 3")).toBeVisible();
  await expect(page.getByText(/Set 1 saved/)).toBeVisible();
  await expect(weight(page)).toHaveValue("");
  await expect(page.getByText(/Suggested.*last set/)).toContainText("20 kg × 10 reps");
  await weight(page).fill("17,");
  await saved(page);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(origin);
  await expect(reopened.getByText("1 of 20 sets completed")).toBeVisible();
  await button(reopened, "Resume workout").tap();
  await expect(reopened).toHaveURL(url);
  await expect(reopened.getByText("Set 2 of 3")).toBeVisible();
  await expect(reopened.getByText(/Sleep · Good/)).toContainText("Back, Chest");
  await expect(weight(reopened)).toHaveValue("17,");
  await expect(reps(reopened)).toHaveValue("");
  const records = await sessions(reopened);
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    id: url.split("/").at(-1),
    status: "draft",
    completedWorkingSets: 1,
    currentRowId: "ub-chest",
    log: { sets: [{ exerciseId: "incline-db-press", number: 1, kg: 20, amount: 10, rir: "2" }] },
  });
  await screenshot(reopened, "set-saved");
  await checkAccessibility(reopened);
  await button(reopened, "Undo").tap();
  await expect(reopened.getByText("0 of 20 sets completed")).toBeVisible();
  await expect(weight(reopened)).toHaveValue("20");
  await expect(reps(reopened)).toHaveValue("10");
  await expect(reopened.getByRole("radio", { name: "2", exact: true })).toBeChecked();
  await reps(reopened).fill("11");
  await repeat(reopened, "Complete set");
  await expect(reopened.getByText("Set 2 of 3")).toBeVisible();
  await expect(weight(reopened)).toHaveValue("17,");
  expect((await sessions(reopened))[0]?.log?.sets).toMatchObject([{ number: 1, amount: 11 }]);
});

test("skip, keyboard validation, failed input retry and advancing to the next exercise", async ({
  page,
}) => {
  await page.goto(`${origin}/train/preview/upper-b`);
  await button(page, "Start workout").click();
  await button(page, "Skip check-in").press("Enter");
  await button(page, "Complete set").press("Enter");
  await expect(weight(page)).toBeFocused();
  await expect(page.getByRole("alert")).toHaveCount(3);
  await checkAccessibility(page);
  await failWrite(page);
  await weight(page).fill("20,5");
  await expect(page.getByRole("alert").filter({ hasText: "Storage is full" })).toBeVisible();
  await button(page, "Retry").press("Enter");
  await saved(page);
  await page.reload();
  await expect(weight(page)).toHaveValue("20,5");
  await weight(page).press("Tab");
  await expect(reps(page)).toBeFocused();
  await reps(page).fill("9");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "0", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Unsure" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(button(page, "Complete set")).toBeFocused();
  await page.keyboard.press("Enter");
  for (const [index, rir] of ["4", "5+"].entries()) {
    await expect(page.getByText(`Set ${index + 2} of 3`)).toBeVisible();
    await weight(page).fill("20");
    await reps(page).fill("8");
    await page.getByRole("radio", { name: rir, exact: true }).press("Space");
    await button(page, "Complete set").click();
  }
  await expect(page.getByText("Exercise 2 of 9")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Set 1 of 3")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Dedicated lat pulldown" }),
  ).toBeVisible();
  expect((await sessions(page))[0]).toMatchObject({
    currentRowId: "ub-pull",
    completedWorkingSets: 3,
    log: { phase: "skipped", sets: [{ rir: "Unsure", kg: 20.5 }, { rir: "4" }, { rir: "5+" }] },
  });
  await button(page, "Undo").click();
  await expect(page.getByText("Set 3 of 3")).toBeVisible();
  await expect(page.getByRole("radio", { name: "5+" })).toBeChecked();
});

test("a matching prior set informs suggestions without filling the actual entry", async ({
  page,
}) => {
  await page.goto(`${origin}/train/preview/upper-b`);
  await button(page, "Start workout").click();
  await button(page, "Skip check-in").click();
  await expect(weight(page)).toBeVisible();
  const [draft] = await sessions(page);
  if (!draft?.log) throw new Error("Missing draft");
  const earlier: Session = {
    ...draft,
    id: "fixture",
    day: "2026-12-11",
    status: "partial",
    completedWorkingSets: 1,
    log: {
      ...draft.log,
      sets: [
        {
          rowId: "ub-chest",
          exerciseId: "incline-db-press",
          number: 1,
          unit: "reps",
          kg: 12.5,
          amount: 11,
          rir: "4",
          savedAt: "2026-12-11T11:00:00Z",
        },
      ],
    },
  };
  await page.evaluate(
    (record) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("RepWise");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const tx = request.result.transaction("sessions", "readwrite");
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
          tx.objectStore("sessions").add(record);
          request.result.close();
        };
      }),
    earlier,
  );
  await page.reload();
  await expect(page.getByText(/Previous workout · 12.5 kg × 11 reps · RIR 4/)).toBeVisible();
  await expect(page.getByText(/Suggested · 12.5 kg × 11 reps/)).toBeVisible();
  await expect(weight(page)).toHaveValue("");
  await expect(reps(page)).toHaveValue("");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await button(page, "Use suggested values").tap();
  await expect(weight(page)).toHaveValue("12.5");
  await expect(reps(page)).toHaveValue("11");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await saved(page);
  await weight(page).clear();
  await reps(page).clear();
  await weight(page).pressSequentially("17.25");
  await reps(page).pressSequentially("12");
  await page.getByRole("radio", { name: "1", exact: true }).press("Space");
  await button(page, "Complete set").press("Enter");
  await expect(page.getByText("Set 2 of 3")).toBeVisible();
  await expect(page.getByText(/No matching set yet/)).toBeVisible();
  expect((await sessions(page)).find((record) => record.id === draft.id)?.log?.sets).toMatchObject([
    { kg: 17.25, amount: 12, rir: "1" },
  ]);
});

test("check-in and set controls fit narrow, landscape, desktop and enlarged text layouts", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/train/preview/upper-b");
  await button(page, "Start workout").click();
  await option(page, "Soreness", "High").click();
  for (const stage of ["check-in", "logging"]) {
    if (stage === "logging") {
      await button(page, "Skip check-in").click();
      await expect(button(page, "Complete set")).toBeVisible();
      expect(
        await page
          .getByRole("radio")
          .evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value)),
      ).toEqual(["0", "1", "2", "3", "4", "5+", "Unsure"]);
    }
    for (const width of [360, 390, 430, 768, 844, 1440, 320]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
      await checkWidth(page);
      expect(
        await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      if (width === 320) await checkAccessibility(page);
      if (width === 360 || width === 1440) await screenshot(page, `${stage}-${width}`);
    }
    const zoom = await page.addStyleTag({ content: "html { font-size:200% }" });
    await checkWidth(page);
    expect(
      await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await checkAccessibility(page);
    await zoom.evaluate((el) => (el as HTMLElement).remove());
  }
});

async function startLogging(page: Page, template = "upper-b") {
  await page.goto(`${origin}/train/preview/${template}`);
  await button(page, "Start workout").click();
  await button(page, "Skip check-in").click();
  await expect(button(page, "Complete set")).toBeVisible();
}
async function options(page: Page, action: string) {
  await button(page, "Exercise options").tap();
  await page.getByRole("dialog").getByRole("button", { name: action }).tap();
  await saved(page);
}
async function finish(page: Page) {
  await option(page, "Reps in reserve (RIR)", "2").tap();
  await button(page, "Complete set").tap();
  await saved(page);
}

test("offline focus mode persists edits and a partial swap preserves two actual sets", async ({
  page,
  context,
}) => {
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await startLogging(page);
  await weight(page).fill("20,");
  await reps(page).fill("10");
  await button(page, "Focus mode").press("Enter");
  await expect(button(page, "Exit focus")).toBeVisible();
  await expect(page.getByText("Today’s plan")).toHaveCount(0);
  await expect(weight(page)).toHaveValue("20,");
  await weight(page).fill("20");
  await option(page, "Reps in reserve (RIR)", "2").tap();
  await saved(page);
  await page.reload();
  await expect(weight(page)).toHaveValue("20");
  await expect(reps(page)).toHaveValue("10");
  await expect(page.getByRole("radio", { name: "2", exact: true })).toBeChecked();
  await screenshot(page, "focus");
  await checkAccessibility(page);
  await button(page, "Exit focus").tap();
  await button(page, "Complete set").tap();
  await expect(page.getByText("Set 2 of 3")).toBeVisible();
  await weight(page).fill("18");
  await reps(page).fill("9");
  await finish(page);
  await expect(page.getByText("Set 3 of 3")).toBeVisible();
  await weight(page).fill("17,");
  await saved(page);
  const before = (await sessions(page))[0];
  await button(page, "Exercise options").tap();
  await screenshot(page, "swap", false);
  await checkAccessibility(page);
  await failWrite(page);
  await page.getByRole("button", { name: /Swap to Machine chest press/ }).tap();
  await expect(page.getByRole("alert")).toContainText("Storage is full");
  await expect(weight(page)).toHaveValue("17,");
  await repeat(page, "Retry");
  const machine = page.getByRole("textbox", { name: "Weight (kg)", exact: true });
  await expect(machine).toHaveValue("");
  await options(page, "Swap to Incline DB press");
  await expect(weight(page)).toHaveValue("17,");
  await options(page, "Swap to Machine chest press");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Machine chest press", level: 2 })).toBeVisible();
  await expect(page.getByText("2 of 20 sets completed")).toBeVisible();
  await expect(page.getByText("Set 3 of 3")).toBeVisible();
  await expect(page.getByText(/plan minimum/)).toBeVisible();
  await machine.fill("40");
  await reps(page).fill("11");
  await finish(page);
  await expect(page.getByText("Exercise 2 of 9")).toBeVisible();
  const [after] = await sessions(page);
  expect(after?.id).toBe(before?.id);
  expect(after?.snapshot).toEqual(before?.snapshot);
  expect(after?.log?.sets.slice(0, 2)).toEqual(before?.log?.sets);
  expect(after?.log?.sets).toHaveLength(3);
  expect(after?.log?.sets[2]).toMatchObject({
    number: 3,
    exerciseId: "machine-chest-press",
    kg: 40,
  });
  await expect(page.getByRole("listitem").first()).toContainText("Set 2 · Incline DB press");
  await expect(page.getByRole("listitem").first()).toContainText("Set 3 · Machine chest press");
  await button(page, "Edit Set 1 of Incline DB press").tap();
  await expect(weight(page)).toHaveValue("20");
  await button(page, "Complete set").tap();
  await expect(page.getByText("Exercise 2 of 9")).toBeVisible();
});

test("warm-up, added work, session ordering, jumps and reversible skips keep the correct input", async ({
  page,
}) => {
  await startLogging(page);
  await weight(page).fill("20");
  await options(page, "Add warm-up");
  await expect(weight(page)).toHaveValue("");
  await weight(page).fill("10");
  await reps(page).fill("8");
  await button(page, "Save warm-up").click();
  await expect(page.getByText(/Warm-up 1 saved/)).toBeVisible();
  await expect(page.getByText("0 of 20 sets completed")).toBeVisible();
  await expect(weight(page)).toHaveValue("20");
  await options(page, "Add extra set");
  await expect(page.getByText("Set 1 of 4")).toBeVisible();
  await expect(page.getByText("0 of 21 sets completed")).toBeVisible();
  await button(page, "Reorder").press("Enter");
  await button(page, "Move Dedicated lat pulldown up").press("Enter");
  await expect(page.getByRole("listitem").first()).toContainText("Dedicated lat pulldown");
  await button(page, "Done reordering").click();
  await button(page, "Go to Dedicated lat pulldown").tap();
  await expect(page.getByText("Exercise 1 of 9")).toBeVisible();
  await reps(page).fill("7");
  await options(page, "Skip remaining work");
  await expect(weight(page)).toHaveValue("20");
  await page.reload();
  await expect(page.getByText(/3 sets skipped/)).toBeVisible();
  await button(page, "Restore Dedicated lat pulldown").tap();
  await expect(reps(page)).toHaveValue("7");
  await page.getByRole("combobox", { name: "Load type" }).selectOption("assisted");
  await page.getByLabel("Assistance (kg)").fill("12,5");
  await finish(page);
  await expect(page.getByText("1 of 21 sets completed")).toBeVisible();
  expect((await sessions(page))[0]?.log?.sets).toMatchObject([
    { warmup: true, kg: 10 },
    { kg: 0, assistanceKg: 12.5, amount: 7 },
  ]);
  await button(page, "Undo").tap();
  await expect(page.getByLabel("Assistance (kg)")).toHaveValue("12.5");
  await options(page, "Remove reopened entry");
  await button(page, "Remove entry").click();
  await expect(reps(page)).toHaveValue("");
  await expect(page.getByText("0 of 21 sets completed")).toBeVisible();
});

test("per-leg reps need both sides and count once with a per-hand load", async ({ page }) => {
  await startLogging(page, "lower-a");
  await button(page, "Go to Supported split squat").click();
  await page.getByRole("combobox", { name: "Load type" }).selectOption("per hand");
  await page.getByLabel("Weight (kg per hand)").fill("7.5");
  await page.getByLabel("Reps · left").fill("10");
  await option(page, "Reps in reserve (RIR)", "2").tap();
  await button(page, "Complete set").click();
  await expect(page.getByLabel("Reps · right")).toBeFocused();
  await page.getByLabel("Reps · right").fill("9");
  await saved(page);
  await page.reload();
  await expect(page.getByLabel("Reps · right")).toHaveValue("9");
  await button(page, "Complete set").click();
  await expect(page.getByText("1 of 15 sets completed")).toBeVisible();
  expect((await sessions(page))[0]?.log?.sets).toMatchObject([
    { amount: 10, right: 9, kg: 7.5, load: "per hand", unit: "reps-per-leg" },
  ]);
});

test("manual hold seconds, focus and exercise controls reflow with enlarged text", async ({
  page,
}) => {
  await startLogging(page);
  await button(page, "Go to Side plank").tap();
  await page.getByLabel("Weight (kg)").fill("0");
  await page.getByLabel("Seconds · left").fill("35");
  await page.getByLabel("Seconds · right").fill("30");
  await saved(page);
  await screenshot(page, "hold");
  await finish(page);
  await expect(page.getByText("Set 2 of 2")).toBeVisible();
  await expect(page.getByText(/Suggested · 0 kg × L 35/)).toBeVisible();
  await button(page, "Focus mode").click();
  await expect(button(page, "Exit focus")).toBeVisible();
  for (const width of [320, 360, 390, 430, 844, 1440]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
    await checkWidth(page);
    expect(
      await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await checkAccessibility(page);
  const checkContent = async () => {
    const main = page.getByRole("main");
    const widths = await main.evaluate((el) => ({
      overflow: el.scrollWidth - el.clientWidth,
      controls: Array.from(el.querySelectorAll("button,input,select,label"))
        .filter((child) => child.getBoundingClientRect().right > el.clientWidth + 1)
        .map((child) => child.textContent?.slice(0, 35)),
    }));
    expect(widths.overflow, JSON.stringify(widths.controls)).toBeLessThanOrEqual(1);
  };
  await checkContent();
  await button(page, "Exit focus").click();
  await button(page, "Reorder").click();
  await checkContent();
  await checkAccessibility(page);
  expect(
    await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await button(page, "Exercise options").press("Enter");
  await checkAccessibility(page);
  const dialog = page.getByRole("dialog");
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press("Escape");
  await expect(button(page, "Exercise options")).toBeFocused();
});

test("final review saves all 20 Upper B sets offline once after a failed commit and reload", async ({
  page,
  context,
}) => {
  test.setTimeout(180000);
  await page.goto(origin);
  await page.getByRole("radio", { name: /Upper B/ }).check();
  await button(page, "Save next workout").click();
  await expect(button(page, "Start workout")).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await button(page, "Back").tap();
  await button(page, "Start workout").tap();
  await button(page, "Skip check-in").tap();
  for (let i = 0; i < 20; i++) {
    await expect(page.getByText(`${i} of 20 sets completed`)).toBeVisible();
    await page.getByRole("textbox", { name: /^Weight/ }).fill(i < 18 ? "20" : "0");
    if (i < 18) await reps(page).fill("10");
    else {
      await page.getByLabel("Seconds · left").fill("35");
      await page.getByLabel("Seconds · right").fill("30");
    }
    await finish(page);
  }
  await expect(page.getByText("All planned sets logged")).toBeVisible();
  await button(page, "Review workout").tap();
  await expect(page.getByText("20 of 20 working sets")).toBeVisible();
  await expect(page.getByText("Saving advances your rotation to Lower B.")).toBeVisible();
  const note = page.getByLabel("Workout note (optional)");
  await note.fill("Offline test session");
  await expect(page.getByText("Draft saved on this device")).toBeVisible();
  await button(page, "Back to workout").tap();
  await expect(page.getByText("20 of 20 sets completed")).toBeVisible();
  await button(page, "Leave and resume later").tap();
  await expect(page.getByText(/0 of 3 workouts/)).toBeVisible();
  await button(page, "Resume workout").tap();
  await button(page, "Review workout").tap();
  await expect(note).toHaveValue("Offline test session");
  await page.reload();
  await expect(note).toHaveValue("Offline test session");
  await checkAccessibility(page);
  await screenshot(page, "review-complete");
  const reviewUrl = page.url();
  await failWrite(page);
  await repeat(page, "Save workout");
  await expect(page.getByRole("alert")).toContainText("Storage is full");
  expect((await sessions(page))[0]).toMatchObject({ status: "draft", completedWorkingSets: 20 });
  await expect(note).toHaveValue("Offline test session");
  await repeat(page, "Retry save");
  await expect(button(page, "Lower B, change next workout")).toBeVisible();
  await expect(button(page, "Resume workout")).toHaveCount(0);
  await expect(page.getByText("Upper B · Complete")).toBeVisible();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(origin);
  await expect(reopened.getByText("Offline test session")).toBeVisible();
  await expect(reopened.getByText(/1 of 3 workouts/)).toBeVisible();
  await expect(button(reopened, "Lower B, change next workout")).toBeVisible();
  await screenshot(reopened, "saved-upper-b");
  await checkAccessibility(reopened);
  await reopened.goto(reviewUrl);
  await expect(button(reopened, "Lower B, change next workout")).toBeVisible();
  const records = await sessions(reopened);
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    status: "complete",
    note: "Offline test session",
    nextAfterSave: "Lower B",
  });
  expect(records[0]?.log?.sets).toHaveLength(20);
  await reopened.goto(`${origin}/insights`);
  await reopened.getByRole("radio", { name: "Calendar" }).press("ArrowRight");
  await expect(reopened.getByText("Rotation in progress")).toBeVisible();
  await expect(reopened.getByText("1 / 4", { exact: true })).toBeVisible();
  await expect(reopened.getByText("20 of 20 working sets with exact RIR")).toBeVisible();
  await screenshot(reopened, "insights-rotation", false);
  await reopened.getByText("Rotation details").click();
  await expect(reopened.getByRole("link", { name: /Upper B/ })).toContainText("20 sets");
  await expect(reopened.getByRole("combobox", { name: "Training rotation" })).toHaveValue("0");
  expect(await sessions(reopened)).toEqual(records);
});

test("partial review keeps unfinished input until save, honors override and compares the next workout", async ({
  page,
}) => {
  test.setTimeout(90000);
  await startLogging(page);
  await weight(page).fill("20");
  await reps(page).fill("10");
  await finish(page);
  await weight(page).fill("17,");
  await options(page, "Skip remaining work");
  await button(page, "Review workout").press("Enter");
  await expect(
    page.getByText("2 skipped", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText(/Unfinished inputs/)).toBeVisible();
  await page.getByText("Exercises and skipped work").press("Enter");
  await expect(page.getByText("Set 1 · Incline DB press")).toBeVisible();
  await page.getByText("Exercises and skipped work").press("Enter");
  await page.getByLabel("Next workout").selectOption("Upper B");
  await expect(page.getByText("Draft saved on this device")).toBeVisible();
  await button(page, "Back to workout").press("Enter");
  await button(page, "Restore Incline DB press").click();
  await expect(weight(page)).toHaveValue("17,");
  await button(page, "Review workout").click();
  await expect(page.getByLabel("Next workout")).toHaveValue("Upper B");
  await failWrite(page);
  await page.getByLabel("Workout note (optional)").fill("Example partial");
  await expect(page.getByRole("alert")).toContainText("Storage is full");
  await button(page, "Retry draft save").press("Enter");
  await expect(page.getByText("Draft saved on this device")).toBeVisible();
  await expect(button(page, "Save partial workout")).toBeEnabled();
  await button(page, "Save partial workout").press("Enter");
  await expect(page.getByText("Upper B · Partial")).toBeVisible();
  await expect(page.getByText("Example partial")).toBeVisible();
  await expect(button(page, "Upper B, change next workout")).toBeVisible();
  await button(page, "Start workout").click();
  await button(page, "Skip check-in").click();
  await expect(page.getByText(/Previous workout · 20 kg × 10 reps/)).toBeVisible();
  await weight(page).fill("20");
  await reps(page).fill("12");
  await finish(page);
  await button(page, "Review workout").click();
  await expect(page.getByText("Best reps at 20 kg per hand")).toBeVisible();
  await expect(page.getByText("10 → 12 reps")).toBeVisible();
  await screenshot(page, "review-record");
  for (const width of [320, 360, 390, 430, 844, 1440]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
    await checkWidth(page);
    expect(
      await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await page.getByText("Exercises and skipped work").click();
  await expect(page.getByText(/Previous · 20 kg/)).toBeVisible();
  await expect(page.getByText("+2 reps", { exact: true })).toBeVisible();
  await checkAccessibility(page);
  expect(
    await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test("a final review changed in another tab must be reopened", async ({ page, context }) => {
  await startLogging(page);
  await weight(page).fill("20");
  await reps(page).fill("10");
  await finish(page);
  const url = page.url();
  await button(page, "Review workout").click();
  await expect(button(page, "Save partial workout")).toBeEnabled();
  const other = await context.newPage();
  await other.goto(url);
  await button(other, "Undo").click();
  await expect(other.getByText("0 of 20 sets completed")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("changed in another tab");
  await expect(button(page, "Save partial workout")).toHaveCount(0);
  await button(page, "Reopen workout").click();
  await expect(weight(page)).toHaveValue("20");
  await expect(button(page, "Review workout")).toHaveCount(0);
});

async function saveExample(page: Page, amount = "10") {
  await startLogging(page);
  await weight(page).fill("20");
  await reps(page).fill(amount);
  await finish(page);
  await button(page, "Review workout").click();
  await button(page, "Save partial workout").click();
  await page.getByRole("link", { name: "View workout" }).click();
  await expect(button(page, "Repeat workout")).toBeVisible();
}
const editFirst = (page: Page) => button(page, "Edit Set 1 · Incline DB press");
const backHistory = (page: Page) => page.getByRole("link", { name: "Back to History" });
async function narrow(page: Page) {
  await checkWidth(page);
  for (const region of [page.getByRole("main"), page.getByRole("dialog")]) {
    if (await region.count())
      expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
}

test("History offline correction reaches profiles, previous sets and review, and repeat survives reload", async ({
  page,
  context,
}) => {
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await saveExample(page);
  const detail = page.url();
  await page.reload();
  const before = await sessions(page);
  await editFirst(page).press("Enter");
  await reps(page).fill("0");
  await button(page, "Save correction").click();
  await expect(page.getByText(/Enter reps as a whole/)).toBeVisible();
  await reps(page).fill("11");
  await checkAccessibility(page);
  await screenshot(page, "history-edit", false);
  await failWrite(page);
  await repeat(page, "Save correction");
  await expect(page.getByRole("alert")).toContainText("Storage is full");
  expect(await sessions(page)).toEqual(before);
  await repeat(page, "Retry save");
  await expect(page.getByText("Correction saved")).toBeVisible();
  await expect(page.getByText(/20 kg × 11 reps/)).toBeVisible();
  await button(page, "Add note").click();
  await page.getByLabel("Workout note (optional)").fill("Rechecked first set");
  await button(page, "Save correction").click();
  await expect(page.getByText("Rechecked first set")).toBeVisible();
  const corrected = await sessions(page);
  expect(corrected[0]?.revision).toBe((before[0]?.revision ?? 0) + 2);
  expect(corrected[0]?.finishedAt).toBe(before[0]?.finishedAt);
  expect(corrected[0]?.log?.sets[0]?.savedAt).toBe(before[0]?.log?.sets[0]?.savedAt);
  await backHistory(page).click();
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByText("Rechecked first set")).toBeVisible();
  await expect(page.getByText(/1 of 3 workouts/)).toBeVisible();
  await page.getByRole("link", { name: "History", exact: true }).click();
  await page.getByRole("link", { name: "Exercises", exact: true }).click();
  await page.getByLabel("Search exercises").fill("Incline DB press");
  await page.getByRole("button", { name: /Incline DB press/ }).click();
  await page.getByText("Personal records").click();
  await expect(page.getByText(/Best reps at 20 kg per hand/)).toContainText("11 reps");
  await expect(page.getByText(/20 kg × 11 reps/)).toBeVisible();
  await button(page, "Close").click();
  await backHistory(page).click();
  await page.getByRole("link", { name: /Upper B/ }).click();
  await failWrite(page);
  await repeat(page, "Repeat workout");
  await expect(page.getByRole("alert")).toContainText("Storage is full");
  expect(await sessions(page)).toEqual(corrected);
  await repeat(page, "Repeat workout");
  await expect(page.getByText("0 of 20 sets completed")).toBeVisible();
  const draft = page.url();
  await page.reload();
  await button(page, "Skip check-in").click();
  await expect(page.getByText(/Previous workout · 20 kg × 11 reps/)).toBeVisible();
  await expect(reps(page)).toHaveValue("");
  await expect(weight(page)).toHaveValue("");
  await weight(page).fill("20");
  await reps(page).fill("12");
  await finish(page);
  await button(page, "Review workout").click();
  await expect(page.getByText("11 → 12 reps")).toBeVisible();
  const other = await context.newPage();
  await other.goto(detail);
  await expect(other.getByRole("link", { name: "Resume workout" })).toHaveAttribute(
    "href",
    new URL(draft).pathname,
  );
  await expect(button(other, "Repeat workout")).toHaveCount(0);
  expect(await sessions(page)).toHaveLength(2);
  expect((await sessions(page)).find((s) => s.status === "partial")).toEqual(corrected[0]);
  await editFirst(other).click();
  await reps(other).fill("13");
  await button(other, "Save correction").click();
  await expect(page.getByRole("alert")).toContainText("changed in another tab");
  await expect(page.getByText("No new records for comparable sets.")).toBeVisible();
  await button(page, "Reopen workout").click();
  await button(page, "Review workout").click();
  await button(page, "Save partial workout").click();
  await expect(page.getByText(/12 reps at 20 kg per hand · 13 previously/)).toBeVisible();
  await expect(page.getByText(/2 of 3 workouts/)).toBeVisible();
});

test("History calendar, combined filters, keyboard navigation and responsive detail", async ({
  page,
}) => {
  await page.goto(`${origin}/history`);
  await expect(page.getByText("No saved workouts yet")).toBeVisible();
  await saveExample(page);
  await backHistory(page).click();
  await screenshot(page, "history-mobile", false);
  const date = (await sessions(page))[0]?.day ?? "";
  const marker = page.getByRole("button", { name: /, 1 workout$/ });
  await marker.press("Enter");
  await expect(marker).toHaveAttribute("aria-pressed", "true");
  await button(page, "Previous month").click();
  await expect(marker).toHaveCount(0);
  await button(page, "Next month").click();
  await expect(marker).toBeVisible();
  await page.locator("summary").filter({ hasText: "Filters" }).press("Enter");
  await page.getByLabel("From", { exact: true }).fill(date);
  await page.getByLabel("To", { exact: true }).fill("2000-01-01");
  await expect(page.getByRole("alert")).toContainText("end date");
  await page.getByLabel("To", { exact: true }).fill(date);
  await page.getByRole("combobox", { name: "Exercise" }).selectOption("incline-db-press");
  const workout = page.getByRole("combobox", { name: "Workout" });
  await workout.selectOption("Lower B");
  await expect(page.getByText("No matching workouts")).toBeVisible();
  await workout.selectOption("Upper B");
  await checkAccessibility(page);
  for (const width of [320, 360, 390, 430, 844, 1440]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 900 });
    await narrow(page);
    if (width === 1440) await screenshot(page, "history-desktop", false);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html{font-size:200%}" });
  await narrow(page);
  await page.getByRole("link", { name: /Upper B/ }).press("Enter");
  await expect(page.getByRole("heading", { name: "Saved workout" })).toBeFocused();
  await narrow(page);
  await editFirst(page).click();
  await narrow(page);
  await page.keyboard.press("Escape");
  await expect(editFirst(page)).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(editFirst(page)).toBeVisible();
  await screenshot(page, "history-detail", false);
  await checkAccessibility(page);
  await backHistory(page).click();
  await expect(page.getByRole("status")).toContainText("Incline DB press");
  await button(page, "Clear filters").click();
  await expect(page.getByRole("status")).toContainText("All dates");
});

test("History rejects stale corrections across tabs", async ({ page, context }) => {
  await saveExample(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await editFirst(page).click();
  await reps(page).fill("15");
  await editFirst(other).click();
  await reps(other).fill("9");
  await button(other, "Save correction").click();
  await expect(other.getByText("Correction saved")).toBeVisible();
  await button(page, "Save correction").click();
  await expect(page.getByRole("alert")).toContainText("changed in another tab");
  await button(page, "View latest workout").click();
  await expect(page.getByText(/20 kg × 9 reps/)).toBeVisible();
  expect((await sessions(page))[0]?.log?.sets[0]?.amount).toBe(9);
});

test("Insights opens offline with no made-up history, supports keyboard views and separates partial attendance", async ({
  page,
  context,
}) => {
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await page.goto(`${origin}/insights`);
  await expect(page.getByText("No workouts in this period")).toBeVisible();
  await page.getByRole("radio", { name: "Calendar" }).press("ArrowRight");
  await expect(page.getByText("No completed template yet")).toBeVisible();
  await checkAccessibility(page);
  await saveExample(page, "9");
  await page.goto(`${origin}/insights`);
  await page.reload();
  await expect(page.getByText(/0 complete · 1 partial/)).toBeVisible();
  await page.getByLabel("Calendar period").selectOption("1");
  await page.getByText("Weekly attendance").click();
  await expect(page.getByRole("link", { name: /Upper B/ })).toBeVisible();
  await page.getByRole("radio", { name: "Calendar" }).press("ArrowRight");
  await expect(page.getByText("No completed template yet")).toBeVisible();
  await page.getByRole("radio", { name: "Rotation" }).press("ArrowLeft");
  await page.getByText("Incline DB press", { exact: true }).click();
  await expect(page.getByText(/planned sets are incomplete/)).toBeVisible();
  await expect(page.getByText("No answers")).toHaveCount(3);
  await checkAccessibility(page);
});

test("Insights uses real working sets, records and trends and refreshes after a correction in another tab", async ({
  page,
  context,
}) => {
  await saveExample(page, "9");
  await button(page, "Repeat workout").click();
  await option(page, "Sleep", "Poor").tap();
  await option(page, "Energy", "High").tap();
  await button(page, "Continue").click();
  for (const count of ["11", "10", "9"]) {
    await weight(page).fill("20");
    await reps(page).fill(count);
    await finish(page);
  }
  await expect(
    page.getByRole("heading", { name: "Dedicated lat pulldown", level: 2 }),
  ).toBeVisible();
  await page.getByLabel("Weight (kg)", { exact: true }).fill("30");
  await reps(page).fill("9");
  await option(page, "Reps in reserve (RIR)", "Unsure").tap();
  await button(page, "Complete set").click();
  await saved(page);
  await button(page, "Review workout").click();
  await button(page, "Save partial workout").click();
  await page.getByRole("link", { name: "View workout" }).click();
  const detail = page.url();
  const original = await sessions(page);
  await page.goto(`${origin}/insights`);
  await expect(page.getByText("4 of 5 working sets with exact RIR")).toBeVisible();
  const recovery = page.getByRole("heading", { name: "Recovery", exact: true }).locator("..");
  await expect(recovery.getByText("Poor", { exact: true })).toBeVisible();
  await expect(recovery.getByText("High", { exact: true })).toBeVisible();
  await expect(recovery.getByText("Answered in 1 of 2 workouts")).toHaveCount(2);
  await expect(recovery.getByText("No answers")).toHaveCount(1);
  await expect(page.getByText("Set 1 · +2 reps")).toBeVisible();
  await expect(page.getByRole("img", { name: /oldest first · 9, 11/ })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Chest" }).first()).toContainText(
    "4 direct sets",
  );
  await screenshot(page, "insights-mobile", false);
  await page.getByRole("radio", { name: "Direct", exact: true }).press("ArrowRight");
  await expect(page.getByRole("listitem").filter({ hasText: "Triceps" }).first()).toContainText(
    "4 indirect sets",
  );
  await page.getByRole("radio", { name: "Indirect", exact: true }).press("ArrowLeft");
  await page.locator("summary").filter({ hasText: "Incline DB press" }).press("Enter");
  await expect(page.getByText(/Hold the load/)).toBeVisible();
  await page.getByText("Personal records").filter({ visible: true }).click();
  await expect(page.getByText(/Best reps at 20 kg per hand/)).toContainText("11 reps");
  await checkAccessibility(page);
  for (const width of [320, 360, 390, 430, 844, 1440]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 950 });
    await narrow(page);
  }
  await page.locator("summary").filter({ hasText: "Incline DB press" }).click();
  await page.getByRole("main").evaluate((el) => el.scrollTo(0, 0));
  await screenshot(page, "insights-desktop", false);
  await page.locator("summary").filter({ hasText: "Incline DB press" }).click();
  expect(await sessions(page)).toEqual(original);
  const other = await context.newPage();
  await other.goto(detail);
  await editFirst(other).click();
  await reps(other).fill("12");
  await button(other, "Save correction").click();
  await expect(other.getByText("Correction saved")).toBeVisible();
  await expect(page.getByText("Set 1 · +3 reps")).toBeVisible();
  await expect(page.getByText(/Best reps at 20 kg per hand/)).toContainText("12 reps");
  await page.getByText(/Matched history · 2/).click();
  await page.getByText("All muscle groups").click();
  await page.getByText("Weekly sets", { exact: true }).click();
  await page.getByRole("combobox", { name: "Muscle group", exact: true }).selectOption("Triceps");
  await expect(
    page
      .getByRole("table", { name: "Weekly working sets for Triceps" })
      .locator("tbody tr")
      .first()
      .getByRole("cell")
      .last(),
  ).toHaveText("4");
  await page.getByText("Weekly attendance").click();
  await page.setViewportSize({ width: 320, height: 720 });
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await narrow(page);
  await checkAccessibility(page);
  await page
    .getByRole("link", { name: /View workout/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Saved workout", level: 1 })).toBeVisible();
  await expect(page.getByText(/20 kg × 12 reps/)).toBeVisible();
});

test("T01 and T03 · Monday keeps the missed slot and a suggestion needs explicit effort and confirmation", async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-11T12:00:00Z"));
  await page.goto(origin);
  await page.getByRole("radio", { name: /Upper B/ }).check();
  await button(page, "Save next workout").click();
  await expect(button(page, "Start workout")).toBeVisible();
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await page.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await page.goto(origin);
  await expect(button(page, "Upper B, change next workout")).toBeVisible();
  await button(page, "Start workout").tap();
  await button(page, "Skip check-in").tap();
  await weight(page).fill("20");
  await reps(page).fill("10");
  await finish(page);
  await button(page, "Use suggested values").tap();
  await expect(weight(page)).toHaveValue("20");
  await expect(reps(page)).toHaveValue("10");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await checkAccessibility(page);
  await saved(page);
  expect((await sessions(page))[0]?.completedWorkingSets).toBe(1);
  await finish(page);
  await button(page, "Review workout").tap();
  await expect(page.getByText("To advance from Upper B, select Lower B above.")).toBeVisible();
  await page.getByLabel("Next workout").selectOption("Lower B");
  await button(page, "Save partial workout").tap();
  await expect(button(page, "Lower B, change next workout")).toBeVisible();
  expect((await sessions(page))[0]?.completedWorkingSets).toBe(2);
});

test("a time-only plank and positive check-in survive an offline finish and reload", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 792 });
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await page.goto(`${origin}/train/preview/upper-b`);
  await button(page, "Start workout").tap();
  await option(page, "Sleep", "Good").tap();
  await option(page, "Energy", "Okay").tap();
  await option(page, "Soreness", "None").tap();
  await button(page, "Continue").tap();
  await button(page, "Go to Side plank").tap();
  await expect(page.getByLabel("Weight (kg) · optional")).toHaveValue("");
  await expect(page.getByRole("group", { name: "Reps in reserve (RIR) · optional" })).toBeVisible();
  await page.getByLabel("Seconds · left").fill("35");
  await button(page, "Complete set").tap();
  await expect(page.getByLabel("Seconds · right")).toBeFocused();
  await page.getByLabel("Seconds · right").fill("30");
  await saved(page);
  await page
    .getByRole("heading", { name: "Side plank", exact: true })
    .first()
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await screenshot(page, "hold-optional", false);
  await button(page, "Complete set").tap();
  await expect(page.getByText("Set 2 of 2")).toBeVisible();
  await button(page, "Review workout").tap();
  await button(page, "Save partial workout").tap();
  await page.getByRole("link", { name: "View workout" }).tap();
  await expect(
    page.getByText(/Check-in · Sleep · Good · Energy · Okay · Soreness · None/),
  ).toBeVisible();
  await page.goto(`${origin}/insights`);
  await page.reload();
  const heading = page.getByRole("heading", { name: "Recovery", exact: true });
  const recovery = heading.locator("..");
  for (const [label, value] of [
    ["Sleep", "Good"],
    ["Energy", "Okay"],
    ["Soreness", "None"],
  ] as const) {
    await expect(recovery.getByText(label, { exact: true }).locator("..").locator("dd")).toHaveText(
      value,
    );
  }
  await expect(recovery.getByText("No answers")).toHaveCount(0);
  await heading.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await screenshot(page, "recovery-answers", false);
  await checkAccessibility(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await narrow(page);
});
