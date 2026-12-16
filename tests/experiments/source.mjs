const ids=[5114,1535,16498,38000,11061,21,52991,9253,30276,40748];
const q=`query($id:Int){Media(idMal:$id,type:ANIME){idMal title{english romaji} coverImage{extraLarge color} bannerImage averageScore seasonYear episodes format status studios(isMain:true){nodes{name}} genres description(asHtml:false) trailer{id site} recommendations(perPage:12){nodes{mediaRecommendation{idMal title{english romaji} coverImage{large}}}}}}`;
async function t(fn){const s=performance.now();try{const r=await fn();const b=await r.text();return {ms:Math.round(performance.now()-s),status:r.status,kb:+(b.length/1024).toFixed(1)}}catch(e){return {ms:Math.round(performance.now()-s),status:'ERR '+(e.cause?.code||e.name)}}}
const sig=()=>AbortSignal.timeout(15000);
const out={jikan:[],jikanRecs:[],anilist:[]};
for(const id of ids){
  out.jikan.push(await t(()=>fetch(`https://api.jikan.moe/v4/anime/${id}/full`,{signal:sig()})));
  await new Promise(r=>setTimeout(r,400));
  out.jikanRecs.push(await t(()=>fetch(`https://api.jikan.moe/v4/anime/${id}/recommendations`,{signal:sig()})));
  await new Promise(r=>setTimeout(r,400));
  out.anilist.push(await t(()=>fetch('https://graphql.anilist.co',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:q,variables:{id}}),signal:sig()})));
}
for(const [k,v] of Object.entries(out)){const ok=v.filter(x=>x.status===200);const ms=ok.map(x=>x.ms).sort((a,b)=>a-b);console.log(k.padEnd(10),'ok',ok.length+'/'+v.length,'median',ms[Math.floor(ms.length/2)]??'-','ms','max',ms.at(-1)??'-','avgKB',ok.length?(ok.reduce((a,x)=>a+x.kb,0)/ok.length).toFixed(1):'-','fails',v.filter(x=>x.status!==200).map(x=>x.status).join(','))}
