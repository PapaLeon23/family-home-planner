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
 if(!res.ok)throw Error("public_http_"+res.status);
 const raw=await res.text();let parsed:any;
 try{parsed=JSON.parse(raw)}catch{
 const decode=(v:string)=>v.trim().replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
 const field=(tag:string)=>decode(raw.match(new RegExp("<"+tag+">([\\s\\S]*?)</"+tag+">","i"))?.[1]??"");
 const resultCode=field("resultCode")||field("returnReasonCode");
 if(!resultCode)throw Error("public_format");
 const rows=Array.from(raw.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi),m=>Object.fromEntries(Array.from(m[1].matchAll(/<([A-Za-z][A-Za-z0-9_]*)>([\s\S]*?)<\/\1>/g),v=>[v[1],decode(v[2])])));
 parsed={response:{header:{resultCode},body:{items:{item:rows},totalCount:field("totalCount")||rows.length}}};
 }
 const response=parsed?.response||parsed;
 if(!["0","00","000","NORMAL_SERVICE"].includes(String(response?.header?.resultCode)))throw Error("public_code_"+String(response?.header?.resultCode??"unknown").replace(/[^a-zA-Z0-9_-]/g,"").slice(0,30));
 const body=response?.body||{};const items=body.items?.item??body.item??body.items??(body.kaptCode?body:null);
 return {records:Array.isArray(items)?items:items&&typeof items==="object"?[items]:[],total:Number(body.totalCount??0)};
}
// Short-lived per-instance cache: never cache failed or truncated queries.
const tradeCache=new Map<string,{expires:number,data:any}>();
const money=(v:unknown)=>{const n=Number(String(v??"").replace(/[,\s]/g,""));return Number.isFinite(n)&&n>=0?n:null;};
const lot=(v:unknown)=>String(v??"").trim().split("-").map(x=>String(Number(x))).join("-");
async function tradeMonth(code:string,month:string,d:any){
 const key="v2:"+code+":"+month;const cached=tradeCache.get(key);if(cached&&cached.expires>Date.now())return cached.data;
 let region=String(d.bjdCode??"").slice(0,5);
 if(!/^\d{5}$/.test(region)){
 const address=String(d.doroJuso||d.kaptAddr||"");
 const geo=await kakao("search/address.json",{query:address});
 region=String(geo.documents?.[0]?.address?.b_code??"").slice(0,5);
 }
 if(!/^\d{5}$/.test(region))throw Error("missing_region");
 const address=String(d.kaptAddr??"");
 const dong=address.match(/(?:^|\s)([가-힣0-9]+(?:동|리|가))(?=\s|$)/g)?.pop()?.trim()||"";
 const jibun=address.match(/(?:^|\s)(\d+(?:-\d+)?)(?=\s|$)/)?.[1]||"";
 const n=norm(d.kaptName);
 const knownGroup=String(d.kaptCode)==="A10027817"&&n==="dmc파크뷰자이"&&region==="11410";
 const rows:any[]=[];const errors:string[]=[];
 await Promise.all(["sale","rent"].map(async type=>{
 try{
 const service=type==="sale"?"RTMSDataSvcAptTradeDev":"RTMSDataSvcAptRent";
 const op=type==="sale"?"getRTMSDataSvcAptTradeDev":"getRTMSDataSvcAptRent";
 for(let page=1;page<=10;page++){
 const result=await publicCall(service,op,{LAWD_CD:region,DEAL_YMD:month,pageNo:String(page),numOfRows:"1000"});
 for(const v of result.records){
 const reported=norm(v.aptNm);
 const grouped=knownGroup&&/^dmc파크뷰자이[1-5]단지$/.test(reported);
 if(reported!==n&&!grouped)continue;
 if(knownGroup){if(String(v.umdNm??"").trim()!=="남가좌동"||Number(v.buildYear)!==2015)continue;}
 else {if(dong&&String(v.umdNm??"").trim()!==dong)continue;if(jibun&&v.jibun&&lot(v.jibun)!==lot(jibun))continue;}

 if(type==="sale"&&((String(v.cdealType??"").trim()&&!["0","N","-"].includes(String(v.cdealType).trim()))||String(v.cdealDay??"").trim().replace(/[-0]/g,"")))continue;
 const area=Number(v.excluUseAr),year=Number(v.dealYear),m=Number(v.dealMonth),day=Number(v.dealDay);
 const amount=money(type==="sale"?v.dealAmount:v.deposit),monthly=type==="rent"?money(v.monthlyRent):0;
 if(!Number.isFinite(area)||area<=0||!amount||monthly===null||year*100+m!==Number(month)||day<1||day>31)continue;
 rows.push({reportedName:String(v.aptNm??""),type:type==="sale"?"sale":monthly>0?"monthly":"rent",area,date:String(year)+"-"+String(m).padStart(2,"0")+"-"+String(day).padStart(2,"0"),floor:String(v.floor??""),amount,monthly,contractType:String(v.contractType??"")});
 }
 if(result.total>0?page*1000>=result.total:result.records.length<1000)break;
 if(page===10)throw Error("truncated");
 }
 }catch(e){errors.push(type);console.warn("trade lookup",month,type,e instanceof Error?e.message:"unknown");}
 }));
 const data={month,rows,errors,matchBasis:knownGroup?"verified_group_names":jibun?"name_dong_lot":dong?"name_dong":"name_region"};
 if(!errors.length){if(tradeCache.size>=300)tradeCache.delete(tradeCache.keys().next().value!);tradeCache.set(key,{expires:Date.now()+3600000,data});}
 return data;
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
 if(input.action==="trades"){
 const code=String(input.code??"");const months=Array.isArray(input.months)?[...new Set(input.months.map(String))]:[];
 const now=new Date(Date.now()+9*3600000);const current=now.getUTCFullYear()*12+now.getUTCMonth();
 if(!/^[A-Za-z0-9]{3,30}$/.test(code)||!months.length||months.length>3||months.some(m=>!/^\d{6}$/.test(m)||Number(m.slice(4))<1||Number(m.slice(4))>12||current-(Number(m.slice(0,4))*12+Number(m.slice(4))-1)<0||current-(Number(m.slice(0,4))*12+Number(m.slice(4))-1)>36))return reply({error:"query"},400);
 const result=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:code});
 const d=result.records.find((r:any)=>String(r.kaptCode)===code);
 if(!d)return reply({error:"not_found"},404);
 return reply({months:await Promise.all(months.map(m=>tradeMonth(code,m,d)))});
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
