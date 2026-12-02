import { Page } from "@playwright/test";
import { BasePage } from "./BasePage";
import { LeadConvertPage } from "./LeadConvertPage";

/**
 * The data a test can give when creating a lead. lastName and company are required.
 * Lead Status is required in Salesforce but has a default ("Open - Not Contacted"),
 * so it's optional here: set it only to choose a different value.
 */
export type LeadData = {
  lastName: string;
  company: string;
  salutation?: string;
  firstName?: string;
  title?: string;
  email?: string;
  status?: string;
  leadSource?: string;
};

/** The Lead record page, its New popup and the Convert action. */
export class LeadPage extends BasePage {
  // ---- Locators: popup fields, by API name ----
  private readonly NAME = "Lead.Name"; // compound: salutation picklist + firstName + lastName ⚠ confirm in your org
  private readonly FIRST_NAME_INPUT = "firstName";
  private readonly LAST_NAME_INPUT = "lastName";
  private readonly COMPANY = "Lead.Company";
  private readonly TITLE = "Lead.Title";
  private readonly EMAIL = "Lead.Email";
  private readonly STATUS = "Lead.Status";
  private readonly LEAD_SOURCE = "Lead.LeadSource";

  private readonly convertPage: LeadConvertPage;

  constructor(page: Page) {
    super(page, "Lead", "Lead");
    this.convertPage = new LeadConvertPage(page);
  }

  // ---- Actions ----

  async create(lead: LeadData) {
    await this.openNew();

    // Salutation is a picklist inside the compound Name field.
    if (lead.salutation)
      await this.selectPicklist(this.NAME, lead.salutation);
    if (lead.firstName)
      await this.fillInnerInput(this.NAME, this.FIRST_NAME_INPUT, lead.firstName);
    await this.fillInnerInput(this.NAME, this.LAST_NAME_INPUT, lead.lastName);
    await this.fillText(this.COMPANY, lead.company);
    if (lead.title) await this.fillText(this.TITLE, lead.title);
    if (lead.email) await this.fillText(this.EMAIL, lead.email);
    if (lead.status) await this.selectPicklist(this.STATUS, lead.status);
    if (lead.leadSource) await this.selectPicklist(this.LEAD_SOURCE, lead.leadSource);

    await this.saveModal();
    await this.expectToast(lead.lastName); // straight after Save, before it fades
  }

  /** Converts the open lead into a new Account, Contact and Opportunity (all "Create New"). */
  async convert(opportunityName?: string) {
    await this.runRecordAction("Convert");
    await this.convertPage.expectOpen();
    if (opportunityName) await this.convertPage.setOpportunityName(opportunityName);
    await this.convertPage.convert(); // waits for "Your lead has been converted"
  }

  /** On the success screen: checks there is a link to each new record. */
  async expectConverted(...recordNames: string[]) {
    for (const name of recordNames) {
      await this.convertPage.expectRecordLink(name);
    }
  }

  /** On the success screen: opens one of the new records. */
  async openConvertedRecord(recordName: string) {
    await this.convertPage.recordLink(recordName).click();
  }
}
