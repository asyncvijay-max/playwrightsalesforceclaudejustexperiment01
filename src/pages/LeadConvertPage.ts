import { Locator, Page, expect } from "@playwright/test";
import { css, exactText } from "./BasePage";

type Section = "Account" | "Contact" | "Opportunity";

/**
 * The Convert Lead popup and the success screen that replaces it.
 * This popup is not a record-edit form (no API-name attributes), so fields are found by label.
 */
export class LeadConvertPage {
  // ---- Locators ----
  readonly dialog: Locator;
  readonly convertButton: Locator;
  readonly opportunityNameInput: Locator;
  readonly successDialog: Locator;
  readonly successHeading: Locator;

  constructor(private readonly page: Page) {
    const dialogs = page.locator('[role="dialog"]').filter({ visible: true });
    this.dialog = dialogs.filter({
      has: page.locator("h1").filter({ hasText: exactText("Convert Lead") }),
    });
    this.convertButton = this.dialog.locator("button").filter({ hasText: exactText("Convert") });
    // An Aura input (light DOM, so XPath works here). Its label ("Opportunity Name*") points to the
    // input through a generated id, so take the first input after the label. CSS can't say "after".
    this.opportunityNameInput = this.dialog.locator(
      'xpath=.//label[starts-with(normalize-space(.), "Opportunity Name")]/following::input[1]',
    );
    // After Convert, Salesforce swaps in a different dialog with its own title.
    this.successHeading = page
      .locator(':is(h1, h2, h3):has-text("Your lead has been converted")')
      .filter({ visible: true });
    this.successDialog = dialogs.filter({ has: this.successHeading });
  }

  /** The button that expands / collapses a section (Account, Contact, Opportunity). */
  sectionToggle(name: Section): Locator {
    // Each section's heading (an h2) holds a toggle button named after the section.
    return this.dialog.locator("h2 button").filter({ hasText: exactText(name) });
  }

  /**
   * A new record's link on the success screen. The Account's name is also linked
   * from the Contact and Opportunity cards, so the record's own title link (first) is used.
   */
  recordLink(recordName: string): Locator {
    return this.successDialog.locator(`a:has-text("${css(recordName)}")`).first();
  }

  // ---- Actions ----

  async expectOpen() {
    await expect(this.dialog).toBeVisible();
  }

  /** Only the Account section starts open; the others' fields don't exist until expanded. */
  async expandSection(name: Section) {
    const toggle = this.sectionToggle(name);
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }

  async setOpportunityName(name: string) {
    await this.expandSection("Opportunity");
    await this.opportunityNameInput.fill(name);
  }

  async convert() {
    await this.convertButton.click();
    await expect(this.successHeading).toBeVisible();
  }

  async expectRecordLink(recordName: string) {
    await expect(this.recordLink(recordName)).toBeVisible();
  }
}
