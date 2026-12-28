// Optional second request so a slow or unavailable provider never holds up import.
const {fanartImages}=require('../lib/backdrops');

module.exports=async(req,res)=>{
  const id=req.query.id,key=process.env.FANART_API_KEY;
  if(typeof id!=='string'||!/^\d{1,10}$/.test(id)||id.startsWith('0'))return res.status(400).json({images:[]});
  if(!key)return res.status(200).json({images:[]});
  try{
    const r=await fetch('https://webservice.fanart.tv/v3/movies/'+id+'?api_key='+encodeURIComponent(key),{
      signal:AbortSignal.timeout(4000),redirect:'error'
    });
    if(!r.ok&&r.status!==404)throw Error('Artwork unavailable');
    const images=r.ok?fanartImages(await r.json(),id):[];
    res.setHeader('Cache-Control','public, s-maxage=21600, stale-while-revalidate=86400');
    res.status(200).json({id,images});
  }catch{
    res.setHeader('Cache-Control','no-store');
    res.status(502).json({images:[]});
  }
};
