# Outbound Campaign Factory

*Outbound writing | Status: Working, sample data public*

For each target company, builds the research, market size, buyer profile, three angles, emails and a one-page campaign, then keeps the contact list clean and ready to send.

**What goes in:** A target company's public information and a list of contacts.
**What comes out:** A folder of 8 files per company, a shareable campaign page, a personal message for each person, and a contact list split into ready and needs-a-decision.
**Built with:** Python scripts, CSV files, HTML pages and JSON. No framework.

## Numbers (counted from the files)
- **242** campaign folders, each with a campaign page and outreach messages
- **532** people in the contact roster
- **422** of them ready to send, 110 need a decision

## How it works
1. **Research the company.** What they sell, pricing and customers. Every claim carries a source link.
2. **Size the market.** The market size is shown with its arithmetic, plus three scored segments and two competitors.
3. **Pick the buyer.** One buyer, their pains, and what the pain costs them.
4. **Choose an angle.** Three candidate angles are written, then one is chosen and defended.
5. **Write and check.** Three emails and a campaign page, checked by a script for length and banned phrases.
6. **Keep the list clean.** New leads are de-duplicated, checked against a do-not-contact list, enriched, verified and split.

## Where it helps if you sell to new startups
Fit: **Partly**. Turns a list of companies into researched, personal outreach for each one. Pairs with the Signal Engine, which finds the companies. It does the outreach side for any list, including newly funded startups. It does not find them itself.

## What is not done
- The public repository has the code and fictional sample people. My real roster and outreach drafts stay private. The example below is fictional.
- Sending is manual. Nothing is emailed automatically.
- Some counts in its own README are out of date (it says 141 campaigns; the folder holds 242). The numbers on this page were counted from the files.

## Code
[Public repository](https://github.com/lakshaysharmabba23-dotcom/linkedin-content-intelligence-agent-PUBLIC-RELEASE-/tree/main/code/campaign-factory)

Open the interactive page: `systems/campaign-factory.html`
