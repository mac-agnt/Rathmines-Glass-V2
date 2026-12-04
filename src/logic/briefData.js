/* Seed data for Home › Brief, the owner's morning brief. Re-skin per client like data.js.
   The shape is fixed (CLAUDE.md, "Brief"): change the words, never the sections.

   Text tokens keep the demo reading as this morning, whatever day it is opened:
     {today}   this weekday, e.g. "Tuesday"
     {in:N}    the weekday N days from today, e.g. {in:2} on a Tuesday is "Thursday"
     {owner}   the owner's first name (the Home greeting name)
   Sources are keys of BRIEF_SOURCES. Every line names one. */

/* Every tool the brief read this morning and when it last synced. A source may carry `failed`,
   the reason it did not come through; the demo has none, so the rail reads "Every tool came through". */
export const BRIEF_SOURCES = {
  gmail:    {name:"Gmail", abbr:"GM", tint:"#f07a9d", synced:"06:59"},
  whatsapp: {name:"WhatsApp", abbr:"WA", tint:"#5fe0a8", synced:"06:52"},
  phone:    {name:"Phone line", abbr:"PH", tint:"#e6c78a", synced:"06:30"},
  sage:     {name:"Sage", abbr:"SG", tint:"#6ad0f0", synced:"06:58"},
  hubspot:  {name:"HubSpot", abbr:"HS", tint:"#f0994b", synced:"06:54"},
  google:   {name:"Google reviews", abbr:"GO", tint:"#9fb4ff", synced:"06:40"},
  calendar: {name:"Calendar", abbr:"CA", tint:"#c8b4f0", synced:"07:00"},
  pulse:    {name:"Pulse", abbr:"PL", tint:"var(--accent)", synced:"07:00"},
  xero:     {name:"Xero", abbr:"XR", tint:"#8fa6ff", synced:"06:56"}
};

