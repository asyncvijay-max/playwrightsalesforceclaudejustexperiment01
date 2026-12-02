import { Page } from "@playwright/test";
import { BasePage } from "./BasePage";

/** The data a test can give when creating an account. Only name is required. */
export type AccountData = {
  name: string;
  phone?: string;
  website?: string;
  type?: string;
  industry?: string;
};

/** The Account record page and its New / Edit popup. */
export class AccountPage extends BasePage {
  // ---- Locators: popup fields, by API name ----
  private readonly NAME = "Account.Name";
  private readonly PHONE = "Account.Phone";
  private readonly WEBSITE = "Account.Website";
  private readonly TYPE = "Account.Type";
  private readonly INDUSTRY = "Account.Industry";

  constructor(page: Page) {
    super(page, "Account", "Account");
  }

  // ---- Actions ----

  async create(account: AccountData) {
    await this.openNew();
    await this.fillForm(account);
    await this.saveModal();
    await this.expectToast(account.name); // straight after Save, before it fades
  }

  /** Edits the open account. Only the fields given in `changes` are touched. */
  async update(currentName: string, changes: Partial<AccountData>) {
    await this.openEdit(currentName);
    await this.fillForm(changes);
    await this.saveModal();
    await this.expectToast(changes.name ?? currentName); // the NEW name if it was renamed
  }

  private async fillForm(data: Partial<AccountData>) {
    if (data.name) await this.fillText(this.NAME, data.name);
    if (data.phone) await this.fillText(this.PHONE, data.phone);
    if (data.website) await this.fillText(this.WEBSITE, data.website);
    if (data.type) await this.selectPicklist(this.TYPE, data.type);
    if (data.industry) await this.selectPicklist(this.INDUSTRY, data.industry);
  }
}
