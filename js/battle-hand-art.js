// Original vector hands, drawn as paths rather than emoji (the app-wide icon
// normalizer converts unrecognized emoji to the insect logo).
const drawings = {
 rock: {
  color:'#e64a43', path:'M17 45 13 32Q10 26 15 23L19 22V15Q19 10 24 10T29 15V12Q29 7 34 7T39 12V15Q39 10 44 10T49 15V21Q53 18 56 22L58 34Q58 43 49 49L46 57H24L23 51Z',
  lines:'M19 22 29 25V15M29 25 39 25V15M39 25 49 25V21M17 31Q22 28 28 32L36 40M24 50Q34 52 46 50'
 },
 scissors:{
  color:'#e9b62e', path:'M22 57 20 49Q13 45 12 37L12 31Q12 25 17 25Q21 25 24 33L18 12Q17 6 22 5Q27 4 29 10L35 27 40 8Q42 2 47 4Q52 6 50 12L45 31Q49 27 53 30Q56 32 55 39L52 48 47 57Z',
  lines:'M24 33 29 38Q34 40 37 36M35 27 32 32M45 31 42 40M20 47Q31 51 48 48'
 },
 paper:{
  color:'#3b91dc', path:'M22 57 20 49Q15 45 11 38L5 29Q2 24 6 21Q10 18 14 23L20 30 18 11Q18 6 23 6T28 11L29 25 29 6Q29 2 34 2T39 6L39 25 41 9Q42 4 46 5T50 11L48 29 52 17Q54 12 58 14T61 20L56 38Q54 46 48 51L46 57Z',
  lines:'M20 30Q22 38 30 41M29 25 30 31M39 25 39 31M48 29 47 34M21 49Q34 52 48 49'
 }
};
const ns='http://www.w3.org/2000/svg';
export function battleHandArt(hand,doc=document){
 const data=drawings[hand];if(!data)return null;
 const svg=doc.createElementNS(ns,'svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 64 64',class:'rpsHandDrawing','aria-hidden':'true',focusable:'false','data-hand-art':hand}))svg.setAttribute(k,v);
 const add=(tag,attrs)=>{const e=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);svg.append(e);};
 add('circle',{cx:'32',cy:'32',r:'30',fill:data.color,stroke:'#fffbef','stroke-width':'1.8'});
 add('path',{d:data.path,fill:'#fff5db',stroke:'#171d23','stroke-width':'2.5','stroke-linejoin':'round'});
 add('path',{d:data.lines,fill:'none',stroke:'#8f613f','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round'});
 return svg;
}
export function battleSoundArt(enabled,doc=document){
 const svg=doc.createElementNS(ns,'svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',class:'rpsSoundDrawing','aria-hidden':'true',focusable:'false',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
 const path=doc.createElementNS(ns,'path');path.setAttribute('d','M3 9h4l5-4v14l-5-4H3z '+(enabled?'M15 8q5 4 0 8M18 5q8 7 0 14':'M15 9l6 6m0-6-6 6'));svg.append(path);return svg;
}
