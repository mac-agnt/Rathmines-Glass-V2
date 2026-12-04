/* Seed data for Work › Canvas (pages, sheets, trackers, pipelines and files).
   Rathmines Glass paperwork: quotation sign-off, work order checklists and supplier orders.
   All people, customers, figures and documents are fictional. */

/* People who own or edit things. "me" is whoever is signed in. */
export const CANVAS_PEOPLE = {
  me:       {name:"Ali", short:"Me", initials:"AL", tint:"var(--accent)"},
  danielle: {name:"Danielle", short:"Danielle", initials:"DA", tint:"#c8b4f0"},
  mark:     {name:"Mark Doyle", short:"Mark Doyle", initials:"MD", tint:"#a8c7ff"},
  niamh:    {name:"Niamh Ryan", short:"Niamh Ryan", initials:"NR", tint:"#cfe08f"},
  sean:     {name:"Sean Byrne", short:"Sean Byrne", initials:"SB", tint:"#a8e0c0"},
  uploaded: {name:"Uploaded", short:"Uploaded", initials:"", tint:""},
  signed:   {name:"Signatures", short:"Signatures", initials:"", tint:""}
};

export const CANVAS_FOLDERS = [
  {id:"clients", name:"Job paperwork", parent:null},
  {id:"cedar", name:"RG-1042 Cedar Lane Dental", parent:"clients"},
  {id:"oakfield", name:"RG-1048 Oakfield Interiors", parent:"clients"},
  {id:"kavanagh", name:"RG-1047 Kavanagh", parent:"clients"},
  {id:"os", name:"Office", parent:null},
  {id:"quoting", name:"Quotations", parent:"os"},
  {id:"accounts", name:"Accounts", parent:"os"},
  {id:"hr", name:"People", parent:"os"},
  {id:"sites", name:"Workshop and studio", parent:null},
  {id:"workshop", name:"Dublin 22 workshop", parent:"sites"},
  {id:"studio", name:"Rathmines studio", parent:"sites"},
  {id:"compliance", name:"Health and safety", parent:null},
  {id:"suppliers", name:"Supplier orders", parent:null},
  {id:"signed", name:"Signed documents", parent:null},
  {id:"templates", name:"Templates", parent:null}
];

/* kind: page | sheet | tracker | pipeline | pdf | image | file
   access: me (only me) | people (n people) | company | public (link) | records
   ago: minutes since the last activity. live: who has it open right now. */
