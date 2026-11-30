import { describe, expect, it } from "vitest";
import { generatePromoMessages, eligibleMarketingContacts, approveCampaign, cancelCampaign, marketingIdeas, buildReplyPreview, type MarketingContact, type MarketingCampaign } from "@/lib/dukaan-marketing";
const contact = (overrides: Partial<MarketingContact> = {}): MarketingContact => ({ id:"c1",name:"Ali",phone:"03001234567",optedIn:true,optedOut:false,interests:[],updatedAt:"2026-11-30T10:00:00Z",...overrides });
const draft: MarketingCampaign = { id:"p1",title:"Winter sale",message:"20% off",createdAt:"2026-11-30T10:00:00Z",recipientIds:["c1"],status:"draft" };
describe("Dukaan marketing", () => {
 it("generates three promo messages", () => { const m=generatePromoMessages({title:"Sale",product:"Shirts",deal:"20% off",shopName:"Ali Store",phone:"0300",language:"roman",tone:"urgent"}); expect(m.broadcast).toContain("Sale"); expect(m.status).toContain("Shirts"); expect(m.comeback).toContain("Ali Store"); });
 it("supports Urdu Hindi and English templates", () => { for (const language of ["ur","hi","en"] as const) { const m=generatePromoMessages({title:"Offer",product:"Item",deal:"10%",shopName:"Shop",phone:"",language,tone:"vip"}); expect(m.broadcast.length).toBeGreaterThan(5); } });
 it("filters missing consent, opted-out and invalid phone contacts", () => { expect(eligibleMarketingContacts([contact(),contact({id:"2",optedIn:false}),contact({id:"3",optedOut:true}),contact({id:"4",phone:"12"})]).map(c=>c.id)).toEqual(["c1"]); });
 it("requires eligible explicit recipients for approval", () => { expect(approveCampaign(draft,[contact()]).status).toBe("approved"); expect(()=>approveCampaign(draft,[contact({optedOut:true})])).toThrow("permission"); expect(()=>approveCampaign({...draft,recipientIds:[]},[contact()])).toThrow("Select at least one"); });
 it("only cancels unapproved campaigns", () => { expect(cancelCampaign(draft).status).toBe("cancelled"); expect(()=>cancelCampaign({...draft,status:"approved"})).toThrow(); });
 it("provides ideas and reply preview", () => { expect(marketingIdeas("grocery","en")).toHaveLength(3); expect(buildReplyPreview({...({shopName:"My shop",hours:"9-9",location:"Karachi",activeOffer:"10% off",contact:"0300",awayMessage:"Closed",faqs:[]})})).toContain("Karachi"); });
});