export const BRIEF = {
  compiledAt: "07:00",
  readMins: 6,
  /* calm | watch | act: the chip beside the date */
  status: "watch",
  headline: "Two things need you before lunch: the Munster order and the Ballincollig lease.",

  /* Needs you: at most three, the decisions only the owner can make.
     kind: decision | deadline | overdue | risk.
     Actions: done = mark handled with that label, ask = put the question to Helios on Home,
     open = an Approvals id whose work viewer opens.
     sync ties an item to the rest of Pulse: inbox = an ITEMS key, approval = an Approvals id.
     joined: one fact per tool about the same record. Make one item do this: it is the line that sells. */
  needs: [
    {id:"po", kind:"decision", title:"Approve PO-4471, €14,280 to Munster Plumbing",
     why:"€4,280 over your sign-off, so it came to you. Both lines feed {in:2}'s jobs at June prices.",
     sources:["pulse","sage","gmail"],
     primary:{label:"Approve", done:"Approved"}, secondary:{label:"View order", open:"a1"},
     sync:{inbox:"po", approval:"a1"}},
    {id:"lease", kind:"deadline", title:"Ballincollig lease: renew or walk",
     why:"Notice closes {in:2}. The depot brings in 38% of counter revenue, and rent is 4.1% of that. The landlord emailed new terms last night.",
     sources:["pulse","sage","gmail"],
     primary:{label:"Prep me", ask:"Should we renew the Ballincollig lease?"}, secondary:{label:"Not today", done:"Moved to {in:1}"},
     sync:{inbox:"task"}},
    {id:"dunne", kind:"overdue", title:"Dunne & Sons: send the instalment offer",
     joined:[["sage","Owes €28,410, now 74 days late"], ["pulse","Still ordering every week at the counter"],
             ["gmail","Two reminders unanswered"], ["phone","Liam rang at 18:42 asking to spread it out"]],
     primary:{label:"Send offer", done:"Offer sent"}, secondary:{label:"Ask", ask:"What changed on Dunne & Sons?"}}
  ],

  /* Everything else that happened, one area each, always in this order:
     inbox | messages | money | customers | operations. Reword titles and summaries; keep the ids.
     summary: the gist in one or two sentences. numbers: optional, what moved off its normal
     (tone up = good, down = bad; spark = recent shape, oldest first, 0 to 1).
     items: what happened, explained. Each has who (a person, company or system), at (when),
     tag [label, tone], title, text (what happened), note (why it matters, or what Pulse did),
     source, and at most one action. person = a key in calendarData.js CAL_PEOPLE for the avatar,
     otherwise initials + tint, otherwise the source's own badge.
     tone: ok | warn | bad | accent | neutral */
  areas: [
    {id:"inbox", title:"Inbox", tab:"Inbox", sources:["gmail"],
     summary:"63 emails since 6pm. Six are worth your time and two need a reply today. Pulse filed the rest.",
     footer:"57 others filed: 31 newsletters and promotions, 14 supplier updates and 12 internal threads.",
     items:[
       {id:"e-hegarty", who:"Brian Hegarty", org:"Hegarty Property", person:"brian", at:"21:12", tag:["Needs reply","warn"],
        title:"Ballincollig lease: renewal terms",
        text:"Offers two more years at the same rent if you sign before the notice closes on {in:2}, and wants a call this week to agree it.",
        note:"This is the lease decision at the top. Pulse put the new terms on the lease record.",
        action:{label:"Draft reply", done:"Reply drafted"}, source:"gmail"},
       {id:"e-casey", who:"Dermot Casey", org:"Casey Builders", person:"dermot", at:"19:46", tag:["Needs reply","warn"],
        title:"Can {in:2}'s delivery move a day?",
        text:"Phase two isn't ready for the copper, so he is asking to take {in:2}'s delivery at 8am the next morning instead.",
        note:"Pulse checked the board: Van 02 has room that morning. A yes is drafted.",
        action:{label:"Send yes", done:"Yes sent"}, source:"gmail"},
       {id:"e-oriain", who:"Paul Ó Riain", org:"Ó Riain, Glanmire", initials:"PR", tint:"#a8e0c0", at:"18:40", tag:["Complaint","bad"],
        title:"New boiler is knocking",
        text:"The boiler Séamus swapped two weeks ago knocks when the heating comes on. He'd like someone out before the weekend.",
        note:"Second callback on this site this quarter. Séamus is free {in:2} morning.",
        action:{label:"Book Séamus", done:"Séamus booked"}, source:"gmail"},
       {id:"e-fitz", who:"Máire Fitzgerald", org:"Fitzgerald Heating", initials:"MF", tint:"#e6c78a", at:"18:22", tag:["Decide","warn"],
        title:"Credit limit for a school contract",
        text:"Wants their limit raised from €10,000 to €15,000 to take on a school heating job in Midleton.",
        note:"They are 63 days on €9,240 right now. Credit Control would wait until that clears.",
        action:{label:"Ask Pulse", ask:"Should we raise Fitzgerald Heating's credit limit?"}, source:"gmail"},
       {id:"e-munster", who:"Cathal Moore", org:"Munster Plumbing", initials:"CM", tint:"#c8b4f0", at:"18:05", tag:["FYI","neutral"],
        title:"PO-4471 pricing confirmed",
        text:"Confirms the June prices hold to the end of the month and the order ships the day you approve it.",
        note:"That is the order waiting at the top of this brief.",
        action:{label:"View order", open:"a1"}, source:"gmail"},
       {id:"e-revenue", who:"Revenue", org:"revenue.ie", initials:"RV", tint:"#9fd6f0", at:"06:12", tag:["FYI","neutral"],
        title:"VAT return received",
        text:"The return Aoife filed on Friday is processed. Nothing more to pay.", source:"gmail"}
     ]},

    {id:"messages", title:"Messages and calls", tab:"Messages", sources:["whatsapp","phone"],
     summary:"A voicemail and three WhatsApps since you left. Liam Dunne wants to talk about paying in instalments.",
     items:[
       {id:"c-dunne", who:"Liam Dunne", org:"Dunne & Sons", initials:"LD", tint:"#e2a08c", at:"18:42", tag:["Voicemail","accent"],
        title:"Voicemail, 48 seconds",
        text:"“Martin, it's Liam. I know we're behind. Can we talk about spreading it over a couple of months? Ring me back.”",
        note:"Fits the instalment offer at the top. Send it first, then call him.",
        action:{label:"Call back", done:"Called back"}, source:"phone"},
       {id:"c-mckenna", who:"Ger McKenna", org:"McKenna Transport", initials:"GM", tint:"#9fd6f0", at:"20:31", tag:["Needs reply","warn"],
        title:"Asking for 30-day terms",
        text:"Got the quote for the fleet depot fit-out and asks whether you can do 30-day terms on it.",
        note:"New account. Credit Control suggests 14 days until the first two invoices are paid.",
        action:{label:"Draft reply", done:"Reply drafted"}, source:"whatsapp"},
       {id:"c-tom", who:"Tom Walsh", org:"Yard group", person:"tom", at:"22:14", tag:["FYI","neutral"],
        title:"Van 04 is off until {in:3}",
        text:"The garage is waiting on a part. He has doubled up Séamus and Kev on the Glanmire run so nothing drops.",
        note:"Seven of the eleven late jobs are on Van 04's routes.", source:"whatsapp"},
       {id:"c-niamh", who:"Niamh Cronin", org:"Counter group", person:"niamh", at:"06:51", tag:["FYI","neutral"],
        title:"Two credit calls passed to Aoife",
        text:"Two trade customers asked for more credit at the counter yesterday. The counter assistant won't make that call, so she handed them up.",
        source:"whatsapp"}
     ]},

    {id:"money", title:"Money", tab:"Money", sources:["sage","xero"],
     summary:"€7,300 came in overnight from two customers and 148 invoices posted to Xero. Debt over 60 days is up, and nearly all of it is Dunne & Sons.",
     numbers:[
       {label:"Cash collected", value:"€368k", delta:"+4%", tone:"up", note:"on a normal month", source:"sage",
        spark:[.5,.56,.5,.62,.58,.68,.66,.74,.8]},
       {label:"Overdue debt", value:"€41.2k", delta:"+€8.4k", tone:"down", note:"nearly all Dunne & Sons", source:"sage",
        spark:[.3,.34,.4,.38,.46,.5,.6,.7,.84]}
     ],
     items:[
       {id:"m-casey", who:"Casey Builders", at:"23:10", tag:["Paid","ok"],
        title:"Paid €6,120 against INV-10388",
        text:"Matched to the invoice and cleared. They pay in 12 days on average now, the best on the ledger.", source:"sage"},
       {id:"m-glanmire", who:"Glanmire Mechanical", at:"06:30", tag:["Paid","ok"],
        title:"Paid €1,180, on time",
        text:"Their account is clear again.", source:"sage"},
       {id:"m-riverside", who:"Riverside Developments", at:"Yesterday", tag:["Chased","neutral"],
        title:"€3,560 is now 61 days old",
        text:"Credit Control sent the second reminder yesterday. They accepted a new quote last night, so a friendly call should do it.",
        action:{label:"Who owes us", ask:"Who owes us money?"}, source:"sage"},
       {id:"m-xero", who:"Xero", at:"02:14", tag:["Posted","ok"],
        title:"148 invoices posted overnight",
        text:"Every invoice raised yesterday is in Xero, and the ledger matches Pulse line for line.",
        note:"Ops Watchdog renewed the connection at 02:14, before its token lapsed. Nothing queued.",
        source:"xero"}
     ]},

    {id:"customers", title:"Customers and sales", tab:"Customers", sources:["hubspot","google","pulse"],
     summary:"Best month for enquiries this year. A new fleet customer came in overnight, one quote was won and one is about to lapse.",
     numbers:[
       {label:"Enquiries", value:"184", delta:"Best this year", tone:"up", note:"mostly referrals", source:"hubspot",
        spark:[.3,.4,.36,.5,.46,.6,.58,.7,.86]},
       {label:"Quotes won", value:"41%", delta:"−3pt", tone:"down", note:"bigger quotes are slower to close", source:"hubspot",
        spark:[.7,.66,.7,.6,.62,.55,.58,.5,.48]}
     ],
     items:[
       {id:"s-mckenna", who:"McKenna Transport", at:"20:02", tag:["New lead","accent"],
        title:"Fleet depot fit-out, Little Island",
        text:"Web enquiry for heating and plumbing in a new 14-van depot. Sales Agent scored it 82 out of 100 and replied within four minutes.",
        note:"Their WhatsApp about terms is under Messages.",
        action:{label:"Book a call", done:"Call booked"}, source:"hubspot"},
       {id:"s-riverside", who:"Riverside Developments", at:"21:30", tag:["Won","ok"],
        title:"Accepted the block C quote, €18,240",
        text:"Tom's quote went out on Monday and was accepted by email last night. Pulse opened the job and booked the survey.", source:"hubspot"},
       {id:"s-kelleher", who:"Kelleher, Cobh", at:"Ends {in:2}", tag:["Expiring","warn"],
        title:"Bathroom refit quote, €4,950",
        text:"Two follow-ups and no reply. The quote lapses on {in:2} and the prices go with it.",
        note:"A short note from you lands better than a third reminder.",
        action:{label:"Send nudge", done:"Nudge sent"}, source:"hubspot"},
       {id:"s-casey", who:"Casey Builders", at:"21:41", tag:["Signed","ok"],
        title:"Phase two variation signed, €2,400",
        text:"Dermot signed the variation for the extra radiators in Pulse. It is filed against the job and the framework.", source:"pulse"},
       {id:"s-review", who:"Siobhán K.", at:"20:47", tag:["5 stars","ok"],
        title:"New Google review",
        text:"“Séamus was in and out in an hour and left the place spotless. Will be using Kilbride again.”",
        action:{label:"Reply", done:"Reply posted"}, source:"google"}
     ]},

    {id:"operations", title:"Jobs and operations", tab:"Jobs", sources:["pulse","calendar"],
     summary:"Eleven jobs are late, mostly on Van 04's routes. Today's board is covered, with no slack if anyone calls in sick.",
     numbers:[
       {label:"Late jobs", value:"11", delta:"7 at Ballincollig", tone:"down", note:"since Van 04 went off the road", source:"pulse",
        spark:[.3,.36,.3,.44,.4,.5,.56,.7,.85]},
       {label:"Jobs completed", value:"126", delta:"+4", tone:"up", note:"last 30 days", source:"pulse",
        spark:[.5,.6,.5,.66,.6,.7,.66,.76,.84]}
     ],
     items:[
       {id:"o-board", who:"Today's board", at:"07:00", tag:["9 jobs","neutral"],
        title:"Nine jobs, two crews doubled",
        text:"With Van 04 off the road, Tom has paired crews on the Glanmire and Douglas runs. Everything is covered.", source:"pulse"},
       {id:"o-visit", who:"Depot check", at:"{in:2} 09:00", tag:["Assigned","ok"],
        title:"Séamus has {in:2}'s depot check",
        text:"Visit Scout assigned him overnight. He is the only installer free that morning.",
        action:{label:"Confirm", done:"Confirmed"}, sync:{inbox:"visit"}, source:"pulse"},
       {id:"o-stock", who:"Stock Watch", at:"06:45", tag:["Low stock","warn"],
        title:"Two lines below reorder point",
        text:"22mm copper tube and compression elbows run short before {in:2}'s jobs.",
        note:"PO-4471 covers both the moment you approve it.",
        action:{label:"View order", open:"a1"}, source:"pulse"},
       {id:"o-cert", who:"Certificates", at:"Yesterday", tag:["Booked","ok"],
        title:"Séamus's gas safe renewal is booked",
        text:"His registration runs to 14 November. The sixty-day reminder went out and the renewal is in the diary this week.",
        source:"pulse"}
     ]}
  ],

  /* who = a person key in calendarData.js (CAL_PEOPLE). state: in | free | out | stretched */
  team: {
    summary: "12 of 14 in. Timesheets: 9 of 12 filed.",
    people: [
      {who:"tom", state:"stretched", note:"Running the yard two vans down."},
      {who:"seamus", state:"free", note:"Only installer free {in:2} morning."},
      {who:"aoife", state:"in", note:"Closing the month. Waiting on Dunne."},
      {who:"niamh", state:"in", note:"On the counter. Two credit calls handed up."}
    ]
  },

  /* Agents overnight: id = an agent in AGENT_DEFS (data.js), mins = work it saved */
  agents: [
    {id:"credit", did:"Drafted three chases and sent none. They wait for your yes.", mins:40},
    {id:"ops", did:"Renewed the Xero connection at 02:14, before its token lapsed. 148 invoices posted.", mins:25},
    {id:"stock", did:"Raised two order lines for {in:2}'s jobs. That is PO-4471.", mins:30},
    {id:"visits", did:"Put Séamus on {in:2}'s depot check.", mins:15}
  ],

  clear: ["backups", "payroll", "VAT", "insurance cover", "every connection"],

  /* The voice note. Written for the ear: numbers the way people say them.
     target = a needs id, an area id, or headline | coming | agents | clear.
     {coming} is spoken from the calendar. Lines for needs already handled are skipped. */
  voice: {
    lang: ["en-IE", "en-GB", "en-AU", "en-US"],
    rate: 1,
    script: [
      {target:"headline", text:"Good morning {owner}. Here's your brief for {today}. Two things need you before lunch: the Munster order, and the Ballincollig lease."},
      {target:"po", text:"First, the Munster purchase order. Fourteen thousand, two hundred and eighty euro. That's about four thousand over your sign-off, so it came to you. It covers {in:2}'s jobs at June prices."},
      {target:"lease", text:"Second, Ballincollig. The lease notice closes {in:2}. That depot brings in thirty-eight percent of counter revenue, and the rent is about four percent of that. The landlord emailed new terms last night."},
      {target:"dunne", text:"Then Dunne and Sons. They owe twenty-eight thousand, seventy-four days late, but they're still ordering every week. Liam rang last night asking to spread it out, so the instalment offer is drafted and waiting on you."},
      {target:"inbox", text:"Your inbox. Sixty-three emails came in overnight, and six are worth your time. Brian Hegarty is offering two more years on the lease at the same rent. Dermot wants {in:2}'s delivery moved by a day, and there's room on Van Two. And a customer in Glanmire says the new boiler is knocking. The rest is filed."},
      {target:"messages", text:"On messages. Liam Dunne left that voicemail. McKenna Transport want thirty-day terms on their quote. And Tom has doubled up the crews while Van Four is off the road."},
      {target:"money", text:"On money. Seven thousand three hundred came in overnight, most of it from Casey Builders. Cash collected is up four percent on a normal month. Overdue debt is up eight thousand, nearly all Dunne. And a hundred and forty-eight invoices posted to Xero overnight."},
      {target:"customers", text:"On customers. Enquiries had their best month this year. McKenna Transport came in overnight and scored eighty-two out of a hundred. Riverside accepted the block C quote. And the Kelleher quote in Cobh runs out {in:2} with no reply."},
      {target:"operations", text:"On jobs. Eleven are running late, seven of them at Ballincollig since Van Four went off the road. Séamus has the depot check, and the stock order is ready once you approve Munster."},
      {target:"coming", text:"{coming}"},
      {target:"agents", text:"While you slept, the agents put in close to two hours of work. Three chases drafted, the Xero connection renewed before it lapsed, the stock order raised, and Séamus booked for the depot check."},
      {target:"clear", text:"Everything else checked out: backups, payroll, VAT, insurance and every connection. That's you sorted, {owner}."}
    ]
  }
};
