import { Page } from "@playwright/test";
import { BasePage } from "./BasePage";

export type OpportunityData = {
  name: string;
  closeDate: Date;
  stage: string;
  accountName?: string;
  amount?: string;
};

/** The Opportunity record page and its New popup. */
export class OpportunityPage extends BasePage {
  // ---- Locators: popup fields, by API name ----
  private readonly NAME = "Opportunity.Name";
  private readonly ACCOUNT = "Opportunity.AccountId";
  private readonly CLOSE_DATE = "Opportunity.CloseDate";
  private readonly STAGE = "Opportunity.StageName";
  private readonly AMOUNT = "Opportunity.Amount";

  constructor(page: Page) {
    super(page, "Opportunity", "Opportunity");
  }

  // ---- Actions ----

  async create(opportunity: OpportunityData) {
    await this.openNew();

    await this.fillText(this.NAME, opportunity.name);
    if (opportunity.accountName)
      await this.selectLookup(this.ACCOUNT, opportunity.accountName);
    await this.fillDate(this.CLOSE_DATE, opportunity.closeDate);
    await this.selectPicklist(this.STAGE, opportunity.stage);
    if (opportunity.amount) await this.fillNumber(this.AMOUNT, opportunity.amount);

    await this.saveModal();
    await this.expectToast(opportunity.name);
  }

  /** On the Details tab: follows the Account Name link to the opportunity's account. */
  async openAccount(accountName: string) {
    await this.openDetailLink("Account Name", accountName);
  }
}
