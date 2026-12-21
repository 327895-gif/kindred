// CLUE: seed data only. Replace with API calls in Phase 8. Interests are examples, not a fixed list.
export const INTERESTS = ['Music','Film','Cooking','Astronomy','Fashion','Programming','Gardening','Art','Photography','Games','Writing','Urban exploring']
export const PEOPLE = [
  { id:'p1', name:'Mara', tags:['Music','Film'], hue:265 },
  { id:'p2', name:'Theo', tags:['Astronomy','Programming'], hue:205 },
  { id:'p3', name:'Imani', tags:['Cooking','Gardening'], hue:140 },
  { id:'p4', name:'Jun', tags:['Photography','Urban exploring'], hue:25 },
  { id:'p5', name:'Sol', tags:['Art','Writing'], hue:330 },
  { id:'p6', name:'Dev', tags:['Games','Music'], hue:180 },
  { id:'p7', name:'Lena', tags:['Fashion','Art'], hue:350 },
  { id:'p8', name:'Ode', tags:['Film','Writing'], hue:50 },
]
// CLUE: capacity is set by the host. Display participants/capacity, never "viewers".
export const ROOMS = [
  { id:'r1', title:'Late night listening', host:'Mara', participants:3, capacity:5, tags:['Music'], hue:265 },
  { id:'r2', title:'Sky watching and questions', host:'Theo', participants:2, capacity:6, tags:['Astronomy'], hue:205 },
  { id:'r3', title:'Open mic for writers', host:'Sol', participants:9, capacity:25, tags:['Writing'], hue:330 },
  { id:'r4', title:'Cooking together', host:'Imani', participants:12, capacity:30, tags:['Cooking'], hue:140 },
]