export const CANVAS_DOCS = [
  {id:"d-cedar", title:"Quotation sign-off: Cedar Lane Dental mirrors", kind:"page", folder:"cedar", owner:"me", access:"people", people:2, ago:38, shared:true, live:["danielle"]},
  {id:"d-workorder", title:"Work order checklist: Kavanagh slim units", kind:"tracker", folder:"kavanagh", owner:"mark", access:"company", ago:95, shared:true, live:["mark"]},
  {id:"d-oakfield", title:"Oakfield shopfront: supplier delay", kind:"page", folder:"oakfield", owner:"danielle", access:"company", ago:150, shared:true},
  {id:"d-po", title:"Supplier PO SO-501: toughened pane", kind:"sheet", folder:"suppliers", owner:"danielle", access:"company", ago:60 * 5, shared:true, starred:true},
  {id:"d-pipeline", title:"Heritage and studio work", kind:"pipeline", folder:"studio", owner:"niamh", access:"company", ago:60 * 20, starred:true, shared:true},
  {id:"d-monthend", title:"Month-end close checklist", kind:"tracker", folder:"accounts", owner:"danielle", access:"company", ago:60 * 26, shared:true},
  {id:"d-quote", title:"Glass pricing calculator", kind:"sheet", folder:"quoting", owner:"me", access:"company", ago:60 * 28, starred:true},
  {id:"d-stock", title:"Workshop stock count", kind:"sheet", folder:"workshop", owner:"mark", access:"company", ago:60 * 24 * 2, shared:true},
  {id:"d-playbook", title:"Deposits and balances: how we follow up", kind:"page", folder:"accounts", owner:"danielle", access:"company", ago:60 * 24 * 5, shared:true},
  {id:"d-vans", title:"Van running costs 2026", kind:"sheet", folder:"accounts", owner:"me", access:"people", people:2, ago:60 * 24 * 6},
  {id:"f-cedar-measure", title:"Cedar Lane Dental measure-up notes.pdf", kind:"pdf", folder:"cedar", owner:"uploaded", access:"records", ago:60 * 24 * 5, size:"412 KB", pages:2,
   body:["Three surgery walls measured for full-width mirrors above the worktops. Surgery 3 needs a socket cut-out.",
     "6 mm mirror, flat polished edges, fixed with mirror adhesive. Two people on site with suction lifters."]},
  {id:"f-so501", title:"Toughening order confirmation SO-501.pdf", kind:"pdf", folder:"suppliers", owner:"uploaded", access:"records", ago:60 * 24 * 10, size:"188 KB", pages:1,
   body:["One toughened shopfront pane, 2380 x 2140, 10 mm, arrissed edges. Confirmed for Wednesday 11 November.",
     "The pane had not arrived by the required date. The job record carries the exception."]},
  {id:"f-aftercare", title:"Slim heritage glazing aftercare.pdf", kind:"pdf", folder:"studio", owner:"niamh", access:"public", ago:60 * 24 * 18, size:"240 KB", pages:2,
   body:["Looking after slim double glazed units in restored timber sashes: ventilation, paint lines and what to check each autumn.",
     "Condensation between the panes is not expected. Ring the office if you see any."]},
  {id:"f-safety", title:"Glass handling and lifting notes.pdf", kind:"pdf", folder:"compliance", owner:"uploaded", access:"records", ago:60 * 24 * 55, size:"1.1 MB", pages:5,
   body:["Two person lift for any unit over 25 kg. Gloves and forearm guards for loading and unloading.",
     "Suction lifters are checked before each use and logged monthly."]},
  {id:"f-signed-quote", title:"Quotation acceptance, Kavanagh (simulated signature).pdf", kind:"pdf", folder:"signed", owner:"signed", access:"records", ago:60 * 24 * 10, size:"164 KB", pages:2,
   body:["Acceptance of the slim double glazing quotation for six sashes at Highfield Road. Demo document with simulated signatures."]},
  {id:"f-signed-po", title:"Supplier order approval SO-501 (simulated signature).pdf", kind:"pdf", folder:"signed", owner:"signed", access:"records", ago:60 * 24 * 10, size:"98 KB", pages:1,
   body:["Office approval of the toughened pane order for RG-1048. Demo document with simulated signatures."]},
  {id:"d-tpl-proposal", title:"Quotation cover letter", kind:"page", folder:"templates", owner:"me", access:"company", ago:60 * 24 * 34},
  {id:"d-tpl-survey", title:"Measure-up sheet", kind:"page", folder:"templates", owner:"sean", access:"company", ago:60 * 24 * 41, shared:true},
  {id:"d-tpl-costing", title:"Job costing sheet", kind:"sheet", folder:"templates", owner:"me", access:"company", ago:60 * 24 * 48},
  {id:"d-onboarding", title:"New glazier: first week", kind:"page", folder:"hr", owner:"danielle", access:"company", ago:60 * 24 * 13, shared:true},
  {id:"b-prices-old", title:"Price book 2025", kind:"sheet", folder:"quoting", owner:"me", access:"company", ago:60 * 24 * 9, binned:true},
  {id:"b-xmas", title:"Christmas closing dates, draft", kind:"page", folder:"", owner:"danielle", access:"company", ago:60 * 24 * 3, binned:true, shared:true}
];

