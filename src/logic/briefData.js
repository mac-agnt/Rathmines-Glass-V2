/* Home › Briefing. The words that stay the same live here; everything that happened is
   built from the job records (views/pages/brief/build.ts), so it moves when actions run.
   The section order is fixed (CLAUDE.md, "Brief"). All data is fictional. */
import { getState } from "../ops/store";
import { buildNeeds } from "../views/pages/brief/build";

/* Every tool the brief reads. Integrations in this demo are simulated. */
export const BRIEF_SOURCES = {
  email:    {name:"Email", abbr:"EM", tint:"#c2557a", synced:"06:59"},
  phone:    {name:"Phone log", abbr:"PH", tint:"#a8761e", synced:"08:41"},
  pulse:    {name:"Job records", abbr:"PL", tint:"var(--accent)", synced:"07:00"},
  workshop: {name:"Workshop board", abbr:"WS", tint:"#5a7fb5", synced:"06:55"},
  supplier: {name:"Supplier orders", abbr:"SO", tint:"#8a6fc4", synced:"06:50"},
  diary:    {name:"Site diary", abbr:"DY", tint:"#2f8f7a", synced:"07:00"},
  xero:     {name:"Xero (simulated)", abbr:"XR", tint:"#2c86b3", synced:"06:56"},
  square:   {name:"Square (simulated)", abbr:"SQ", tint:"#6f7d86", synced:"06:56"}
};

export const BRIEF_WORDS = {
  compiledAt: "07:00",
  readMins: 4,
  lang: ["en-IE", "en-GB", "en-AU", "en-US"],
  rate: 1,
  areas: {
    inbox:      {title:"Inbox", tab:"Inbox", sources:["email"]},
    messages:   {title:"Calls and callbacks", tab:"Calls", sources:["phone"]},
    money:      {title:"Deposits and balances", tab:"Money", sources:["xero","square"]},
    customers:  {title:"Quotations and measure-ups", tab:"Quotes", sources:["pulse","email"]},
    operations: {title:"Workshop, fitting and today", tab:"Jobs", sources:["workshop","supplier","diary"]}
  }
};

/* Read by the shell for the rail count and the command palette: what still needs the office. */
export const BRIEF = {
  compiledAt: BRIEF_WORDS.compiledAt,
  readMins: BRIEF_WORDS.readMins,
  get needs() {
    return buildNeeds(getState().data).filter((n) => !n.closed);
  }
};
