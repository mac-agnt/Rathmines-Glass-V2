/* Seed data for Work › Calendar: the office diary around the site visits.
   Site visits are not seeded here. They come live from the job records (ops store).
   - series: repeat on ISO weekdays (1 = Monday ... 7 = Sunday)
   - events: day = days from this week's Monday (negative = earlier weeks)
   All people, customers and entries are fictional. */

/* "me" is the office seat the demo opens on (Ali). The other keys match the ops PersonIds. */
export const CAL_PEOPLE = {
  me:       {name:"Ali", initials:"AL", tint:"#8fd0e8"},
  ali:      {name:"Ali", initials:"AL", tint:"#8fd0e8"},
  danielle: {name:"Danielle", initials:"DA", tint:"#c8b4f0"},
  phil:     {name:"Phil", initials:"PH", tint:"#f0c48a"},
  sean:     {name:"Sean Byrne", initials:"SB", tint:"#a8e0c0"},
  aoife:    {name:"Aoife Kelly", initials:"AK", tint:"#f2a7c3"},
  niamh:    {name:"Niamh Ryan", initials:"NR", tint:"#cfe08f"},
  mark:     {name:"Mark Doyle", initials:"MD", tint:"#a8c7ff"},
  liam:     {name:"Liam Walsh", initials:"LW", tint:"#d8cbbd"}
};

/* kind: meeting | call | routine (an agent runs it) | focus (time blocked for work) */
export const CAL_SERIES = [
  {id:"s-brief", title:"Morning briefing", kind:"routine", days:[1,2,3,4,5], start:"07:00", end:"07:30",
   agent:"Operations Agent", note:"Reads the job records overnight and lists what needs the office first."},
  {id:"s-enquiry", title:"Enquiry sweep", kind:"routine", days:[1,2,3,4,5], start:"07:45", end:"08:15",
   agent:"Enquiry Agent", note:"Turns missed calls, overflow notes and new email into callback tasks."},
  {id:"s-standup", title:"Office stand-up", kind:"meeting", days:[1,2,3,4,5], start:"08:30", end:"08:45",
   who:["me","danielle"], place:"Rathmines office"},
  {id:"s-workshop", title:"Workshop call", kind:"call", days:[1,4], start:"09:00", end:"09:20",
   who:["me","mark"], place:"Dublin 22 workshop"},
  {id:"s-dispatch", title:"Tomorrow's dispatch check", kind:"routine", days:[1,2,3,4,5], start:"15:00", end:"15:20",
   agent:"Dispatch Agent", note:"Checks tomorrow's crews, travel and gaps. Proposes changes only; nothing is dispatched without approval."},
  {id:"s-comms", title:"Customer update drafts", kind:"routine", days:[1,2,3,4,5], start:"15:30", end:"15:50",
   agent:"Customer Communications Agent", note:"Drafts updates for jobs that moved today. The office approves each one."},
  {id:"s-quotes", title:"Quotation drafts", kind:"routine", days:[1,2,3,4,5], start:"16:30", end:"17:00",
   agent:"Quotation Agent", note:"Prepares draft quotations from approved measurements. Nothing goes to a customer without approval."}
];

export const CAL_EVENTS = [
  {day:-7, title:"Month-start planning", kind:"meeting", start:"10:00", end:"11:00", who:["me","danielle","mark"], place:"Rathmines office"},
  {day:-3, title:"Glass supplier price review", kind:"call", start:"11:00", end:"11:30", who:["danielle"]},
  {day:0, title:"Week plan: crews and workshop", kind:"meeting", start:"09:30", end:"10:15", who:["me","danielle","mark"], place:"Rathmines office"},
  {day:3, title:"Morning callbacks", kind:"focus", start:"09:30", end:"10:15", who:["me"]},
  {day:3, title:"Ring the toughening supplier", kind:"call", start:"10:30", end:"10:45", who:["danielle"]},
  {day:3, title:"Quotation sign-off", kind:"meeting", start:"16:00", end:"16:30", who:["me","danielle"], place:"Rathmines office"},
  {day:4, title:"Workshop capacity for next week", kind:"meeting", start:"12:00", end:"12:45", who:["me","mark"], place:"Dublin 22 workshop"},
  {day:4, title:"Payments check, Xero and Square (simulated)", kind:"focus", start:"15:50", end:"16:30", who:["me"]},
  {day:7, title:"Heritage unit supplier call", kind:"call", start:"11:00", end:"11:30", who:["me","niamh"]},
  {day:9, title:"Studio and workshop catch-up", kind:"meeting", start:"14:00", end:"14:45", who:["me","niamh","mark"], place:"Rathmines studio"},
  {day:11, title:"Christmas closing dates", kind:"call", start:"11:00", end:"11:30", who:["me","danielle"]}
];

/* All-day checklists on the given weekdays. The first one is already ticked on past days. */
export const CAL_CHECKLISTS = [
  {title:"Van glass racks checked", days:[1,3,5]},
  {title:"Paper diary matched to Pulse", days:[1,2,3,4,5]},
  {title:"Workshop cut list printed", days:[1,2,3,4,5]}
];