/* Page contents. Each block: [type, text, checked]. Types: h1 h2 h3 p bullet number todo quote callout divider */
export const CANVAS_PAGES = {
  "d-cedar": [
    ["callout","Measurements are approved and the customer has asked for the price. The quotation has not been prepared yet."],
    ["h2","Before it goes out"],
    ["todo","Measurements approved on the job record", true],
    ["todo","Socket cut-out in surgery 3 priced as its own line", false],
    ["todo","Two person fitting and travel included", false],
    ["todo","Danielle or Ali approves the quotation in Pulse", false],
    ["h2","What the customer said"],
    ["quote","We have a painter booked and need to confirm. Can you let us know today?"],
    ["p","Pricing in this demo is illustrative. Nothing is sent without approval."]
  ],
  "d-oakfield": [
    ["callout","The toughened shopfront pane was required on Wednesday and has not arrived."],
    ["h2","What to do today"],
    ["todo","Ring the toughening supplier for a firm date", false],
    ["todo","Tell the shop owner what has changed", false],
    ["todo","Hold the fitting crew until the pane is received", false],
    ["h2","Order"],
    ["bullet","SO-501, one pane, 2380 x 2140, 10 mm toughened"],
    ["bullet","Large unit: glass rack van and suction lifters for fitting"]
  ],
  "d-playbook": [
    ["p","How the office follows up money. Pulse drafts the messages; a person approves each one. Payments in Xero and Square are simulated in this demo."],
    ["h2","Deposits"],
    ["number","Accepted quotation: the deposit is requested the same day."],
    ["number","Due date passed: a callback task goes to the office."],
    ["number","The workshop does not start until the deposit is confirmed."],
    ["h2","Balances"],
    ["number","Installation completed: the balance is requested."],
    ["number","Overdue: ring first, then send the approved reminder."],
    ["divider"],
    ["p","Emergency work can be released without a deposit only with a named approval and a reason."]
  ],
  "d-onboarding": [
    ["p","What a new glazier needs in the first week, in the order they need it."],
    ["h2","Day one"],
    ["todo","Van keys and the Pulse glazier view on their phone", false],
    ["todo","Safety pass copied into Health and safety", false],
    ["todo","Shadow Phil on two measure-ups", false],
    ["h2","By Friday"],
    ["todo","First measure-up submitted and reviewed", false],
    ["todo","Workshop walk-through with Mark", false]
  ],
  "d-tpl-proposal": [
    ["h2","Scope"],
    ["p","What we will measure, make and fit, opening by opening."],
    ["h2","Price"],
    ["p","The price, VAT rate, deposit and balance."],
    ["h2","Programme"],
    ["p","Workshop or supplier time, fitting date and what we need from the customer."],
    ["h2","Terms"],
    ["p","Valid for 30 days. Work starts once the deposit is received."]
  ],
  "d-tpl-survey": [
    ["p","Fill this in on site. Photos go on the job record."],
    ["h2","Property"],
    ["bullet","Address, parking and access"],
    ["bullet","Protected structure or conservation area"],
    ["h2","Each unit"],
    ["bullet","Width, height and quantity"],
    ["bullet","Glass, thickness, spacer and edge"],
    ["bullet","Shape or template needed"],
    ["h2","Fitting"],
    ["p","Crew, equipment and anything that could stop the day."]
  ],
  "b-xmas": [
    ["p","Draft only. Last fitting day before Christmas and first day back to be agreed with the workshop."]
  ],
  "t-meeting": [
    ["p","Date, time and who was there."],
    ["h2","Decisions"],
    ["bullet",""],
    ["h2","Actions"],
    ["todo","", false]
  ]
};

/* Sheets. rows: first row first; strings starting with = are formulas.
   fmt: per-column number format (eur | pct). bold: 1-based rows drawn bold. */
