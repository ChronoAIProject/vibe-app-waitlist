import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { load } from "js-yaml";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { WaitlistCard, WaitlistModal } from "@godgpt/waitlist-flow";
import type { WaitlistCardProps, WaitlistFormData } from "@godgpt/waitlist-flow";

const require = createRequire(import.meta.url);
const browser = new JSDOM("<main></main>", { url: "https://waitlist.invalid/" });
const { window } = browser;
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
const { createRoot } = await import("react-dom/client");
const container = window.document.querySelector("main")!;
const fetchCalls: [string, RequestInit][] = [];
globalThis.fetch = async (request, options) => {
  assert.equal(request, "https://waitlist.invalid/subscribe");
  assert.ok(options);
  fetchCalls.push([request, options]);
  return new Response(null, { status: 204 });
};

async function mount(t: TestContext, props: WaitlistCardProps) {
  const root = createRoot(container);
  await act(() => root.render(createElement(WaitlistCard, props)));
  t.after(async () => { await act(() => root.unmount()); });
}

function fill(name: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
}

async function submit() {
  const event = new window.Event("submit", { bubbles: true, cancelable: true });
  await act(async () => { container.querySelector("form")!.dispatchEvent(event); });
  assert.equal(event.defaultPrevented, true);
}

test("both package entry points expose the same component API", async () => {
  const esm = await import("@godgpt/waitlist-flow");
  const cjs = require("@godgpt/waitlist-flow");
  const exports = ["Button", "Input", "Toast", "WaitlistCard", "WaitlistModal"];
  for (const entry of [esm, cjs]) {
    assert.deepEqual(Object.keys(entry).sort(), exports);
    assert.ok(exports.every((name) => typeof entry[name] === "function"));
    assert.equal(entry.WaitlistCard, entry.WaitlistModal);
  }
  assert.equal(WaitlistCard, WaitlistModal);
});

type FormCase = [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
const cases: FormCase[] = JSON.parse(
  readFileSync(new URL("form-cases.json", import.meta.url), "utf8"),
);
for (const [index, [first, last, email, bot, visible, token, accepted]] of cases.entries()) {
  test(`controlled form matches submission case ${index + 1}`, async (t) => {
    const submitted: WaitlistFormData[] = [];
    let answer: ((token: string) => void) | undefined;
    if (visible) {
      Object.defineProperty(window, "turnstile", {
        configurable: true,
        value: {
          render(_node: Element, options: { callback: (token: string) => void }) {
            answer = options.callback;
            return "offline-widget";
          },
          remove() {},
        },
      });
    }
    await mount(t, {
      isSuccess: false,
      honeypotFieldName: "company",
      turnstileSiteKey: visible ? "offline-site-key" : undefined,
      onSubmit: (data) => submitted.push(data),
    });
    if (visible) t.after(() => { Reflect.deleteProperty(window, "turnstile"); });
    await act(() => {
      fill("EMAIL", email ? "person@example.invalid" : "invalid");
      fill("FNAME", first ? "First" : " ");
      fill("LNAME", last ? "Last" : "");
      fill("company", bot ? " bot " : "");
      if (visible) assert.equal(typeof answer, "function");
      if (token) answer!("offline-token");
    });
    if (visible) {
      assert.equal(container.querySelector<HTMLButtonElement>('[type="submit"]')!.disabled, !token);
    }
    await submit();
    assert.deepEqual(submitted, accepted ? [{
      EMAIL: "person@example.invalid",
      FNAME: "First",
      LNAME: "Last",
      company: "",
      ...(token ? { "cf-turnstile-response": "offline-token" } : {}),
    }] : []);
    if (bot) assert.doesNotMatch(container.textContent!, /required|valid email|complete the verification/);
    assert.deepEqual(fetchCalls, []);
  });
}

test("uncontrolled submission posts the documented payload to a mock and Done resets the form", async (t) => {
  let done = 0;
  await mount(t, {
    actionUrl: "https://waitlist.invalid/subscribe",
    tags: "example-tag",
    honeypotFieldName: "company",
    onDone: () => { done++; },
  });
  await act(() => {
    fill("EMAIL", "person@example.invalid");
    fill("FNAME", "First");
    fill("LNAME", "Last");
  });
  await submit();
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0][1].method, "POST");
  assert.deepEqual(fetchCalls[0][1].headers, { "Content-Type": "application/json" });
  assert.deepEqual(JSON.parse(String(fetchCalls[0][1].body)), {
    EMAIL: "person@example.invalid", FNAME: "First", LNAME: "Last",
    tags: "example-tag", company: "",
  });
  assert.match(container.textContent!, /You're on the list!/);
  const doneButton = [...container.querySelectorAll("button")]
    .find((button) => button.textContent === "Done");
  assert.ok(doneButton);
  await act(() => doneButton.click());
  assert.equal(done, 1);
  assert.equal(container.querySelector<HTMLInputElement>('[name="EMAIL"]')!.value, "");
});

test("the existing release still builds before npm OIDC publication", () => {
  const workflow = load(readFileSync(".github/workflows/release.yml", "utf8")) as {
    name: string;
    on: { push: { branches: string[] }; workflow_dispatch: unknown };
    permissions: Record<string, string>;
    jobs: { release: { steps: { uses?: string; run?: string; with?: Record<string, unknown> }[] } };
  };
  assert.equal(workflow.name, "Release");
  assert.deepEqual(workflow.on.push.branches, ["main"]);
  assert.ok("workflow_dispatch" in workflow.on);
  assert.equal(workflow.permissions["id-token"], "write");
  const steps = workflow.jobs.release.steps;
  const node = steps.find((step) => step.uses?.startsWith("actions/setup-node@"));
  assert.equal(String(node?.with?.["node-version"]), "20");
  assert.equal(node?.with?.["registry-url"], "https://registry.npmjs.org");
  assert.deepEqual(steps.flatMap((step) => step.run ? [step.run] : []), [
    "npm install -g npm@latest",
    "npm ci",
    "npm run build:lib",
    "npm publish --provenance --access public",
  ]);
});
