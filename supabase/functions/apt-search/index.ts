// Authenticated apartment lookup. Secrets stay on the server.
const cors={"Access-Control-Allow-Origin":"https://papaleon23.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const norm=(v:unknown)=>String(v??"").normalize("NFKC").replace(/[\s\-()·]/g,"").replace(/아파트$/,"").toLowerCase();
async function jsonFetch(url:URL,headers:Record<string,string>={}){
 const res=await fetch(url,{headers,signal:AbortSignal.timeout(12000),redirect:"error"});
 if(!res.ok)throw Error("upstream_http");
 return await res.json();
}
async function publicCall(service:string,operation:string,params:Record<string,string>){
 let key=Deno.env.get("PUBLIC_DATA_API_KEY")?.trim()||"";
 if(!key)throw Error("missing_key");
 try{if(/%[0-9a-f]{2}/i.test(key))key=decodeURIComponent(key)}catch{}
 const url=new URL("https://apis.data.go.kr/1613000/"+service+"/"+operation);
 for(const [k,v] of Object.entries({...params,serviceKey:key}))url.searchParams.set(k,v);
 const res=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:"error"});
 if(!res.ok)throw Error("public_http");
 const raw=await res.text();let parsed:any;
 try{parsed=JSON.parse(raw)}catch{throw Error("public_format")}
 const response=parsed?.response||parsed;
 if(!["0","00","000","NORMAL_SERVICE"].includes(String(response?.header?.resultCode)))throw Error("public_code");
 const body=response?.body||{};const items=body.items?.item??body.item??body.items??(body.kaptCode?body:null);
 return {records:Array.isArray(items)?items:items&&typeof items==="object"?[items]:[],total:Number(body.totalCount??0)};
}
async function kakao(path:string,params:Record<string,string>){
 const key=Deno.env.get("KAKAO_REST_API_KEY")?.trim();if(!key)throw Error("missing_key");
 const u=new URL("https://dapi.kakao.com/v2/local/"+path);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 return jsonFetch(u,{Authorization:"KakaoAK "+key});
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"method"},405);
 try{
 const token=req.headers.get("authorization")||"",base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY");
 if(!base||!anon||!token.startsWith("Bearer "))return reply({error:"login"},401);
 const headers={Authorization:token,apikey:anon};
 const auth=await fetch(base+"/auth/v1/user",{headers,signal:AbortSignal.timeout(8000)});
 if(!auth.ok)return reply({error:"login"},401);
 const member=await fetch(base+"/rest/v1/family_access?select=family_id&limit=1",{headers,signal:AbortSignal.timeout(8000)});
 if(!member.ok||!(await member.json()).length)return reply({error:"access"},403);
 const input=await req.json();
 if(input.action==="search"){
 const query=String(input.query??"").trim();if(query.length<2||query.length>100)return reply({error:"query"},400);
 const data=await kakao("search/keyword.json",{query,size:"15"});
 const places=(data.documents||[]).filter((d:any)=>/주거시설.*아파트|>\s*아파트\s*$/.test(String(d.category_name))).map((d:any)=>({id:String(d.id),name:String(d.place_name),address:String(d.address_name),roadAddress:String(d.road_address_name),x:String(d.x),y:String(d.y)}));
 return reply({places});
 }
 if(input.action==="match"){
 const name=String(input.name??"").trim(),x=Number(input.x),y=Number(input.y);
 if(name.length<2||name.length>100||!Number.isFinite(x)||!Number.isFinite(y)||x<124||x>132||y<33||y>39)return reply({error:"query"},400);
 const region=await kakao("geo/coord2regioncode.json",{x:String(x),y:String(y)});
 const code=String((region.documents||[]).find((d:any)=>d.region_type==="B")?.code??"").slice(0,5);
 if(!/^\d{5}$/.test(code))return reply({candidates:[],complete:false});
 const n=norm(name);const candidates:any[]=[];let complete=false;
 for(let page=1;page<=12;page++){
 const result=await publicCall("AptListService4","getSigunguAptList4",{sigunguCode:code,pageNo:String(page),numOfRows:"100"});
 for(const d of result.records){const v=norm(d.kaptName);if(d.kaptCode&&v&&(v===n||v.includes(n)||n.includes(v)))candidates.push({code:String(d.kaptCode),name:String(d.kaptName),address:String(d.kaptAddr??d.doroJuso??d.as1??"")+(d.as2?" "+d.as2:"")+(d.as3?" "+d.as3:""),exact:v===n});}
 if((result.total>0&&page*100>=result.total)||result.records.length<100){complete=true;break;}
 }
 return reply({candidates:[...new Map(candidates.map(d=>[d.code,d])).values()].sort((a,b)=>Number(b.exact)-Number(a.exact)).slice(0,30),complete});
 }
 if(input.action==="detail"){
 const code=String(input.code??"");if(!/^[A-Za-z0-9]{3,30}$/.test(code))return reply({error:"query"},400);
 const result=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:code});
 const d=result.records.find((r:any)=>String(r.kaptCode)===code);
 if(!d)return reply({detail:null});
 const fields=["kaptCode","kaptName","kaptAddr","doroJuso","kaptdaCnt","kaptDongCnt","kaptUsedate","codeHeatNm","codeSaleNm","kaptBcompany","kaptAcompany","kaptTopFloor","kaptBaseFloor","kaptTarea","kaptMarea","kaptMparea60","kaptMparea85","kaptMparea135","kaptMparea136","bjdCode"];
 return reply({detail:Object.fromEntries(fields.map(k=>[k,d[k]??null]))});
 }
 return reply({error:"action"},400);
 }catch(e){console.warn("apartment lookup failed",e instanceof Error?e.message:"unknown");return reply({error:"lookup_unavailable"},502);}
});