export const CANVAS_SHEETS = {
  "d-quote": [
    {name:"Mirror example", widths:{A:190}, fmt:{E:"eur", F:"eur"}, bold:[1, 10],
     rows:[
       ["Unit","Width mm","Height mm","Qty","Rate per m2","Total"],
       ["Wall mirror 1","2400","1100","1","140","=B2*C2*D2*E2/1000000"],
       ["Wall mirror 2","2150","1100","1","140","=B3*C3*D3*E3/1000000"],
       ["Wall mirror 3","1900","1100","1","140","=B4*C4*D4*E4/1000000"],
       ["Labour, hours","","","8","72","=D5*E5"],
       [],
       ["Subtotal","","","","","=SUM(F2:F5)"],
       ["Materials 10%","","","","","=F7*0.1"],
       ["VAT 13.5%","","","","","=(F7+F8)*0.135"],
       ["Illustrative total","","","","","=F7+F8+F9"]
     ]},
    {name:"Price book", widths:{A:230}, fmt:{B:"eur"}, bold:[1],
     rows:[
       ["Glass, per m2 ex VAT","Rate"],
       ["Clear float","95"],
       ["Low-E double glazed","185"],
       ["Slim heritage double glazed","360"],
       ["Toughened","165"],
       ["Laminated","195"],
       ["Mirror 6 mm","140"],
       ["Bevelled mirror","210"],
       ["Stained or leaded","420"]
     ]}
  ],
  "d-po": [
    {name:"SO-501", widths:{A:190, B:230}, fmt:{D:"eur", E:"eur"}, bold:[1, 4],
     rows:[
       ["Item","Specification","Qty","Unit cost","Total"],
       ["Toughened shopfront pane","2380 x 2140, 10 mm, arrissed","1","940","=C2*D2"],
       [],
       ["Order total ex VAT","","","","=SUM(E2:E2)"],
       [],
       ["Supplier","Specialist Toughening Partner"],
       ["Job","RG-1048 Oakfield Interiors"],
       ["Required by","11 November"],
       ["Status","Confirmed, not received"]
     ]}
  ],
  "d-vans": [
    {name:"2026", widths:{A:150}, fmt:{B:"eur", C:"eur", D:"eur", E:"eur"}, bold:[1, 6],
     rows:[
       ["Van","Fuel","Tolls","Repairs","Total"],
       ["Glass rack van","4120","310","860","=SUM(B2:D2)"],
       ["Van 2","3890","295","240","=SUM(B3:D3)"],
       ["Van 3","3410","180","1120","=SUM(B4:D4)"],
       [],
       ["All vans","=SUM(B2:B4)","=SUM(C2:C4)","=SUM(D2:D4)","=SUM(E2:E4)"]
     ]}
  ],
  "d-stock": [
    {name:"Dublin 22", widths:{A:230}, bold:[1], fmt:{},
     rows:[
       ["Item","Rack","Counted","System","Variance"],
       ["Mirror 6 mm sheet","R1","11","12","=C2-D2"],
       ["Clear float 4 mm sheet","R2","18","18","=C3-D3"],
       ["Warm edge spacer, black, lengths","S1","64","70","=C4-D4"],
       ["Slim heritage spacer, lengths","S2","22","20","=C5-D5"],
       ["Setting blocks, bags","B4","15","15","=C6-D6"],
       ["Mirror adhesive, tubes","B7","26","29","=C7-D7"]
     ]}
  ],
  "d-tpl-costing": [
    {name:"Costing", widths:{A:210}, fmt:{B:"eur", D:"eur"}, bold:[1, 7],
     rows:[
       ["Line","Unit cost","Qty","Total"],
       ["Glass","0","1","=B2*C2"],
       ["Labour, hours","72","0","=B3*C3"],
       ["Supplier items","0","1","=B4*C4"],
       ["Access equipment","0","1","=B5*C5"],
       [],
       ["Job total","","","=SUM(D2:D5)"]
     ]}
  ],
  "b-prices-old": [
    {name:"2025", widths:{A:230}, fmt:{B:"eur"}, bold:[1],
     rows:[["Glass, per m2 ex VAT","Rate"],["Low-E double glazed","176"],["Mirror 6 mm","132"]]}
  ]
};

