// Original vector hands, drawn as paths rather than emoji (the app-wide icon
// normalizer converts unrecognized emoji to the insect logo).
const drawings = {
 rock: {
  color:'#e83531',light:'#ff9874',dark:'#4b101c', path:'M17 45 13 32Q10 26 15 23L19 22V15Q19 10 24 10T29 15V12Q29 7 34 7T39 12V15Q39 10 44 10T49 15V21Q53 18 56 22L58 34Q58 43 49 49L46 57H24L23 51Z',
  lines:'M19 22 29 25V15M29 25 39 25V15M39 25 49 25V21M17 31Q22 28 28 32L36 40M24 50Q34 52 46 50'
 },
 scissors:{
  color:'#e9b62e',light:'#fff0a3',dark:'#684119', path:'M22 57 20 49Q13 45 12 37L12 31Q12 25 17 25Q21 25 24 33L18 12Q17 6 22 5Q27 4 29 10L35 27 40 8Q42 2 47 4Q52 6 50 12L45 31Q49 27 53 30Q56 32 55 39L52 48 47 57Z',
  lines:'M24 33 29 38Q34 40 37 36M35 27 32 32M45 31 42 40M20 47Q31 51 48 48'
 },
 paper:{
  color:'#289bdc',light:'#9ae8ff',dark:'#092854', path:'M22 57 20 49Q15 45 11 38L5 29Q2 24 6 21Q10 18 14 23L20 30 18 11Q18 6 23 6T28 11L29 25 29 6Q29 2 34 2T39 6L39 25 41 9Q42 4 46 5T50 11L48 29 52 17Q54 12 58 14T61 20L56 38Q54 46 48 51L46 57Z',
  lines:'M20 30Q22 38 30 41M29 25 30 31M39 25 39 31M48 29 47 34M21 49Q34 52 48 49'
 }
};
const ns='http://www.w3.org/2000/svg';
let drawingId=0;
export function battleHandArt(hand,doc=document){
 const data=drawings[hand];if(!data)return null;
 const svg=doc.createElementNS(ns,'svg');
 const add=(parent,tag,attrs)=>{const e=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);parent.append(e);return e;};
 for(const [k,v] of Object.entries({viewBox:'0 0 88 88',class:'rpsHandDrawing','aria-hidden':'true',focusable:'false','data-hand-art':hand}))svg.setAttribute(k,v);
 // IDs must be unique because the tutorial, control buttons and revealed hands
 // can coexist in the same document. Keep every paint server self-contained.
 const id='mvHand'+(++drawingId)+'-';
 const defs=add(svg,'defs',{});
 const gradient=(name,stops,attrs={x1:'0%',y1:'0%',x2:'100%',y2:'100%'})=>{
   const g=add(defs,'linearGradient',{id:id+name,...attrs});
   stops.forEach(([offset,color])=>add(g,'stop',{offset,'stop-color':color}));
   return 'url(#'+id+name+')';
 };
 const metal=gradient('metal',[['0%','#fffdf0'],['19%','#c5bdac'],['34%','#786d5c'],['53%','#f6e0b2'],['76%','#746449'],['100%','#e9c987']]);
 const core=gradient('core',[['0%',data.light],['32%',data.color],['66%',data.dark],['100%','#111722']]);
 const steel=gradient('steel',[['0%','#ffffff'],['22%','#e9edf0'],['48%','#b2bdc8'],['68%','#536471'],['83%','#f0f2ec'],['100%','#7c8791']],{x1:'10%',y1:'0%',x2:'88%',y2:'100%'});
 const highlight=gradient('light',[['0%','#fffdf5'],['48%',data.light],['100%',data.color]]);
 // Faceted hexagonal badge with brushed-metal rim and illuminated inner edge.
 add(svg,'path',{d:'M27 4H61L83 26V61L61 83H27L5 61V26Z',fill:'#080c13',stroke:'#07080b','stroke-width':'2.5'});
 add(svg,'path',{d:'M28 6H60L81 27V60L60 81H28L7 60V27Z',fill:metal,stroke:'#cbb58b','stroke-width':'1.2','data-part':'bezel'});
 add(svg,'path',{d:'M30 11H58L76 29V58L58 76H30L12 58V29Z',fill:core,stroke:'#181b21','stroke-width':'2','data-part':'core','data-color':data.color});
 add(svg,'path',{d:'M30 13H58L74 30M14 57 30 74H58L74 58',fill:'none',stroke:highlight,'stroke-width':'1.5','stroke-linecap':'round',opacity:'.85'});
 // A pair of angular inlaid fins behind the gesture, not additional fingers.
 add(svg,'path',{d:'M17 28 29 17 25 28 17 36ZM71 60 59 71 63 60 71 52Z',fill:data.light,opacity:'.45'});
 add(svg,'path',{d:'M16 44 20 40V48ZM72 44 68 40V48Z',fill:'#fff9e7',opacity:'.8'});
 const handLayer=add(svg,'g',{transform:'translate(12 11) scale(1)'});
 add(handLayer,'path',{d:data.path,fill:'#0a1018',stroke:'#0a1018','stroke-width':'6','stroke-linejoin':'round',transform:'translate(0 2)'});
 add(handLayer,'path',{d:data.path,fill:steel,stroke:'#111c28','stroke-width':'2.8','stroke-linejoin':'round','data-part':'gesture'});
 add(handLayer,'path',{d:data.lines,fill:'none',stroke:'#34414d','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round'});
 add(handLayer,'path',{d:'M24 51Q33 53 46 50L45 57H24Z',fill:data.dark,stroke:'#131c25','stroke-width':'1.1'});
 add(handLayer,'path',{d:'M26 52 36 53 44 51',fill:'none',stroke:data.light,'stroke-width':'1.5','stroke-linecap':'round'});
 // Small metallic bevel and edge spark, static for reduced-motion users.
 add(svg,'path',{d:'M26 8 27 5 29 8 33 10 29 12 27 17 25 12 21 10Z',fill:'#fff9df',opacity:'.9'});
 return svg;
}
export function battleSoundArt(enabled,doc=document){
 const svg=doc.createElementNS(ns,'svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',class:'rpsSoundDrawing','aria-hidden':'true',focusable:'false',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
 const path=doc.createElementNS(ns,'path');path.setAttribute('d','M3 9h4l5-4v14l-5-4H3z '+(enabled?'M15 8q5 4 0 8M18 5q8 7 0 14':'M15 9l6 6m0-6-6 6'));svg.append(path);return svg;
}
