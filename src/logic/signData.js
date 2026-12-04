/* Signatures (Work › Signatures): seed data for the sign-off tab.
   Quotation acceptance, work order checklists and supplier orders for Rathmines Glass.
   Everything is fictional and every signature is simulated: nothing is emailed and nothing binds.
   Times are minutes before the page loads, so the demo always reads as recent. */

const D = 1440, H = 60;

/* Who is signed in. Envelopes with this email show "Your turn to sign". */
export const SIGN_ME = { name: "Ali", email: "ali@rathminesglass.example.ie" };

/* One colour per signer, in the order they are added. Muted enough to read on dark and light. */
export const SIGN_COLORS = ["#5b8def", "#d98a3a", "#a07ad6", "#2fa39a"];

/* Shown in the audit trail next to each signer's address. */
export const SIGN_WHERE = "Dublin, IE (simulated)";

/* Closing clauses every seeded document shares. */
export const SIGN_COMMON_CLAUSES = [
  ["Changes", "Any change to sizes, glass, price or dates is confirmed in writing before the workshop or a supplier acts on it."],
  ["Job record", "This document sits beside the job record. The office records acceptance, deposits and completion on the job itself."],
  ["Demo document", "This is a fictional document in a demonstration. Signatures on it are simulated and bind nobody."]
];

/* Documents render as real pages. `sides` label the two signature columns; `org`/`addr` set the letterhead. */
export const SIGN_DOCS = {
  "quote-acceptance": {
    title: "Quotation sign-off, QU-1046", ref: "QU-1046", org: "MIRRORS DUBLIN", addr: "Rathmines, Dublin 6",
    intro: "Quotation QU-1046 from Mirrors Dublin, part of Rathmines Glass, to Studio Ten Yoga, Blackrock, for a six metre mirror wall in four panels. Signing below accepts the quotation.",
    sides: ["For Rathmines Glass", "Accepted for Studio Ten Yoga"],
    clauses: [
      ["Scope", "Four 6 mm mirror panels with flat polished edges, fixed to the first floor wall as one continuous run."],
      ["Price", "€2,880 including VAT at 13.5%. Illustrative pricing."],
      ["Deposit and balance", "A deposit of €1,440 before the workshop starts. The balance is due on completion."],
      ["Access", "Fitting on a Sunday or before 07:00, with the first floor clear and lit."]
    ]
  },
  "kavanagh": {
    title: "Quotation acceptance, QU-1047", ref: "QU-1047", org: "SLIM GLAZE HERITAGE", addr: "Rathmines, Dublin 6",
    intro: "Quotation QU-1047 from Slim Glaze Heritage, part of Rathmines Glass, to Sinéad Kavanagh, Highfield Road, Rathgar, for slim double glazing to six sashes.",
    sides: ["For Rathmines Glass", "Accepted by the customer"],
    clauses: [
      ["Scope", "Six slim double glazed units fitted into the existing timber sashes after restoration."],
      ["Price", "€5,400 including VAT at 13.5%. Illustrative pricing."],
      ["Deposit and balance", "A deposit of €2,700 before the workshop starts. The balance is due on completion."]
    ]
  },
  "work-order": {
    title: "Work order checklist, RG-1047", ref: "WO-1047",
    intro: "Work order for the Kavanagh job: six slim heritage units made in Dublin 22. Each check below is confirmed before the units leave the rack.",
    sides: ["Office, Rathmines Glass", "Workshop, Rathmines Glass"],
    clauses: [
      ["Measurements", "Cut sizes match the approved measurement revision on the job record."],
      ["Materials", "6 mm slim spacer bar received from the heritage unit supplier and checked against the order."],
      ["Assembly", "Units assembled, sealed and left to cure. Each unit is labelled with its window."],
      ["Quality check", "Sizes, seals, marks and spacer lines inspected. Any remake is raised before fitting is booked."]
    ]
  },
  "supplier-po": {
    title: "Supplier order approval, SO-501", ref: "SO-501",
    intro: "Purchase order from Rathmines Glass to the Specialist Toughening Partner for job RG-1048, Oakfield Interiors, Thomas Street.",
    sides: ["Raised by, Rathmines Glass", "Approved for Rathmines Glass"],
    clauses: [
      ["Item", "One toughened shopfront pane, 2380 x 2140, 10 mm, arrissed edges."],
      ["Cost", "€940 excluding VAT. Illustrative figure."],
      ["Required by", "Wednesday 11 November, delivered to the Dublin 22 workshop."],
      ["On delivery", "Check size, edge work and the toughening stamp before signing the delivery docket."]
    ]
  },
  "fitting": {
    title: "Fitting completion sheet, RG-1056", ref: "FC-1056",
    intro: "Completion record for four replacement double glazed units fitted for Tom Gallagher.",
    sides: ["Fitted for Rathmines Glass", "Customer"],
    clauses: [
      ["Work done", "Four misted units removed and replaced. Beads and seals made good."],
      ["Site", "Old glass removed from site and the work area cleared."],
      ["Balance", "The balance of €860 is due on completion."]
    ]
  },
  "access": {
    title: "Out of hours fitting access, Studio Ten Yoga", ref: "AC-1046", org: "MIRRORS DUBLIN", addr: "Rathmines, Dublin 6",
    intro: "Access arrangement between Rathmines Glass and Studio Ten Yoga for fitting the mirror wall outside class hours.",
    sides: ["For Rathmines Glass", "For Studio Ten Yoga"],
    clauses: [
      ["Time", "Sunday, or a weekday arrival before 07:00, agreed at least three working days ahead."],
      ["Keys", "A named studio contact opens the unit and stays reachable while the crew is on site."],
      ["Protection", "Floors are covered along the route from the door to the wall."]
    ]
  },
  "heritage": {
    title: "Heritage works confirmation, RG-1044", ref: "HW-1044", org: "SLIM GLAZE HERITAGE", addr: "Rathmines, Dublin 6",
    intro: "Confirmation between Slim Glaze Heritage and Brian O'Neill for slim glazing to three sashes at a protected structure on Belgrave Road.",
    sides: ["For Rathmines Glass", "Property owner"],
    clauses: [
      ["Original joinery", "The original sashes are retained. Any rot found on opening is reported before further work."],
      ["Consent", "The owner confirms any consent needed for a protected structure is their responsibility and is in hand."],
      ["Appearance", "Slim spacer bar and putty finish, matched to the existing glazing lines."]
    ]
  },
  "quote": {
    title: "Quotation acceptance form", ref: "QA-FORM",
    intro: "Standard acceptance form from Rathmines Glass. Signing below accepts the quotation it is attached to.",
    sides: ["For Rathmines Glass", "Accepted by the customer"],
    clauses: [
      ["Scope", "The units, mirrors or panels listed on the attached quotation."],
      ["Price", "As quoted, including VAT at the rate shown, valid for 30 days."],
      ["Deposit and balance", "The deposit is due before the workshop or a supplier order starts. The balance is due on completion."]
    ]
  }
};

