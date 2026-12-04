/* The operational modules, in rail order under Operations. Plain JS so the
   Pulse logic can read it. */
export const OPS_AREAS = [
  {id:"control", label:"Control Centre", color:"#087fad"},
  {id:"desk", label:"Customer Desk", color:"#3f9ec4"},
  {id:"jobs", label:"Jobs", color:"#2f8f7a"},
  {id:"schedule", label:"Scheduling", color:"#7a6fc4"},
  {id:"measure", label:"Measurements", color:"#58b9e0"},
  {id:"quotes", label:"Quotes and payments", color:"#4f9a5d"},
  {id:"workshop", label:"Manufacturing", color:"#c08a2e"},
  {id:"supply", label:"Suppliers", color:"#8a8f96"},
  {id:"performance", label:"Performance", color:"#12566a"}
];
export const OPS_IDS = OPS_AREAS.map(a => a.id);
