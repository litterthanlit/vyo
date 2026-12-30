import { createRequire } from "node:module"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { launchChromium } from "../../../.cursor/skills/vyo/tools/lib/browser.mjs";
import { SHAPES } from "../../2026-12-30-reads-draws/shapes.mjs";
const H=path.dirname(fileURLToPath(import.meta.url));
const K="#0b0b0c",G="#35b47c",B="#3b82f6",P="#f5a9cb",R="#e03c4e",Y="#f3c843",C="#2350f0",O="#ff6a2b",W="#f3f1ea";
const p=(c,...a)=>`<path fill="${c}" d="M${a.map(q=>q.join(" ")).join("L")}z"/>`;
const r=(c,x,y,w,h=w)=>`<rect fill="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const s=(c,k,x,y,z)=>`<path fill="${c}" transform="translate(${x} ${y}) scale(${z/24})" d="${SHAPES[k]}"/>`;
const I=[
["1 slab + growing tiles", p(K,[0,2],[8,2],[13,24],[5,24])+r(P,13,19,5)+r(B,15,12,7)+r(G,17,2,10)],
["1b slab, tiles touching foot", p(K,[1,1],[9,1],[16,24],[8,24])+r(R,13,18,6)+r(B,16,11,7)+r(G,19,1,10)],
["1c three equal tiles", p(K,[0,0],[8,0],[14,24],[6,24])+r(P,14,16,8)+r(B,17,8,8)+r(G,20,0,8)],
["2 slashes in one tile", r(G,0,0,24)+p(K,[2.5,4],[8.5,4],[13,20],[7,20])+p(K,[15.5,4],[21.5,4],[17,20],[13.6,20],[12.2,15.5])],
["2b quote leaned into V", p(K,[0,1],[9,1],[12.5,23],[8.5,23])+p(G,[15,1],[24,1],[15.5,23],[13.1,23])],
["2c quote, both ink", p(K,[0,2],[10.4,2],[11.6,22],[8,22])+p(K,[13,2],[23.4,2],[15.4,22],[11.8,22].map((v,i)=>i?v:12.6))],
["3 punctuation word tiles", r(G,0,8,9)+r(B,9.5,8,9)+r(P,19,8,9)+s(K,"\\",0,8,6)+s(K,"/",3.4,8,6)+s(K,"(",18.5,9,7)+s(K,")",21.5,9,7)],
["4 lines to solid", [0,1,2,3].map(i=>p(K,[1+i*2,1+i*6],[9+i*2,1+i*6],[10+i*2+.17,4.5+i*6],[2+i*2+.17,4.5+i*6])).join("")+p(G,[19,1],[27,1],[18.8,22.5+0],[14.5,22.5],[12.9,18.0])],
["4b indented rows", [0,1,2,3].map(i=>r(K,i*3,i*6,8,5)+(i<3?r([G,B,P][i],20-i*3,i*6,8,5):r(R,14,18,5,5))).join("")],
["5 v cut from o", `<path fill="${K}" d="M12 0A12 12 0 1 1 11.99 0z"/>`+p(W,[1,-1],[6,-1],[12,14],[18,-1],[23,-1],[14.5,20],[9.5,20])],
["5b o with notch + dot", `<path fill="${K}" d="M12 14L4.5 2.6A12 12 0 1 0 19.5 2.6z"/>`+`<circle cx="12" cy="3.4" r="3.2" fill="${O}"/>`],
["6 fold / open sheet", p(K,[0,0],[11,6],[11,24],[0,18])+p(G,[12,6],[23,0],[23,18],[12,24])],
["7 prompt turned down", p(K,[0,3],[7,3],[12,11],[17,3],[24,3],[15,18],[9,18])+r(O,7.5,20,9,4)],
["8 negative V", r(K,0,0,24)+p(W,[3,0],[8.5,0],[12,14],[15.5,0],[21,0],[15,24],[9,24])+p(G,[8.5,0],[15.5,0],[12,14])],
["9 slash + quarter disc", p(K,[0,2],[8,2],[14,22],[6,22])+`<path fill="${G}" d="M14.5 2H26A18 18 0 0 1 14.5 22z"/>`],
["10 v tile stop", p(K,[0,4],[7,4],[11,16],[15,4],[22,4],[14.5,24],[7.5,24])+r(O,18,18,6)],
["11 y as slash+short", p(K,[2,0],[9,0],[13,10.5],[9.5,19.3])+p(K,[15,0],[22,0],[12,24],[5,24])],
["12 one-piece stepped V", p(K,[0,0],[8,0],[8,6],[10,6],[10,12],[14,12],[14,6],[16,6],[16,0],[24,0],[24,6],[22,6],[22,12],[20,12],[20,18],[18,18],[18,24],[6,24],[6,18],[4,18],[4,12],[2,12],[2,6],[0,6])],
["13 half ink half tile", r(K,0,0,12,24)+r(G,12,0,12,24)+p(W,[2,4],[7.5,4],[12,16],[12,20.6],[8.6,20.6])+p(K,[16.5,4],[22,4],[15.4,20.6],[12,20.6],[12,16])],
["14 brackets hold a v", s(K,"[",-3,2,20)+s(K,"]",11,2,20)+p(G,[8.5,7],[12,7],[14,13.5],[16,7],[19.5,7],[15.8,17],[12.2,17])],
["15 shelf: V as sheet corner", p(K,[0,0],[12,24],[24,0])+r(G,8,0,8,8)],
["16 bang-shaped wedges", p(K,[1,0],[11,0],[11,24],[7.5,24])+p(B,[13,0],[23,0],[16.5,24],[13,24])],
];
const html=`<body style="margin:0;background:${W};font:15px sans-serif;width:1800px"><div style="display:grid;grid-template-columns:repeat(6,1fr)">`+I.map(([n,g])=>`<div style="padding:24px"><svg viewBox="-2 -2 32 28" width="220">${g}</svg><br><svg viewBox="-2 -2 32 28" width="18">${g}</svg> ${n}</div>`).join("");
const b=await launchChromium();const g=await b.newPage({viewport:{width:1800,height:1240}});await g.setContent(html);await g.screenshot({path:path.join(H,"round-1.png")});await b.close();