/* What "From Canvas" offers. `doc` points at SIGN_DOCS. */
export const SIGN_CANVAS_PICKS = [
  { name: "Quotation acceptance form.pdf", where: "Templates", meta: "2 pages", doc: "quote" },
  { name: "Work order checklist RG-1047.pdf", where: "Job paperwork / RG-1047 Kavanagh", meta: "2 pages", doc: "work-order" },
  { name: "Supplier order SO-501.pdf", where: "Supplier orders", meta: "2 pages", doc: "supplier-po" },
  { name: "Fitting completion sheet.pdf", where: "Templates", meta: "2 pages", doc: "fitting" }
];

const ALI = { name: "Ali", email: "ali@rathminesglass.example.ie", me: true };
const DANIELLE = { name: "Danielle", email: "danielle@rathminesglass.example.ie" };
const MARK = { name: "Mark Doyle", email: "mark@rathminesglass.example.ie" };
const PHIL = { name: "Phil", email: "phil@rathminesglass.example.ie" };

/* Envelopes in the Sent list, newest work first. `party` is the signature column (0 left, 1 right). */
export const SIGN_ENVELOPES = [
  { id: "env-studio", title: "Quotation sign-off, Studio Ten Yoga", doc: "quote-acceptance", status: "waiting", sentAgo: 3 * D + 2 * H,
    message: "Hi, here is the quotation for the mirror wall. Sign where marked if you are happy to go ahead. Ali",
    signers: [
      { ...ALI, party: 0, state: "signed", signedAgo: 3 * D + 2 * H - 4 },
      { name: "Studio Ten Yoga", email: "studio.ten@example.ie", party: 1, state: "viewed", viewedAgo: D + 3 * H }
    ] },
  { id: "env-workorder", title: "Work order checklist, Kavanagh slim units", doc: "work-order", status: "waiting", sentAgo: 5 * H,
    message: "Ali, the work order checklist is ready. Countersign once you have matched it to the job. Mark",
    signers: [
      { ...MARK, party: 1, state: "signed", viewedAgo: 4 * H + 30, signedAgo: 4 * H },
      { ...ALI, party: 0, state: "waiting" }
    ] },
  { id: "env-access", title: "Studio Ten out of hours access", doc: "access", status: "draft", editedAgo: 2 * D + 4 * H, signers: [] },
  { id: "env-heritage", title: "Heritage works confirmation, O'Neill", doc: "heritage", status: "draft", editedAgo: D + 6 * H,
    message: "Brian, one page to confirm the approach to your sashes before we order. Danielle",
    signers: [
      { ...DANIELLE, party: 0, state: "waiting" },
      { name: "Brian O'Neill", email: "brian.oneill@example.ie", party: 1, state: "waiting" }
    ] },
  { id: "env-po", title: "Supplier order SO-501, toughened pane", doc: "supplier-po", status: "signed", sentAgo: 10 * D,
    message: "Please approve the toughened pane order for Oakfield. Danielle",
    signers: [
      { ...DANIELLE, party: 0, state: "signed", signedAgo: 10 * D - 10 },
      { ...ALI, party: 1, state: "signed", signedAgo: 10 * D - 90 }
    ] },
  { id: "env-kavanagh", title: "Quotation acceptance, Kavanagh", doc: "kavanagh", status: "signed", sentAgo: 13 * D,
    message: "Sinéad, the quotation for your six sashes. Danielle",
    signers: [
      { ...DANIELLE, party: 0, state: "signed", signedAgo: 13 * D - 8 },
      { name: "Sinéad Kavanagh", email: "sinead.kavanagh@example.ie", party: 1, state: "signed", viewedAgo: 11 * D + 4 * H, signedAgo: 10 * D + 2 * H }
    ] },
  { id: "env-fitting", title: "Fitting completion, Gallagher", doc: "fitting", status: "signed", sentAgo: 6 * D,
    message: "Completion sheet for the four units fitted. Phil",
    signers: [
      { ...PHIL, party: 0, state: "signed", signedAgo: 6 * D - 5 },
      { name: "Tom Gallagher", email: "tom.gallagher@example.ie", party: 1, state: "signed", viewedAgo: 6 * D - 20, signedAgo: 6 * D - 26 }
    ] }
];
