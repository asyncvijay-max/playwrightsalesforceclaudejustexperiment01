import { Locator, Page, expect } from "@playwright/test";
import { formatDate } from "../data/dates";

/**
 * Exact text match for .filter({ hasText }). Use this instead of CSS :text-is(): Salesforce wraps
 * text in inner <span>s, and :text-is() only matches the element that directly holds the text.
 */
export function exactText(value: string): RegExp {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^\\s*${escaped}\\s*$`);
}

/** Escapes a value for use inside a "quoted" CSS selector string. */
export function css(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * What EVERY Salesforce record page shares: Accounts, Contacts, Leads, Opportunities...
 * Holds the common locators (popup, Save/Cancel, tabs, toast, actions panel) and the
 * generic actions (fill a field, pick a picklist value, pick a lookup record...).
 * Specific pages extend this class and declare their own field locators.
 *
 * Locators are CSS: Playwright's CSS goes into Salesforce's shadow DOM, XPath does not.
 * Form fields are found by API name, e.g. field("Account.Phone"), using the attribute
 * data-target-selection-name="sfdc:RecordField.Account.Phone" that Salesforce puts on each field.
 */
export class BasePage {
  // ---- Common locators ----
  readonly dialogs: Locator;
  readonly highlightsPanel: Locator;
  readonly moreActionsButton: Locator;
  readonly detailsTab: Locator;
  readonly relatedTab: Locator;
  readonly toasts: Locator;

  /** The popup currently being worked in (set by openNew / openEdit). */
  private currentModal?: Locator;

  constructor(
    protected readonly page: Page,
    readonly objectApiName: string, // used in URLs, e.g. 'Account'
    readonly objectLabel: string, // used in titles, e.g. 'Account' → "New Account"
  ) {
    this.dialogs = page.locator('[role="dialog"]').filter({ visible: true });
    this.highlightsPanel = page
      .locator("records-highlights2") // ⚠ confirm the tag in your org
      .filter({ visible: true });
    this.moreActionsButton = this.highlightsPanel.locator(
      'lightning-button-menu button:has-text("Show more actions")',
    );
    // Hidden copies of earlier record pages stay in the DOM, so only visible tabs count.
    this.detailsTab = page.locator('a[data-label="Details"]').filter({ visible: true }); // ⚠ confirm in your org
    this.relatedTab = page.locator('a[data-label="Related"]').filter({ visible: true }); // ⚠ confirm in your org
    this.toasts = page.locator('[role="status"]').filter({ visible: true }); // this org renders toasts with role="status"
  }

  // ---- Popup (New / Edit) ----

  /** A popup found by its exact title, e.g. "New Account" or "Edit Acme Ltd". */
  modal(title: string): Locator {
    return this.dialogs.filter({
      has: this.page.locator(`h2:text-is("${css(title)}")`),
    });
  }

  protected get openModal(): Locator {
    if (!this.currentModal) {
      throw new Error("No popup is open: call openNew() or openEdit() first.");
    }
    return this.currentModal;
  }

  get modalSaveButton(): Locator {
    return this.openModal.locator('button[name="SaveEdit"]'); // ⚠ confirm in your org
  }

  get modalCancelButton(): Locator {
    return this.openModal.locator('button[name="CancelEdit"]'); // ⚠ confirm in your org
  }

  async openNew() {
    await this.page.goto(`/lightning/o/${this.objectApiName}/new`);
    await this.waitForModal(`New ${this.objectLabel}`);
  }

  async openEdit(recordName: string) {
    await this.runRecordAction("Edit");
    await this.waitForModal(`Edit ${recordName}`);
  }

  private async waitForModal(title: string) {
    this.currentModal = this.modal(title);
    await expect(this.currentModal).toBeVisible();
  }

  async saveModal() {
    await this.modalSaveButton.click();
    await expect(this.openModal).toBeHidden();
    this.currentModal = undefined;
  }

  async cancelModal() {
    await this.modalCancelButton.click();
    await expect(this.openModal).toBeHidden();
    this.currentModal = undefined;
  }

  // ---- Form fields inside the open popup (by API name, e.g. "Account.Phone") ----

  /** The wrapper of one field in the open popup. */
  field(apiName: string): Locator {
    return this.openModal.locator(
      `[data-target-selection-name="sfdc:RecordField.${css(apiName)}"]`, // ⚠ confirm in your org
    );
  }

  /** Text, email, phone, URL, number, currency and percent fields: all a plain <input>. */
  async fillText(apiName: string, value: string) {
    await this.field(apiName).locator("input").fill(value);
  }

  async fillNumber(apiName: string, value: string) {
    await this.fillText(apiName, value);
  }

  /** Fills an input that sits inside a field, e.g. firstName inside the compound Contact.Name. */
  async fillInnerInput(apiName: string, inputName: string, value: string) {
    await this.field(apiName).locator(`input[name="${css(inputName)}"]`).fill(value);
  }

  /** Types the date in your locale's format and presses Tab (NOT Escape: that can close the popup). */
  async fillDate(apiName: string, date: Date) {
    const input = this.field(apiName).locator("input");
    await input.fill(formatDate(date));
    await input.press("Tab");
    await expect(input).toHaveValue(formatDate(date));
  }

  /** A single-select picklist: Type, Industry, Stage, Lead Source... */
  async selectPicklist(apiName: string, value: string) {
    const trigger = this.field(apiName).locator('button[role="combobox"]');
    // The open list is rendered outside the field's wrapper, and closed lists keep hidden
    // copies of their options, so look in the whole popup and take only the visible one.
    const option = this.openModal
      .locator(`lightning-base-combobox-item[data-value="${css(value)}"]`) // data-value is the picklist API value
      .filter({ visible: true });
    // Salesforce sometimes ignores the first click (e.g. right after another picklist closes),
    // so retry the whole open-and-pick until the value shows. Every step has its own short
    // timeout so that one stuck attempt fails fast and the loop tries again.
    await expect(async () => {
      await this.closeDuplicateWarning();
      if ((await trigger.getAttribute("aria-expanded", { timeout: 5_000 })) !== "true") {
        await trigger.click({ timeout: 5_000 });
      }
      await option.click({ timeout: 3_000 });
      await expect(trigger).toContainText(value, { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  }

  /** A lookup: type a record's name, then pick it from the search results. */
  async selectLookup(apiName: string, recordName: string) {
    const input = this.field(apiName).locator('input[role="combobox"]');
    const option = this.openModal
      .locator(`lightning-base-combobox-item:has-text("${css(recordName)}")`)
      .filter({ hasNotText: "Show more results" })
      .filter({ visible: true });

    // Salesforce only searches on real key presses: fill() pastes the text and no results appear.
    // A popup such as "Similar Records Exist" can steal focus mid-typing, so retype until the result shows.
    await expect(async () => {
      await this.closeDuplicateWarning();
      await input.click();
      await input.clear();
      await input.pressSequentially(recordName, { delay: 20 });
      await option.first().click({ timeout: 5_000 });
    }).toPass({ timeout: 45_000 });
    await expect(input).toHaveValue(recordName);
  }

  /**
   * The "Similar Records Exist" warning Salesforce shows while a popup is being filled
   * (duplicate rules). It can cover other fields, so close it. It does not block Save.
   */
  get duplicateWarning(): Locator {
    return this.page.locator(".forceFormPageError.slds-popover_warning").filter({ visible: true });
  }

  async closeDuplicateWarning() {
    if (await this.duplicateWarning.isVisible()) {
      await this.duplicateWarning
        .locator('button[title="Close error dialog"], button:has-text("Close error dialog")')
        .first()
        .click();
      await expect(this.duplicateWarning).toBeHidden();
    }
  }

  // ---- Record page actions (Edit, Clone, Convert...) ----

  /**
   * Runs an action from the record's highlights panel. An action may be a button
   * OR an item in the "Show more actions" menu, depending on layout and window width.
   */
  async runRecordAction(action: string) {
    await expect(this.moreActionsButton).toBeVisible(); // wait until the panel has finished loading

    const button = this.highlightsPanel.locator("button").filter({ hasText: exactText(action) });
    if (await button.isVisible()) {
      await button.click();
      return;
    }

    await this.moreActionsButton.click();
    await this.page
      .locator('[role="menuitem"]')
      .filter({ visible: true })
      .filter({ hasText: exactText(action) })
      .click();
  }

  // ---- Toast ----

  /** Check straight after the action: the toast fades after a few seconds. */
  async expectToast(text: string) {
    await expect(this.toasts.filter({ hasText: text }).first()).toBeVisible();
  }

  // ---- Details tab ----

  async openDetailsTab() {
    await this.detailsTab.click();
  }

  /** A read-only field on the Details tab, found by its label (not the highlights panel). */
  detailField(label: string): Locator {
    return this.page
      .locator(`records-record-layout-item[field-label="${css(label)}"]`) // ⚠ check this tag + attribute in your org
      .filter({ visible: true });
  }

  async expectDetail(label: string, value: string) {
    await expect(this.detailField(label)).toContainText(value);
  }

  async expectDetailDate(label: string, date: Date) {
    await this.expectDetail(label, formatDate(date));
  }

  /** On the Details tab: clicks the link in a field, e.g. the account in "Account Name". */
  async openDetailLink(label: string, linkText: string) {
    await this.openDetailsTab();
    await this.detailField(label)
      .locator("a")
      .filter({ hasText: exactText(linkText) })
      .first()
      .click();
  }

  // ---- Related tab ----

  async openRelatedTab() {
    await this.relatedTab.click();
  }

  /** A related list card on the Related tab: "Contacts (1)", "Opportunities (2)"... */
  relatedList(listName: string): Locator {
    return this.page
      .locator("article")
      .filter({ visible: true })
      .filter({ has: this.page.locator(`h2 span[title="${css(listName)}"]`) }); // ⚠ confirm in your org
  }

  /** The link to a record in a related list. The name only needs to be contained (e.g. a last name). */
  relatedRecord(listName: string, recordName: string): Locator {
    return this.relatedList(listName).locator(`a:has-text("${css(recordName)}")`).first();
  }

  async expectRelatedRecord(listName: string, recordName: string) {
    await this.openRelatedTab();
    await expect(this.relatedRecord(listName, recordName)).toBeVisible();
  }

  async openRelatedRecord(listName: string, recordName: string) {
    await this.openRelatedTab();
    await this.relatedRecord(listName, recordName).click();
  }
}
