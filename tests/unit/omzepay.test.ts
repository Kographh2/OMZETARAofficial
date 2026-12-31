import { expect, it, vi } from "vitest";
import { accountTopup, requestQR } from "../../src/omzeshop/pay";
import { changeShop } from "../../src/omzeshop/actions";
const {rpc,issue,customer,admin}=vi.hoisted(()=>({rpc:vi.fn(),issue:vi.fn(),customer:"95fc7327-a53a-4782-9961-c3f5cf5d2432",admin:"06543d15-e3ad-4531-a16b-74f1189c229a"}));
vi.mock("../../src/omzeshop/server",()=>({actor:async(staff:boolean)=>staff?admin:customer}));
vi.mock("@/lib/supabase/server",()=>({createAdminClient:()=>({rpc})}));
vi.mock("@/lib/payments/binderpay",()=>({}));
vi.mock("@/lib/payments/billing",()=>({billingConfig:()=>({partnerId:"main",environment:"production"}),issueBillingCode:issue}));
const key="9a28c418-5105-44f2-ae0d-055223dbea87";
const params={key,channel:"INDOMARET",amount:50000};
it("rejects client account overrides, bank deposits and the old merchant deposit endpoint",async()=>{
 for(const x of [{...params,a:admin},{...params,channel:"BANK"},{...params,amount:1}])expect(await accountTopup(x)).toHaveProperty("error");
 expect(await requestQR({store:admin,key,amount:50000})).toHaveProperty("error");
 expect(rpc).not.toHaveBeenCalled();
});
it("issues an OMZETARA retail code only once, bound to the authenticated account",async()=>{
 rpc.mockResolvedValueOnce({data:{id:key,amount:50000,new:true}}).mockResolvedValueOnce({data:true}).mockResolvedValueOnce({data:{id:key}});
 issue.mockResolvedValue({code:"12345",contract:"contract",expected:55000,fee:5000,expires:"test"});
 expect(await accountTopup(params)).toEqual({id:key});
 expect(rpc).toHaveBeenCalledWith("omzepay_begin",{a:customer,k:key,n:50000,ch:"INDOMARET",issuer:"main",hint:null});
 expect(rpc).toHaveBeenCalledWith("omzepay_issue",expect.objectContaining({a:customer,total:55000,cost:5000}));
 expect(await accountTopup(params)).toEqual({id:key});
 expect(issue).toHaveBeenCalledTimes(1);
});
it("uses session identity and separate admin checks for payouts",async()=>{
 rpc.mockResolvedValueOnce({data:{id:key}}).mockResolvedValueOnce({data:true});
 await changeShop({op:"accountWithdraw",key,amount:15000,bank:"BNI 1234",a:admin});
 expect(rpc).toHaveBeenLastCalledWith("omzepay_begin",expect.objectContaining({a:customer,ch:"BANK",issuer:null}));
 await changeShop({op:"accountProcess",id:key,step:"approve",a:customer});
 expect(rpc).toHaveBeenLastCalledWith("omzepay_process",expect.objectContaining({a:admin}));
});
