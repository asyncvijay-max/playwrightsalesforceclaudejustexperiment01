import { Page } from "@playwright/test";
import { BasePage } from "./BasePage";

/** The data a test can give when creating a contact. Only lastName is required. */
export type ContactData = {
  firstName?: string;
  lastName: string;
  email?: string;
  phone?: string;
  accountName?: string; // must be an Account that already exists in the org
};

/** The Contact record page and its New popup. */
export class ContactPage extends BasePage {
  // ---- Locators: popup fields, by API name ----
  private readonly NAME = "Contact.Name"; // compound: firstName + lastName inputs ⚠ confirm in your org
  private readonly FIRST_NAME_INPUT = "firstName";
  private readonly LAST_NAME_INPUT = "lastName";
  private readonly EMAIL = "Contact.Email";
  private readonly PHONE = "Contact.Phone";
  private readonly ACCOUNT = "Contact.AccountId";

  constructor(page: Page) {
    super(page, "Contact", "Contact");
  }

  /** "First Last" as Salesforce shows it in the Name field and the toast. */
  static fullName(contact: ContactData): string {
    if (!contact.firstName) return contact.lastName;
    return `${contact.firstName} ${contact.lastName}`;
  }

  // ---- Actions ----

  async create(contact: ContactData) {
    await this.openNew();

    if (contact.firstName)
      await this.fillInnerInput(this.NAME, this.FIRST_NAME_INPUT, contact.firstName);
    await this.fillInnerInput(this.NAME, this.LAST_NAME_INPUT, contact.lastName);
    if (contact.email) await this.fillText(this.EMAIL, contact.email);
    if (contact.phone) await this.fillText(this.PHONE, contact.phone);
    if (contact.accountName) await this.selectLookup(this.ACCOUNT, contact.accountName);

    await this.saveModal();
    await this.expectToast(ContactPage.fullName(contact)); // straight after Save, before it fades
  }

  /** On the Details tab: follows the Account Name link to the contact's account. */
  async openAccount(accountName: string) {
    await this.openDetailLink("Account Name", accountName);
  }
}
