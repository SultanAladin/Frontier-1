import * as G from '../src/world/floraGeo.js';
const list = {
  branch0: () => G.buildBranchingCoral(101,{depth:4,spread:0.72,flat:false,height:1}),
  branch1: () => G.buildBranchingCoral(202,{depth:5,spread:0.58,flat:true,height:1.2}),
  branch2: () => G.buildBranchingCoral(303,{depth:3,spread:0.95,flat:false,height:0.7}),
  table0: () => G.buildTableCoral(41,2),
  table1: () => G.buildTableCoral(77,3),
  brain0: () => G.buildBrainCoral(13),
  sponge0: () => G.buildTubeSponge(53,6),
  sponge1: () => G.buildTubeSponge(97,3),
  anem0: () => G.buildAnemone(61,24),
  anem1: () => G.buildAnemone(89,34),
  soft0: () => G.buildSoftCoral(19,9),
  kelp0: () => G.buildKelp(31,9),
  kelp1: () => G.buildKelp(43,4.5),
  grass0: () => G.buildSeagrass(7,12),
  rock0: () => G.buildRock(11,2,0.42),
  rock1: () => G.buildRock(29,2,0.30),
  rock2: () => G.buildRock(67,1,0.55),
  plate: () => G.buildPlate(3,1),
  cush0: () => G.buildPincushion(23,18),
};
let tot = 0;
for (const [k,f] of Object.entries(list)) {
  const g = f();
  const tris = g.attributes.position.count/3;
  console.log(k.padEnd(8), String(Math.round(tris)).padStart(7), 'verts', g.attributes.position.count);
  tot += tris;
}
console.log('total unique tris', Math.round(tot));
