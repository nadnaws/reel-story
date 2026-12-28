// Public stills reviewed against the film and its TMDB originals. Keep the
// proxy's allowlist in sync with this catalogue, never with a title search.
const stills = new Map([
  // Forge (2025), Jing Ai Ng. Still 1 duplicates the 4K TMDB image.
  // Frame out the letterbox bars and leave the faces beside the poster.
  ['1288229', [0.58,0.32,0.58].map((x,i)=>({
    src:'https://miseenscenecompany.com/assets/images/forge/still-'+(i+2)+'.jpg',
    crop:{x,y:0.5,zoom:1.13}
  }))]
]);
const approved = new Set([...stills.values()].flat().map(x=>x.src));

function fanartImage(url) {
  return /^https:\/\/assets\.fanart\.tv\/(?:fanart|preview)\/movies\/([1-9]\d*)\/(moviebackground|movieposter)\/[\w.-]+\.(?:jpg|png)$/.exec(url);
}
function allowed(url) {
  return approved.has(url) || !!fanartImage(url);
}
function fanartImages(data,id) {
  if(String(data?.tmdb_id)!==id)return [];
  const images=new Map();
  for(const kind of ['movieposter','moviebackground']){
    if(!Array.isArray(data[kind]))continue;
    const portrait=kind==='movieposter';
    for(const item of data[kind]){
      // Fanart.tv uses "00" for language-independent posters.
      if(!item?.url || (portrait && item.lang!=='00'))continue;
      const src=String(item.url).replace(/^http:/,'https:');
      const match=fanartImage(src);
      if(!match || match[1]!==id || match[2]!==kind || !src.includes('/fanart/'))continue;
      images.set(src,{src,portrait});
    }
  }
  return [...images.values()].slice(0,10);
}
module.exports={stills,allowed,fanartImages};