/* Trackers and pipelines. who: a key of CANVAS_PEOPLE. value: euro, pipelines only. */
export const CANVAS_BOARDS = {
  "d-workorder": {view:"table",
    columns:[{id:"todo", name:"Not started"},{id:"doing", name:"In progress"},{id:"done", name:"Done"}],
    cards:[
      {id:"w1", title:"Deposit confirmed on the job record", col:"done", who:"danielle", due:"Done", tag:"High"},
      {id:"w2", title:"Cut list checked against approved measurements", col:"done", who:"mark", due:"Done", tag:"High"},
      {id:"w3", title:"Slim spacer bar received from the supplier", col:"done", who:"mark", due:"Done", tag:"Medium"},
      {id:"w4", title:"Assemble six slim units", col:"doing", who:"mark", due:"Tomorrow", tag:"High"},
      {id:"w5", title:"Quality check: seals, sizes and marks", col:"todo", who:"mark", due:"Tomorrow", tag:"High"},
      {id:"w6", title:"Label units by window and rack them", col:"todo", who:"sean", due:"Mon", tag:"Medium"},
      {id:"w7", title:"Book the fitting with the customer", col:"todo", who:"me", due:"Mon", tag:"Medium"}
    ]},
  "d-monthend": {view:"table",
    columns:[{id:"todo", name:"Not started"},{id:"doing", name:"In progress"},{id:"done", name:"Done"}],
    cards:[
      {id:"m1", title:"Match Square takings to invoices (simulated)", col:"doing", who:"danielle", due:"27 Nov", tag:"High"},
      {id:"m2", title:"List unpaid deposits and balances", col:"doing", who:"me", due:"27 Nov", tag:"High"},
      {id:"m3", title:"Count workshop stock", col:"todo", who:"mark", due:"30 Nov", tag:"Medium"},
      {id:"m4", title:"Supplier statements against orders", col:"todo", who:"danielle", due:"30 Nov", tag:"Medium"},
      {id:"m5", title:"Remake costs for the month", col:"todo", who:"mark", due:"1 Dec", tag:"Low"}
    ]},
  "d-pipeline": {view:"board",
    columns:[{id:"new", name:"To measure"},{id:"quoted", name:"Quoted"},{id:"talks", name:"Awaiting deposit"},{id:"won", name:"In the workshop"}],
    cards:[
      {id:"p1", title:"Orla Dempsey, fanlight restoration", col:"new", who:"niamh", due:"Date to confirm", value:1250},
      {id:"p2", title:"Paula Keogh, stained-glass stair panel", col:"new", who:"niamh", due:"Measure-up", value:900},
      {id:"p3", title:"Ciarán Lynch, two Victorian sashes", col:"new", who:"me", due:"Enquiry", value:3100},
      {id:"p4", title:"Michael Corrigan, four slim sashes", col:"quoted", who:"me", due:"Draft to approve", value:3860},
      {id:"p5", title:"Brian O'Neill, three slim sashes", col:"talks", who:"danielle", due:"Deposit overdue", value:4020},
      {id:"p6", title:"Sinéad Kavanagh, six slim sashes", col:"won", who:"mark", due:"Due tomorrow", value:5400}
    ]}
};

/* The template gallery. from: a seeded doc whose contents the template copies. */
export const CANVAS_TEMPLATES = [
  {id:"t-page", kind:"page", title:"Blank page", sub:"Write anything. Type / for blocks", blank:true},
  {id:"t-sheet", kind:"sheet", title:"Blank sheet", sub:"Formulas, totals, tabs", blank:true},
  {id:"t-tracker", kind:"tracker", title:"Blank tracker", sub:"Table and board views", blank:true},
  {id:"t-pipeline", kind:"pipeline", title:"Blank board", sub:"Stages you drag cards through", blank:true},
  {id:"t-meeting", kind:"page", title:"Meeting notes", sub:"Who was there, decisions, actions", from:"t-meeting"},
  {id:"t-proposal", kind:"page", title:"Quotation cover letter", sub:"Scope, price, programme, terms", from:"d-tpl-proposal"},
  {id:"t-survey", kind:"page", title:"Measure-up sheet", sub:"Property, units, fitting", from:"d-tpl-survey"},
  {id:"t-costing", kind:"sheet", title:"Job costing", sub:"Glass, labour and a job total", from:"d-tpl-costing"},
  {id:"t-stock", kind:"sheet", title:"Stock count", sub:"Counted against the system", from:"d-stock"},
  {id:"t-checklist", kind:"tracker", title:"Month-end checklist", sub:"Owners, due dates, status", from:"d-monthend"},
  {id:"t-sales", kind:"pipeline", title:"Studio work board", sub:"Measure to workshop, with values", from:"d-pipeline"},
  {id:"t-onboard", kind:"page", title:"Staff onboarding", sub:"The first week, step by step", from:"d-onboarding"}
];
