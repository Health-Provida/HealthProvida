// Interactive production smoke test. No credentials or browser state saved.
import { chromium } from "@playwright/test";
import { randomUUID } from "node:crypto";

if (!process.env.LAB_LIVE_EMAIL || process.env.LAB_LIVE_CONFIRM !== "yes") {
  throw new Error("Set LAB_LIVE_EMAIL and LAB_LIVE_CONFIRM=yes for a real registration");
}
await import("./preview.mjs");
const registration = "QA-" + randomUUID().slice(0,8).toUpperCase();
const name = "QA Laboratory " + registration + " (test only)";
const browser = await chromium.launch({ channel:"chrome", headless:false });
const page = await browser.newPage();
const base = "http://127.0.0.1:4180/lab/";
const wait = {timeout: 20*60_000};
page.on("response", response=>{
  const path=new URL(response.url()).pathname;
  if(path.startsWith("/auth/v1/") || path.startsWith("/rest/v1/")) console.log(path,response.status());
});
try {
  await page.goto(base);
  await page.getByText("Register your laboratory").filter({visible:true}).first().click();
  await page.getByLabel("Email address").fill(process.env.LAB_LIVE_EMAIL);
  await page.getByText("Send verification code").click();
  await page.locator("input[data-input-otp]").waitFor(wait);
  console.log("Enter OTP in Chrome");
  const next=()=>page.getByRole("button",{name:/Continue/}).click();
  await page.getByLabel("Laboratory name").waitFor(wait);
  console.log("Authenticated",registration);
  await page.getByLabel("Laboratory name").fill(name);
  await page.getByLabel("Registration number").fill(registration);
  await page.getByLabel("Primary contact name").fill("QA Applicant");
  await page.getByLabel("Contact phone").fill("08000000000");
  await next();
  await page.getByLabel("Street address").fill("1 QA Test Street");
  await page.getByLabel("City").fill("Ikeja");
  await page.getByLabel("State").fill("Lagos");
  await next();
  await page.getByLabel("Haematology").check();
  await page.getByLabel("Full Blood Count").check();
  await next();
  await page.getByText("Submit application",{exact:true}).waitFor();
  console.log("Review and click Submit application",registration);
  await page.getByRole("heading",{name:"Application submitted"}).waitFor(wait);
  console.log("Submitted",registration);
  await page.goto(base+"dashboard");
  const access=page.getByText("Check access again");
  await access.waitFor();
  console.log("Dashboard blocked pending approval",registration);
  const dashboard=page.getByText("Today's laboratory activity",{exact:true});
  for(let i=0;i<120;i++){
    if(await dashboard.isVisible()) break;
    await page.waitForTimeout(10000);
    if(await access.isVisible()) await access.click();
  }
  await dashboard.waitFor();
  await page.getByText(name,{exact:false}).first().waitFor();
  await page.getByText("New orders",{exact:true}).first().waitFor();
  console.log("PASS: provisioned dashboard",registration);
} catch(err) {
  console.error(err.name,err.message.split("\n")[0]);
  process.exitCode=1;
} finally {
  await browser.close();
  process.exit(process.exitCode || 0);
}
