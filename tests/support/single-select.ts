import { expect, type Locator } from "@playwright/test";

export async function openSingleSelect(trigger: Locator) {
  await expect(trigger).toHaveAttribute("role", "combobox");
  await trigger.click();
  const listId = await trigger.getAttribute("aria-controls");
  return trigger.locator("xpath=ancestor::html").locator(`[id=${JSON.stringify(listId)}]`);
}

export async function chooseSingleSelect(trigger: Locator, value: string | { label: string | RegExp }) {
  const list = await openSingleSelect(trigger);
  if (typeof value === "string") {
    await list.locator(`[role="option"][data-value=${JSON.stringify(value)}]`).click();
  } else {
    await list.getByRole("option", { name: value.label, exact: true }).click();
  }
}
