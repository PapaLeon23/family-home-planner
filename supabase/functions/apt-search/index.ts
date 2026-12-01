// Authenticated apartment lookup. Secrets stay on the server.
const cors={"Access-Control-Allow-Origin":"https://papaleon23.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const norm=(v:unknown)=>String(v??"").normalize("NFKC").replace(/[\s\-()·]/g,"").replace(/아파트$/,"").toLowerCase();
async function jsonFetch(url:URL,headers:Record<string,string>={}){
 const res=await fetch(url,{headers,signal:AbortSignal.timeout(12000),redirect:"error"});
 if(!res.ok)throw Error("upstream_http");
 return await res.json();
}
function publicResult(parsed:any,operation:string){
 const response=parsed?.response||parsed;
 const header=response?.header||parsed?.OpenAPI_ServiceResponse?.cmmMsgHeader||parsed?.cmmMsgHeader||response?.cmmMsgHeader||{};
 const rawCode=header.resultCode??header.returnReasonCode??response?.resultCode??response?.returnReasonCode??response?.code??response?.error?.code;
 const code=String(rawCode??"").trim().replace(/[^a-zA-Z0-9_-]/g,"").slice(0,30);
 if(!["0","00","000","NORMAL_SERVICE"].includes(code)){
 const msg=String(header.resultMsg??header.errMsg??header.returnAuthMsg??response?.message??response?.error?.message??"");
 const kind=/quota|limit|exceed|초과|한도/i.test(msg)?"quota":/key|auth|denied|인증|권한/i.test(msg)?"auth":/timeout|temporar|unavailable|시간 초과|일시/i.test(msg)?"temporary":"unknown";
 const keys=(v:any)=>v&&typeof v==="object"?Object.keys(v).filter(k=>/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(k)).slice(0,12):[];
 console.warn("PUBLIC_API_DIAG "+JSON.stringify({operation,code:code||"missing",kind,rootKeys:keys(parsed),responseKeys:keys(response),headerKeys:keys(header)}));
 throw Error("public_code_"+(code||kind));
 }
 const body=response?.body||{};const items=body.items?.item??body.item??body.items??(body.kaptCode?body:null);
 return {records:Array.isArray(items)?items:items&&typeof items==="object"?[items]:[],total:Number(body.totalCount??0)};
}
const publicInfoCache=new Map<string,{expires:number,data:any}>();
const publicInfoPending=new Map<string,Promise<any>>();
async function publicCall(service:string,operation:string,params:Record<string,string>){
 const ttl=operation==="getAphusBassInfoV5"?7*86400000:service==="AptListService4"?86400000:0;
 const id=JSON.stringify([service,operation,Object.entries(params).sort()]);const cached=ttl?publicInfoCache.get(id):null;
 if(cached&&cached.expires>Date.now())return cached.data;
 if(ttl&&publicInfoPending.has(id))return publicInfoPending.get(id);
 const task=(async()=>{for(let attempt=0;;attempt++){try{const result=await publicCallOnce(service,operation,params);if(ttl&&result.records.length){if(publicInfoCache.size>=500)publicInfoCache.delete(publicInfoCache.keys().next().value!);publicInfoCache.set(id,{expires:Date.now()+ttl,data:result});}return result;}catch(e){const code=e instanceof Error?e.message:"unknown";const transient=/^public_http_(?:500|502|503|504)$|^public_code_(?:01|02|04|05|unknown|temporary)$|^public_format$|^public_network$/.test(code);if(attempt>=1||!transient)throw e;await new Promise(resolve=>setTimeout(resolve,350));}}})();
 if(ttl)publicInfoPending.set(id,task);try{return await task;}finally{if(ttl)publicInfoPending.delete(id);}
}
async function publicCallOnce(service:string,operation:string,params:Record<string,string>){
 let key=Deno.env.get("PUBLIC_DATA_API_KEY")?.trim()||"";
 if(!key)throw Error("missing_key");
 try{if(/%[0-9a-f]{2}/i.test(key))key=decodeURIComponent(key)}catch{}
 const url=new URL("https://apis.data.go.kr/1613000/"+service+"/"+operation);
 for(const [k,v] of Object.entries({...params,serviceKey:key}))url.searchParams.set(k,v);
 let res:Response;try{res=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:"error"});}catch{throw Error("public_network");}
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
 return publicResult(parsed,operation);
}
// Short-lived per-instance cache: never cache failed or truncated queries.
const tradeCache=new Map<string,{expires:number,data:any}>();
const money=(v:unknown)=>{const n=Number(String(v??"").replace(/[,\s]/g,""));return Number.isFinite(n)&&n>=0?n:null;};
const lot=(v:unknown)=>String(v??"").trim().split("-").map(x=>String(Number(x))).join("-");

// Match identities, not merely substrings. A numbered phase is never silently merged.
const cleanName=(v:unknown)=>String(v??"").normalize("NFKC").toLowerCase().replace(/[\s·ㆍ._\-()]/g,"").replace(/아파트$/,"");
const phase=(v:unknown)=>{const n=cleanName(v);const m=n.match(/^(.+?)(?:제)?(\d+)(단지|차)$/);return m?{base:m[1],number:Number(m[2]),kind:m[3]}:{base:n,number:null,kind:""};};
const cleanLot=(v:unknown)=>{const m=String(v??"").trim().match(/^(산\s*)?0*(\d+)(?:-0*(\d+))?$/);return m?(m[1]?"산":"")+Number(m[2])+(Number(m[3])?"-"+Number(m[3]):""):"";};
const cleanDong=(v:unknown)=>String(v??"").normalize("NFKC").replace(/\s/g,"");
// Only strip the actual legal-dong prefix; never strip phase or building numbers.
function aliasName(name:unknown,dong:unknown){
 const n=cleanName(name),d=cleanName(dong),prefixes=[d,d.replace(/동$/,"")].filter(v=>v.length>=2).sort((a,b)=>b.length-a.length);
 for(const p of prefixes)if(n.startsWith(p)&&n.length-p.length>=2)return n.slice(p.length);
 return n;
}
function sameAlias(a:unknown,b:unknown,dong:unknown){
 const x=aliasName(a,dong),y=aliasName(b,dong);return !!x&&x===y;
}

function phaseConflict(a:unknown,b:unknown){const x=phase(a),y=phase(b);return x.number!==null&&y.number!==null&&(x.number!==y.number||x.kind!==y.kind);}
function addressMatch(identity:any,region:string,dong:string,lotNo:string,year:number){return identity.region===region&&identity.dong===dong&&!!lotNo&&identity.lots.includes(lotNo)&&year>=1900&&identity.year===year;}
function matchIdentity(target:any,row:any){
 const name=cleanName(row.aptNm),t=phase(target.name),p=phase(name);
 if(!name||!t.base||!target.dong||cleanDong(row.umdNm)!==target.dong)return null;
 const year=Number(row.buildYear),yearKnown=Number.isInteger(year)&&year>=1900;
 const lot=cleanLot(row.jibun),sameLot=!!lot&&target.lots.includes(lot);
 const sameYear=yearKnown&&target.year===year;
 const yearConflict=yearKnown&&target.year>0&&Math.abs(target.year-year)>1;
 if(yearConflict)return null;
 if(name===cleanName(target.name)){
 if(sameLot)return "exact_address";
 if(!lot||!target.lots.length)return sameYear?"exact_name_year":null;
 return null;
 }
 if(sameLot&&sameYear&&!phaseConflict(target.name,row.aptNm)){
 if(sameAlias(target.name,row.aptNm,target.dong))return "alias_address";
 // Strip only the verified district prefix, and only when parcel and year agree.
 // Never strip rental, numbered phase, or other distinguishing suffixes.
 const district=cleanName(target.district).replace(/구$/,"");
 if(district.length>=2){const strip=(v:unknown)=>{const n=aliasName(v,target.dong);return n.startsWith(district)&&n.length-district.length>=2?n.slice(district.length):n;};if(strip(target.name)===strip(row.aptNm))return "district_alias_address";}
 }
 if(sameLot&&sameYear&&!phaseConflict(target.name,row.aptNm))return "review_address";
 if(p.base!==t.base||t.base.length<3)return null;
 if(t.number!==null&&p.number!==t.number)return null;
 if(t.number!==null&&p.kind!==t.kind)return null;
 if(sameLot&&sameYear)return "phase_address";
 // Parent name + numbered child, same legal dong and construction year:
 // candidate only; ownership/management scope cannot be established from these fields.
 if(t.number===null&&p.number!==null&&sameYear)return "review_phase";
 return null;
}
async function tradeIdentity(d:any){
 const raw=String(d.kaptAddr??"");
 const parcel=raw.match(/(?:^|\s)([가-힣0-9]+(?:동|리|가))\s+((?:산\s*)?\d+(?:-\d+)?)(?=\s|$|번지|[,(])/);
 const rawDong=parcel?.[1]||raw.match(/(?:^|\s)([가-힣0-9]+(?:동|리|가))(?=\s|$)/g)?.pop()?.trim()||"";
 const rawLot=parcel?.[2]||"";
 let region=String(d.bjdCode??"").slice(0,5),dong=cleanDong(rawDong),lots=[cleanLot(rawLot)].filter(Boolean);
 const year=Number(String(d.kaptUsedate??"").slice(0,4))||0;
 // Geocode the official street address, not a user-provided place name.
 const address=String(d.doroJuso||d.kaptAddr||"").trim();
 if(address){try{
 const geo=await kakao("search/address.json",{query:address});
 const a=geo.documents?.[0]?.address;
 if(a){const b=String(a.b_code??"");if(/^\d{10}$/.test(b)&&(!/^\d{5}$/.test(region)||region===b.slice(0,5))){
 region=b.slice(0,5);dong=cleanDong(a.region_3depth_name||dong);
 const gl=cleanLot((a.mountain_yn==="Y"?"산":"")+String(a.main_address_no??"")+(Number(a.sub_address_no)?"-"+a.sub_address_no:""));
 if(gl&&!lots.includes(gl))lots.push(gl);
 }}
 }catch{console.warn("trade identity geocode unavailable");}}
 if(!/^\d{5}$/.test(region)||!dong)throw Error("missing_identity");
 const district=raw.match(/(?:^|\s)([가-힣]+구)(?=\s|$)/)?.[1]||String(d.doroJuso??"").match(/(?:^|\s)([가-힣]+구)(?=\s|$)/)?.[1]||"";
 return {name:String(d.kaptName??""),region,dong,lots,year,district};
}

async function tradeMonth(code:string,month:string,target:any){
 const key="v8:"+code+":"+month;const cached=tradeCache.get(key);if(cached&&cached.expires>Date.now())return cached.data;
 const region=target.region;
 const candidates=new Map<string,any>();
 const diagnostics:any[]=[];
 const rows:any[]=[];const errors:string[]=[];
 await Promise.all(["sale","rent"].map(async type=>{
 try{
 const service=type==="sale"?"RTMSDataSvcAptTradeDev":"RTMSDataSvcAptRent";
 const op=type==="sale"?"getRTMSDataSvcAptTradeDev":"getRTMSDataSvcAptRent";
 for(let page=1;page<=10;page++){
 const result=await publicCall(service,op,{LAWD_CD:region,DEAL_YMD:month,pageNo:String(page),numOfRows:"1000"});
 const near=result.records.filter((v:any)=>cleanDong(v.umdNm)===target.dong||cleanName(v.aptNm).includes(phase(target.name).base));
 diagnostics.push({type,page,total:result.total,received:result.records.length,fields:Object.keys(result.records[0]||{}),near:[...new Map(near.map((v:any)=>[JSON.stringify([v.aptNm,v.umdNm,v.jibun,v.buildYear]),{name:v.aptNm,dong:v.umdNm,lot:v.jibun,year:v.buildYear,basis:matchIdentity(target,v)}])).values()].slice(0,35)});
 for(const v of result.records){
 const basis=matchIdentity(target,v);
 if(!basis)continue;
 if(type==="sale"&&((String(v.cdealType??"").trim()&&!["0","N","-"].includes(String(v.cdealType).trim()))||String(v.cdealDay??"").trim().replace(/[-0]/g,"")))continue;
 const area=Number(v.excluUseAr),year=Number(v.dealYear),m=Number(v.dealMonth),day=Number(v.dealDay);
 const amount=money(type==="sale"?v.dealAmount:v.deposit),monthly=type==="rent"?money(v.monthlyRent):0;
 if(!Number.isFinite(area)||area<=0||!amount||monthly===null||year*100+m!==Number(month)||day<1||day>31)continue;
 const record={matchBasis:basis,reportedName:String(v.aptNm??""),type:type==="sale"?"sale":monthly>0?"monthly":"rent",area,date:String(year)+"-"+String(m).padStart(2,"0")+"-"+String(day).padStart(2,"0"),floor:String(v.floor??""),amount,monthly,registrationDate:type==="sale"&&/^\d{4}[-.]?\d{2}[-.]?\d{2}$/.test(String(v.rgstDate??"").trim())?String(v.rgstDate).trim().replace(/\./g,"-").replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3"):"",contractType:String(v.contractType??"").trim()};
 if(basis==="review_phase"||basis==="review_address"){const id=JSON.stringify([record.reportedName,cleanLot(v.jibun),Number(v.buildYear)]);const c=candidates.get(id)||{id,name:record.reportedName,lot:cleanLot(v.jibun),year:Number(v.buildYear),rows:[]};c.rows.push(record);candidates.set(id,c);}else rows.push(record);
 }
 if(result.total>0?page*1000>=result.total:result.records.length<1000)break;
 if(page===10)throw Error("truncated");
 }
 }catch(e){errors.push(type);console.warn("trade lookup",month,type,e instanceof Error?e.message:"unknown");}
 }));
 console.log("TRADE_MATCH_DIAGNOSTIC "+JSON.stringify({month,target,matched:rows.length,review:candidates.size,diagnostics}));
 const data={month,rows,errors,candidates:[...candidates.values()],matchBasis:"identity_v4"};
 if(!errors.length){if(tradeCache.size>=300)tradeCache.delete(tradeCache.keys().next().value!);tradeCache.set(key,{expires:Date.now()+3600000,data});}
 return data;
}
async function kakao(path:string,params:Record<string,string>){
 const key=Deno.env.get("KAKAO_REST_API_KEY")?.trim();if(!key)throw Error("missing_key");
 const u=new URL("https://dapi.kakao.com/v2/local/"+path);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 return jsonFetch(u,{Authorization:"KakaoAK "+key});
}

function normalizeKakaoTransit(data:any){
 if(data?.status!=="OK")throw Error("kakao_"+String(data?.status||"INVALID_RESPONSE").replace(/[^A-Za-z0-9_]/g,"").slice(0,40));
 if(!Array.isArray(data.routes))throw Error("kakao_INVALID_RESPONSE");
 const numeric=(v:any)=>v!=null&&v!==""&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
 return data.routes.flatMap((r:any)=>{
 const p=r.properties||{},seconds=numeric(p.totalTime);if(seconds===null||seconds<=0)return [];
 const steps=(Array.isArray(r.steps)?r.steps:[]).map((step:any)=>{
 const q=step.properties||{},type=String(q.type||""),time=numeric(q.time),stops=Array.isArray(q.stops)?q.stops:[],vehicles=Array.isArray(q.vehicles)?q.vehicles:[],points=(Array.isArray(step.path?.points)?step.path.points:[]).filter((v:any)=>Array.isArray(v)&&v.length>=2&&Number.isFinite(v[0])&&Number.isFinite(v[1]));
 return {type,seconds:time,guidance:String(q.guidance||""),vehicles:vehicles.map((v:any)=>({name:String(v.name||""),type:String(v.type||"")})),startName:String(stops[0]?.name||""),endName:String(stops.at(-1)?.name||""),points};
 });
 const walking=steps.filter((v:any)=>v.type==="WALKING");const walkSeconds=walking.length&&walking.every((v:any)=>v.seconds!==null)?walking.reduce((sum:number,v:any)=>sum+v.seconds,0):null;
 return [{seconds,minutes:Math.ceil(seconds/60),transfers:numeric(p.transfers),walkMinutes:walkSeconds===null?null:Math.ceil(walkSeconds/60),fare:numeric(p.fare?.value),distance:numeric(p.totalDistance),type:String(p.type||""),steps}];
 }).sort((a:any,b:any)=>a.seconds-b.seconds).slice(0,3);
}
async function kakaoTransit(home:{x:number,y:number},work:{x:number,y:number}){
 const key=Deno.env.get("KAKAO_REST_API_KEY")?.trim();if(!key)throw Error("missing_key");
 const url=new URL("https://dapi.kakao.com/v2/routing/publictraffic");for(const [k,v] of Object.entries({start_x:home.x,start_y:home.y,end_x:work.x,end_y:work.y,input_coord:"WGS84",output_coord:"WGS84"}))url.searchParams.set(k,String(v));
 let res:Response;try{res=await fetch(url,{headers:{Authorization:"KakaoAK "+key},signal:AbortSignal.timeout(18000),redirect:"error"});}catch{throw Error("network");}
 if(!res.ok)throw Error("http_"+res.status);
 let data:any;try{data=await res.json();}catch{throw Error("kakao_INVALID_RESPONSE");}
 return normalizeKakaoTransit(data);
}

async function recommendationParcel(input:any){
 const p=input.parcel,region=String(p?.region||""),dong=cleanDong(p?.dong),lotNo=cleanLot(p?.lot);
 const districts:Record<string,string>={"11110":"종로구","11140":"중구","11170":"용산구","11200":"성동구","11215":"광진구","11230":"동대문구","11260":"중랑구","11290":"성북구","11305":"강북구","11320":"도봉구","11350":"노원구","11380":"은평구","11410":"서대문구","11440":"마포구","11470":"양천구","11500":"강서구","11530":"구로구","11545":"금천구","11560":"영등포구","11590":"동작구","11620":"관악구","11650":"서초구","11680":"강남구","11710":"송파구","11740":"강동구"};
 if(!districts[region]||!dong||!lotNo||dong.length>40)throw Error("parcel_query");
 const address="서울 "+districts[region]+" "+dong+" "+lotNo;
 const geo=await kakao("search/address.json",{query:address});
 const point=geo.documents?.find((v:any)=>{const a=v.address;return a&&String(a.b_code||"").slice(0,5)===region&&cleanDong(a.region_3depth_name)===dong&&cleanLot((a.mountain_yn==="Y"?"산":"")+String(a.main_address_no??"")+(Number(a.sub_address_no)?"-"+a.sub_address_no:""))===lotNo&&Number(v.x)>=124&&Number(v.x)<=132&&Number(v.y)>=33&&Number(v.y)<=39;});
 if(!point)throw Error("parcel_not_found");
 return {point,address,region};
}

function parseSeoulStops(raw:string){
 let rows:any[]=[];let code="";
 try{const obj=JSON.parse(raw),root=obj.ServiceResult||obj,header=root.msgHeader||root.MsgHeader||{},body=root.msgBody||root.MsgBody||{};code=String(header.headerCd??header.headerCD??"");const items=body.itemList??body.StationList??[];rows=Array.isArray(items)?items:items&&typeof items==="object"?[items]:[];}catch{
 const get=(v:string,k:string)=>v.match(new RegExp("<"+k+">([\\s\\S]*?)</"+k+">","i"))?.[1]?.trim().replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">")||"";
 code=get(raw,"headerCd");rows=Array.from(raw.matchAll(/<itemList(?:\s[^>]*)?>([\s\S]*?)<\/itemList>/gi),m=>Object.fromEntries(["stationId","stationNm","stnNm","arsId","gpsX","gpsY"].map(k=>[k,get(m[1],k)])));
 }
 if(code!=="0"&&code!=="00"){if(code==="4")return [];throw Error("seoul_bus_code_"+(/^\d{1,3}$/.test(code)?code:"unknown"));}
 const out=rows.map(v=>({id:String(v.stationId||v.stId||v.arsId||""),name:String(v.stationNm||v.stnNm||v.stNm||"").trim(),ars:String(v.arsId||""),x:Number(v.gpsX),y:Number(v.gpsY)})).filter(v=>v.id&&v.name&&v.x>=124&&v.x<=132&&v.y>=33&&v.y<=39);
 if(rows.length&&!out.length)throw Error("seoul_bus_coordinate_format");return out;
}
const seoulBusCache=new Map<string,{expires:number,rows:any[]}>();
async function seoulNearbyStops(x:number,y:number,radius:number){
 const key=Deno.env.get("SEOUL_OPEN_API_KEY")?.trim();if(!key)throw Error("seoul_bus_missing_key");
 const cacheKey=x.toFixed(5)+":"+y.toFixed(5)+":"+radius,old=seoulBusCache.get(cacheKey);if(old&&old.expires>Date.now())return old.rows;
 const url=new URL("https://ws.bus.go.kr/api/rest/stationinfo/getStationByPos");
 let decoded=key;try{if(/%[0-9a-f]{2}/i.test(key))decoded=decodeURIComponent(key);}catch{}
 for(const [k,v] of Object.entries({serviceKey:decoded,tmX:String(x),tmY:String(y),radius:String(Math.min(500,radius)),resultType:"json"}))url.searchParams.set(k,v);
 let response:Response;try{response=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:"error"});}catch{throw Error("seoul_bus_network");}
 if(!response.ok)throw Error("seoul_bus_http_"+response.status);
 const rows=parseSeoulStops(await response.text());if(rows.length){if(seoulBusCache.size>=200)seoulBusCache.delete(seoulBusCache.keys().next().value!);seoulBusCache.set(cacheKey,{expires:Date.now()+3600000,rows});}return rows;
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




 if(input.action==="neighborhood"){
 const code=String(input.code??""),group=String(input.group??"");if(!input.parcel&&!/^[A-Za-z0-9]{3,30}$/.test(code))return reply({error:"query"},400);
 type Spec={id:string;label:string;query?:string;category?:string;radius:number;limit:number;pattern?:RegExp};
 const groups:Record<string,Spec[]>={
 medical:[{id:"pediatrics",label:"소아청소년과",query:"소아청소년과",category:"HP8",radius:2000,limit:3,pattern:/소아청소년과|소아과/},{id:"ent",label:"이비인후과",query:"이비인후과",category:"HP8",radius:2000,limit:2,pattern:/이비인후과/},{id:"emergency",label:"응급실",query:"응급실",category:"HP8",radius:10000,limit:2,pattern:/응급실|응급의료센터|응급센터/},{id:"pharmacy",label:"약국",category:"PM9",radius:1000,limit:2}],
 shopping:[{id:"mart",label:"대형마트",category:"MT1",radius:3000,limit:2},{id:"supermarket",label:"슈퍼마켓",query:"슈퍼마켓",radius:1000,limit:3,pattern:/슈퍼|마트|식자재/},{id:"mall",label:"백화점·쇼핑몰",query:"쇼핑몰",radius:5000,limit:2,pattern:/쇼핑몰|백화점|복합쇼핑/},{id:"market",label:"전통시장",query:"전통시장",radius:2000,limit:2,pattern:/시장/},{id:"convenience",label:"편의점",category:"CS2",radius:500,limit:2}],
 leisure:[{id:"park",label:"어린이공원·놀이터",query:"어린이공원",radius:1000,limit:3,pattern:/공원|놀이터/},{id:"kids",label:"키즈카페",query:"키즈카페",radius:2000,limit:3,pattern:/키즈카페|키즈파크|키즈룸/},{id:"library",label:"도서관",query:"공공도서관",radius:3000,limit:2,pattern:/도서관/},{id:"carecenter",label:"육아지원 시설",query:"육아종합지원센터",radius:3000,limit:2,pattern:/육아종합지원|공동육아|육아지원/}],
 education:[{id:"kindergarten",label:"유치원",query:"유치원",category:"PS3",radius:1500,limit:3,pattern:/유치원/},{id:"english",label:"영어학원",query:"영어학원",category:"AC5",radius:1500,limit:2},{id:"math",label:"수학학원",query:"수학학원",category:"AC5",radius:1500,limit:2},{id:"sports",label:"태권도",query:"태권도",radius:1500,limit:2,pattern:/태권도/},{id:"arts",label:"미술·음악학원",query:"예체능학원",category:"AC5",radius:1500,limit:2,pattern:/미술|음악|피아노/}],
 transit:[{id:"subway",label:"지하철역",category:"SW8",radius:2000,limit:2},{id:"bus",label:"버스정류장",query:"버스정류장",radius:1000,limit:5,pattern:/버스정류장|버스정류소/}]
 };
 const specs=groups[group];if(!specs)return reply({error:"group"},400);
 let point:any=null;if(input.parcel){point=(await recommendationParcel(input)).point;}else{
 const detail=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:code});const apt=detail.records.find((v:any)=>String(v.kaptCode)===code);if(!apt)return reply({error:"not_found"},404);
 for(const address of [...new Set([String(apt.doroJuso||""),String(apt.kaptAddr||"")].filter(Boolean))]){try{const geo=await kakao("search/address.json",{query:address});if(geo.documents?.[0]){point=geo.documents[0];break;}}catch{}}
 }
 const x=Number(point?.x),y=Number(point?.y);if(!Number.isFinite(x)||!Number.isFinite(y)||x<124||x>132||y<33||y>39)return reply({error:"home_address"},422);
 const dist=(a:number,b:number)=>{const t=Math.PI/180,h=Math.sin((b-y)*t/2)**2+Math.cos(y*t)*Math.cos(b*t)*Math.sin((a-x)*t/2)**2;return Math.round(6371000*2*Math.asin(Math.sqrt(Math.min(1,h))));};
 const sections=await Promise.all(specs.map(async spec=>{
 if(spec.id==="bus"){
 const found:any[]=[];let tagoOk=false,kakaoOk=false,seoulOk=false;let seoulError="";
 const add=(p:any)=>{if(!p.name||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<124||p.x>132||p.y<33||p.y>39||p.distance>spec.radius)return;if(found.some(q=>q.id===p.id||(norm(q.name)===norm(p.name)&&Math.hypot((q.x-p.x)*88000,(q.y-p.y)*111000)<15)))return;found.push(p);};
 try{const rows=await seoulNearbyStops(x,y,spec.radius);seoulOk=true;for(const v of rows)add({id:"seoul:"+v.id,name:v.name,category:"버스정류소",address:v.ars?"정류소 번호 "+v.ars:"정류소 ID "+v.id,phone:"",x:v.x,y:v.y,distance:dist(v.x,v.y)});if(found.length>=spec.limit)return {id:spec.id,label:spec.label,radius:500,places:found.sort((a,b)=>a.distance-b.distance).slice(0,spec.limit),status:"ok",source:"Seoul"};}catch(e){const msg=e instanceof Error?e.message:"unknown";seoulError=/^seoul_bus_[a-z0-9_]+$/.test(msg)?msg:"seoul_bus_unknown";console.warn("SEOUL_BUS_LOOKUP",seoulError);}
 try{for(let page=1;page<=5;page++){const r=await publicCall("BusSttnInfoInqireService","getCrdntPrxmtSttnList",{gpsLati:String(y),gpsLong:String(x),pageNo:String(page),numOfRows:"100",_type:"json"});for(const v of r.records){const sx=Number(v.gpslong??v.gpsLong),sy=Number(v.gpslati??v.gpsLati),name=String(v.nodenm??v.nodeNm??"").trim(),node=String(v.nodeid??v.nodeId??"").trim();if(!node)continue;add({id:"tago:"+node,name,category:"버스정류소",address:"정류소 ID "+node,phone:"",x:sx,y:sy,distance:dist(sx,sy)});}if(r.total>0?page*100>=r.total:r.records.length<100){tagoOk=true;break;}}}catch(e){console.warn("bus TAGO unavailable",e instanceof Error?e.message:"unknown");}
 for(const query of ["버스정류장","버스정류소","버스승강장"]){try{const data=await kakao("search/keyword.json",{query,x:String(x),y:String(y),radius:String(spec.radius),sort:"distance",size:"15"});if(!Array.isArray(data.documents))continue;kakaoOk=true;for(const p of data.documents){const name=String(p.place_name||""),category=String(p.category_name||""),sx=Number(p.x),sy=Number(p.y);if(!/버스.*(?:정류장|정류소|승강장)/.test(name+" "+category))continue;add({id:"kakao:"+String(p.id||name+sx+sy),name,category,address:String(p.road_address_name||p.address_name||""),phone:"",x:sx,y:sy,distance:dist(sx,sy)});}}catch{}}
 const places=found.sort((a,b)=>a.distance-b.distance).slice(0,spec.limit);
 return {id:spec.id,label:spec.label,radius:spec.radius,places,status:seoulOk&&places.length?"ok":tagoOk&&kakaoOk?"ok":seoulOk||tagoOk||kakaoOk||places.length?"partial":"unavailable",source:seoulOk?(tagoOk||kakaoOk?"Seoul + fallback":"Seoul"):tagoOk&&kakaoOk?"TAGO + Kakao":tagoOk?"TAGO":kakaoOk?"Kakao fallback":"unavailable",seoulError};
 }
 try{const params:Record<string,string>={x:String(x),y:String(y),radius:String(spec.radius),sort:"distance",size:"15"};if(spec.category)params.category_group_code=spec.category;if(spec.query)params.query=spec.query;
 const data=await kakao(spec.query?"search/keyword.json":"search/category.json",params);if(!Array.isArray(data.documents))throw Error("invalid_response");
 const found=new Map<string,any>();
 for(const p of data.documents){const name=String(p.place_name||""),category=String(p.category_name||""),sx=Number(p.x),sy=Number(p.y);if(!name||!Number.isFinite(sx)||!Number.isFinite(sy)||sx<124||sx>132||sy<33||sy>39)continue;if(spec.pattern&&!spec.pattern.test(name+" "+category))continue;const distance=dist(sx,sy);if(distance>spec.radius)continue;
 const id=String(p.id||name+" "+p.address_name);found.set(id,{id,name,category,address:String(p.road_address_name||p.address_name||""),phone:String(p.phone||""),x:sx,y:sy,distance});}
 return {id:spec.id,label:spec.label,radius:spec.radius,places:[...found.values()].sort((a,b)=>a.distance-b.distance).slice(0,spec.limit),status:"ok"};
 }catch{console.warn("neighborhood search failed",spec.id);return {id:spec.id,label:spec.label,radius:spec.radius,places:[],status:"unavailable"};}
 }));
 return reply({home:{x,y},group,sections});
 }
 if(input.action==="school_walk"){
 const coords=[input.from?.x,input.from?.y,input.to?.x,input.to?.y].map(Number);
 const [x,y,ex,ey]=coords;if(!coords.every(Number.isFinite)||x<124||x>132||ex<124||ex>132||y<33||y>39||ey<33||ey>39)return reply({error:"coordinates"},400);
 const key=Deno.env.get("KAKAO_REST_API_KEY")?.trim();if(!key)return reply({error:"walk_config"},503);
 const u=new URL("https://dapi.kakao.com/v2/routing/walk");for(const [k,v] of Object.entries({start_x:x,start_y:y,end_x:ex,end_y:ey}))u.searchParams.set(k,String(v));
 const response=await fetch(u,{headers:{Authorization:"KakaoAK "+key},signal:AbortSignal.timeout(15000),redirect:"error"});if(!response.ok){console.warn("school walk HTTP",response.status);return reply({error:"walk_unavailable"},502);}
 const data=await response.json(),route=data.route,props=route?.properties;
 if(!props||!Number.isFinite(Number(props.totalDistance))||!Number.isFinite(Number(props.totalTime)))return reply({error:"walk_no_route"},422);
 const lines=[];for(const leg of route.legs||[])for(const step of leg.steps||[]){const points=(step.path?.points||[]).filter((p:any)=>Array.isArray(p)&&p.length>=2&&Number.isFinite(Number(p[0]))&&Number.isFinite(Number(p[1])));if(points.length>1)lines.push(points);}
 return reply({distance:Number(props.totalDistance),seconds:Number(props.totalTime),lines});
 }
 if(input.action==="schools"){
 const code=String(input.code??"");if(!input.parcel&&!/^[A-Za-z0-9]{3,30}$/.test(code))return reply({error:"query"},400);
 let address="",p:any;if(input.parcel){const loc=await recommendationParcel(input);address=loc.address;p=loc.point;}else{
 const result=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:code});
 const apt=result.records.find((v:any)=>String(v.kaptCode)===code);if(!apt)return reply({error:"not_found"},404);
 address=String(apt.doroJuso||apt.kaptAddr||"");
 const geo=await kakao("search/address.json",{query:address});
 p=geo.documents?.[0];
 }
 const x=Number(p?.x),y=Number(p?.y);
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<124||x>132||y<33||y>39)return reply({error:"home_address"},422);
 const found=new Map<string,any>();let complete=false;
 for(let page=1;page<=3;page++){
 const data=await kakao("search/keyword.json",{query:"초등학교",category_group_code:"SC4",x:String(x),y:String(y),radius:"2000",sort:"distance",size:"15",page:String(page)});
 for(const v of data.documents||[]){
 if(!/(?:^|>)\s*초등학교\s*$/.test(String(v.category_name))||!String(v.place_name).endsWith("초등학교"))continue;
 const sx=Number(v.x),sy=Number(v.y),distance=Number(v.distance);if(!Number.isFinite(sx)||!Number.isFinite(sy)||!Number.isFinite(distance)||distance>2000)continue;
 found.set(String(v.id),{id:String(v.id),name:String(v.place_name),address:String(v.road_address_name||v.address_name||""),x:sx,y:sy,distance,phone:String(v.phone||"")});
 }
 if(data.meta?.is_end===true){complete=true;break;}
 }
 return reply({home:{x,y},address,schools:[...found.values()].sort((a,b)=>a.distance-b.distance),complete,assignment:null});
 }
 if(input.action==="childcare"){
 const code=String(input.code??"");if(!input.parcel&&!/^[A-Za-z0-9]{3,30}$/.test(code))return reply({error:"query"},400);
 let point:any,region="";if(input.parcel){const loc=await recommendationParcel(input);point=loc.point;region=loc.region;}else{
 const result=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:code});
 const apt=result.records.find((v:any)=>String(v.kaptCode)===code);if(!apt)return reply({error:"not_found"},404);
 const geo=await kakao("search/address.json",{query:String(apt.doroJuso||apt.kaptAddr||"")});
 point=geo.documents?.[0];if(!point)return reply({error:"home_address"},422);
 region=String(point.address?.b_code||apt.bjdCode||"").slice(0,5);if(!/^\d{5}$/.test(region))return reply({error:"region"},422);
 }
 const key=Deno.env.get("CHILDCARE_BASIC_API_KEY")?.trim();if(!key)return reply({error:"childcare_config"},503);
 const url=new URL("https://api.childcare.go.kr/mediate/rest/cpmsapi030/cpmsapi030/request");url.searchParams.set("key",key);url.searchParams.set("arcode",region);url.searchParams.set("stcode","");
 const response=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:"error"});if(!response.ok)throw Error("childcare_http_"+response.status);
 const raw=await response.text();const decode=(v:string)=>v.trim().replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&");
 const records=Array.from(raw.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi),m=>Object.fromEntries(Array.from(m[1].matchAll(/<([A-Za-z][A-Za-z0-9_]*)>([\s\S]*?)<\/\1>/g),v=>[v[1].toLowerCase(),decode(v[2])])));
 if(!records.length){console.warn("childcare empty response",raw.match(/\b(?:ERROR|INFO)-\d{3}\b/)?.[0]||"unknown");return reply({error:"childcare_unavailable"},502);}
 const x=Number(point.x),y=Number(point.y);
 const dist=(a:number,b:number)=>{const r=Math.PI/180,h=Math.sin((b-y)*r/2)**2+Math.cos(y*r)*Math.cos(b*r)*Math.sin((a-x)*r/2)**2;return Math.round(6371000*2*Math.asin(Math.sqrt(Math.min(1,h))));};
 const number=(v:unknown)=>String(v??"").trim()!==""&&Number.isFinite(Number(v))?Number(v):null;
 const facilities=records.filter(v=>v.crname&&v.crstatusname==="정상"&&Number(v.lo)>=124&&Number(v.lo)<=132&&Number(v.la)>=33&&Number(v.la)<=39).map(v=>({id:v.stcode,name:v.crname,type:v.crtypename,address:v.craddr,phone:v.crtelno,capacity:number(v.crcapat),enrolled:number(v.crchcnt),special:String(v.crspec||""),mixed:["m2","m3","m5"].map(c=>({code:c,classes:number(v["class_cnt_"+c])})),x:Number(v.lo),y:Number(v.la),distance:dist(Number(v.lo),Number(v.la)),ages:Array.from({length:6},(_,i)=>({age:i,classes:number(v["class_cnt_0"+i]),children:number(v["child_cnt_0"+i])}))})).filter(v=>v.distance<=1500).sort((a,b)=>a.distance-b.distance);
 return reply({home:{x,y},facilities,total:facilities.length,scope:"same_district",radius:1500});
 }
 if(input.action==="commute"){
 const code=String(input.code??"");if(!input.parcel&&!/^[A-Za-z0-9]{3,30}$/.test(code))return reply({error:"query"},400);
 const memberships=await fetch(base+"/rest/v1/family_access?select=family_id",{headers,signal:AbortSignal.timeout(8000)});
 const groups=await memberships.json();if(!memberships.ok||!Array.isArray(groups)||groups.length!==1){console.warn("COMMUTE_DIAGNOSTIC membership_failed",memberships.status);return reply({error:"access"},403);}
 const profileResponse=await fetch(base+"/rest/v1/family_profiles?select=profile&family_id=eq."+encodeURIComponent(groups[0].family_id),{headers,signal:AbortSignal.timeout(8000)});
 const profiles=await profileResponse.json();if(!profileResponse.ok||!profiles[0]?.profile){console.warn("COMMUTE_DIAGNOSTIC profile_failed",profileResponse.status);return reply({error:"profile"},400);}
 async function geocode(address:string){if(!address.trim())return null;for(const query of [...new Set([address.trim(),address.trim().replace(/\s*\([^)]*\)\s*/g," ").trim()])]){try{const data=await kakao("search/address.json",{query});const p=data.documents?.[0];if(p&&Number(p.x)>=124&&Number(p.x)<=132&&Number(p.y)>=33&&Number(p.y)<=39)return {x:Number(p.x),y:Number(p.y)};}catch(e){console.warn("commute geocode unavailable",e instanceof Error?e.message:"unknown");}}return null;}
 let home:{x:number,y:number}|null=null;if(input.parcel){const loc=await recommendationParcel(input);home={x:Number(loc.point.x),y:Number(loc.point.y)};}else{
 const detail=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:code});
 const apt=detail.records.find((v:any)=>String(v.kaptCode)===code);if(!apt)return reply({error:"not_found"},404);
 home=await geocode(String(apt.doroJuso||""))||await geocode(String(apt.kaptAddr||""));
 if(!home){try{const found=await kakao("search/keyword.json",{query:String(apt.kaptName||"")+" "+String(apt.kaptAddr||"").split(" ").slice(0,3).join(" "),size:"10"});const hit=(found.documents||[]).find((v:any)=>norm(v.place_name)===norm(apt.kaptName)&&String(v.address_name||"").includes(String(apt.kaptAddr||"").split(" ").filter(Boolean)[1]||"___"));if(hit&&Number(hit.x)>=124&&Number(hit.x)<=132&&Number(hit.y)>=33&&Number(hit.y)<=39)home={x:Number(hit.x),y:Number(hit.y)};}catch{console.warn("commute home keyword lookup failed");}}
 }
 if(!home){console.warn("COMMUTE_DIAGNOSTIC home_geocode_failed");return reply({error:"home_address"},422);}
 const parents=await Promise.all((Array.isArray(profiles[0].profile.parents)?profiles[0].profile.parents.slice(0,2):[]).map(async(p:any)=>{
 const work=await geocode(String(p.address||""));
 let routes:any[]=[],errorCode="";if(work){try{routes=await kakaoTransit(home!,work);}catch(e){errorCode=String(e instanceof Error?e.message:"unknown").replace(/[^A-Za-z0-9_-]/g,"").slice(0,60);console.warn("KAKAO_TRANSIT",errorCode);}}
 return {name:String(p.name||"보호자"),workName:String(p.work||"직장"),mode:"transit",work,routes,errorCode};
 }));
 return reply({home,parents,provider:"kakao"});
 }
 if(input.action==="recommend_discover"){
 const region=String(input.region??""),months=Array.isArray(input.months)?[...new Set(input.months.map(String))]:[],area=Number(input.area),max=Number(input.max);
 const now=new Date(Date.now()+9*3600000),current=now.getUTCFullYear()*12+now.getUTCMonth();
 if(!/^11\d{3}$/.test(region)||!months.length||months.length>3||months.some(m=>!/^\d{6}$/.test(m)||Number(m.slice(4))<1||Number(m.slice(4))>12||current-(Number(m.slice(0,4))*12+Number(m.slice(4))-1)<0||current-(Number(m.slice(0,4))*12+Number(m.slice(4))-1)>11)||!Number.isInteger(area)||area<10||area>300||!Number.isFinite(max)||max<=0)return reply({error:"query"},400);
 const found=new Map<string,any>(),errors:string[]=[];
 await Promise.all(months.map(async month=>{try{for(let page=1;page<=10;page++){const r=await publicCall("RTMSDataSvcAptTradeDev","getRTMSDataSvcAptTradeDev",{LAWD_CD:region,DEAL_YMD:month,pageNo:String(page),numOfRows:"1000"});for(const v of r.records){if((String(v.cdealType??"").trim()&&!["0","N","-"].includes(String(v.cdealType).trim()))||String(v.cdealDay??"").trim().replace(/[-0]/g,""))continue;const a=Number(v.excluUseAr),price=money(v.dealAmount),y=Number(v.dealYear),m=Number(v.dealMonth),day=Number(v.dealDay),name=String(v.aptNm??"").trim(),dong=cleanDong(v.umdNm),lotNo=cleanLot(v.jibun),year=Number(v.buildYear);if(Math.floor(a+0.00001)!==area||!price||y*100+m!==Number(month)||day<1||day>31||!name||!dong||!lotNo)continue;const id=JSON.stringify([region,dong,lotNo,cleanName(name),year]),date=String(y)+"-"+String(m).padStart(2,"0")+"-"+String(day).padStart(2,"0");const old=found.get(id);if(!old||date>old.date||date===old.date&&price>old.amount)found.set(id,{id,region,name,dong,lot:lotNo,year,area:a,amount:price,date});}if(r.total>0?page*1000>=r.total:r.records.length<1000)break;if(page===10)throw Error("truncated");}}catch{errors.push(month);}}));
 const candidates=[...found.values()].sort((a,b)=>b.date.localeCompare(a.date));
 return reply({candidates:candidates.slice(0,1000),errors,truncated:candidates.length>1000});
 }
 if(input.action==="recommend_match"){
 const region=String(input.region??""),name=String(input.name??"").trim(),dong=cleanDong(input.dong),lotNo=cleanLot(input.lot),year=Number(input.year);
 if(!/^11\d{3}$/.test(region)||!name||name.length>100||!dong||dong.length>50||!lotNo||!Number.isInteger(year))return reply({error:"query"},400);
 const list=new Map<string,any>();let complete=false;let parcel:any=null,registryError="";
 try{parcel=await recommendationParcel({parcel:{region,dong,lot:lotNo}});}catch{}
 const bjd=String(parcel?.point?.address?.b_code||"");
 const mapNames:string[]=[];const building=String(parcel?.point?.road_address?.building_name||"").trim();if(building)mapNames.push(building);
 if(parcel){for(const query of [parcel.address,name,phase(name).base]){try{const data=await kakao("search/keyword.json",{query,size:"15",x:String(parcel.point.x),y:String(parcel.point.y),radius:"500"});for(const v of data.documents||[]){if(/주거시설.*아파트|>\s*아파트\s*$/.test(String(v.category_name))&&String(v.address_name||"").endsWith(" "+dong+" "+lotNo))mapNames.push(String(v.place_name||""));}}catch{}}}
 const names=[...new Set([name,...mapNames].filter(Boolean))];
 const nameRelated=(a:unknown,b:unknown)=>{const x=cleanName(a),y=cleanName(b);return x.length>=2&&y.length>=2&&(x===y||sameAlias(x,y,dong)||x.includes(y)||y.includes(x)||phase(x).base===phase(y).base);};

 // Prefer the smaller legal-dong registry list, then fall back to the district list.
 const sources=[...(/^\d{10}$/.test(bjd)&&bjd.startsWith(region)?[{op:"getLegaldongAptList4",params:{bjdCode:bjd}}]:[]),{op:"getSigunguAptList4",params:{sigunguCode:region}}];
 for(const source of sources){const local=new Map<string,any>();let finished=false;try{for(let page=1;page<=12;page++){
 const r=await publicCall("AptListService4",source.op,{...source.params,pageNo:String(page),numOfRows:"100"} as Record<string,string>);
 for(const d of r.records)if(d.kaptCode&&(!d.as3||cleanDong(d.as3)===dong||names.some(n=>nameRelated(d.kaptName,n))))local.set(String(d.kaptCode),d);
 if(r.total>0?page*100>=r.total:r.records.length<100){finished=true;break;}}
 if(finished&&local.size){for(const [k,v] of local)list.set(k,v);complete=true;break;}
 }catch(e){registryError=e instanceof Error?e.message:"unknown";console.warn("RECOMMEND_REGISTRY_LIST",source.op,registryError);}}
 if(!complete)return reply({detail:null,complete:false,reason:registryError?"registry_unavailable":"address_not_found",diagnostics:registryError?[{name:"공동주택 목록",code:region,status:"lookup_failed",error:/^public_[a-zA-Z0-9_-]{1,60}$/.test(registryError)?registryError:"lookup_failed"}]:[],expected:{dong,lot:lotNo,year}});
 const entries=[...list.values()],checked=new Set<string>(),verified:any[]=[];let failed=0;const checks:any[]=[];
 const check=async(entry:any)=>{const id=String(entry.kaptCode);if(checked.has(id))return;checked.add(id);try{
 const r=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:id}),d=r.records.find((v:any)=>String(v.kaptCode)===id);if(!d){failed++;checks.push({code:id,name:String(entry.kaptName),status:"detail_missing"});return;}
 const officialYear=Number(String(d.kaptUsedate??"").slice(0,4));if(officialYear>=1900&&officialYear!==year){checks.push({code:id,name:String(entry.kaptName),status:"year_mismatch",year:officialYear});return;}
 const identity=await tradeIdentity({...d,bjdCode:d.bjdCode||entry.bjdCode||bjd});checks.push({code:id,name:String(d.kaptName),status:addressMatch(identity,region,dong,lotNo,year)?"address_match":"address_mismatch",dong:identity.dong,lots:identity.lots,year:identity.year});
 if(addressMatch(identity,region,dong,lotNo,year)&&!phaseConflict(d.kaptName,name))verified.push({code:id,name:String(d.kaptName),address:String(d.doroJuso||d.kaptAddr||""),households:Number(d.kaptdaCnt)||null,usedDate:String(d.kaptUsedate||"")});
 }catch(e){failed++;const raw=e instanceof Error?e.message:"unknown";const error=/^(?:public_(?:code|http)_[a-zA-Z0-9_-]{1,30}|public_network|public_format|missing_identity|missing_key|upstream_http|TimeoutError)$/.test(raw)?raw:"unexpected_error";checks.push({code:id,name:String(entry.kaptName),status:"lookup_failed",error});console.warn("RECOMMEND_IDENTITY_LOOKUP",id,error);}};
 // Search broadly using both transaction names and exact-parcel map names. Validate only after lookup.
 const related=entries.filter(d=>names.some(n=>nameRelated(d.kaptName,n)));
 const exactParcel=entries.filter(d=>{const raw=String(d.kaptAddr||"");return raw.includes(" "+dong+" ")&&raw.match(/(?:^|\s)([가-힣0-9]+(?:동|리|가))\s+((?:산\s*)?\d+(?:-\d+)?)(?=\s|$|번지|[,(])/)?.[2]===lotNo;});
 const candidates=[...new Map([...related,...exactParcel].map(d=>[String(d.kaptCode),d])).values()];
 // If names do not resolve the identity, check remaining legal-dong entries by address.
 for(let i=0;i<candidates.length;i+=4)await Promise.all(candidates.slice(i,i+4).map(check));
 if(!verified.length){const rest=entries.filter(d=>!checked.has(String(d.kaptCode))&&(cleanDong(d.as3)===dong||String(d.bjdCode||"")===bjd));for(let i=0;i<rest.length;i+=4)await Promise.all(rest.slice(i,i+4).map(check));}
 const exact=verified.filter(d=>cleanName(d.name)===cleanName(name)||sameAlias(d.name,name,dong));
 const explicit=phase(name);const samePhase=verified.filter(d=>{const q=phase(d.name);return explicit.number!==null&&q.number===explicit.number&&nameRelated(d.name,name);});
 const best=exact.length===1?exact:samePhase.length===1?samePhase:verified;
 // Never choose between multiple indistinguishable complexes; never discard a unique verified parcel due to unrelated lookup failures.
 if(best.length===1)return reply({detail:best[0],complete:failed===0,reason:null,matchBasis:"verified_parcel_year",lookupFailures:failed});
 if(best.length>1)return reply({detail:null,complete:failed===0,reason:"ambiguous",diagnostics:checks,expected:{dong,lot:lotNo,year},poiNames:mapNames});
 const poiNames=mapNames;
 return reply({detail:null,complete:failed===0,reason:failed?"identity_unavailable":"identity_mismatch",lookupFailures:failed,diagnostics:checks,expected:{dong,lot:lotNo,year},poiNames});
 }
 if(input.action==="search"){
 const query=String(input.query??"").trim();if(query.length<2||query.length>100)return reply({error:"query"},400);
 const data=await kakao("search/keyword.json",{query,size:"15"});
 const places=(data.documents||[]).filter((d:any)=>/주거시설.*아파트|>\s*아파트\s*$/.test(String(d.category_name))).map((d:any)=>({id:String(d.id),name:String(d.place_name),address:String(d.address_name),roadAddress:String(d.road_address_name),x:String(d.x),y:String(d.y)}));
 return reply({places});
 }
 if(input.action==="match"){
 const name=String(input.name??"").trim(),x=Number(input.x),y=Number(input.y);
 if(name.length<2||name.length>100||!Number.isFinite(x)||!Number.isFinite(y)||x<124||x>132||y<33||y>39)return reply({error:"query"},400);
 let region:any;try{region=await kakao("geo/coord2regioncode.json",{x:String(x),y:String(y)});}catch(e){console.warn("MATCH_REGION",e instanceof Error?e.message:"unknown");return reply({error:"match_region_unavailable"},502);}
 const code=String((region.documents||[]).find((d:any)=>d.region_type==="B")?.code??"").slice(0,5);
 if(!/^\d{5}$/.test(code))return reply({candidates:[],complete:false});
 const n=norm(name);const candidates:any[]=[];let complete=false;let failure="";
 for(let page=1;page<=12;page++){
 let result;try{result=await publicCall("AptListService4","getSigunguAptList4",{sigunguCode:code,pageNo:String(page),numOfRows:"100"});}catch(e){failure=String(e instanceof Error?e.message:"unknown").replace(/[^A-Za-z0-9_-]/g,"").slice(0,60);console.warn("MATCH_PUBLIC_LIST",failure);break;}
 for(const d of result.records){const v=norm(d.kaptName);if(d.kaptCode&&v&&(v===n||v.includes(n)||n.includes(v)))candidates.push({code:String(d.kaptCode),name:String(d.kaptName),address:String(d.kaptAddr??d.doroJuso??d.as1??"")+(d.as2?" "+d.as2:"")+(d.as3?" "+d.as3:""),exact:v===n});}
 if((result.total>0&&page*100>=result.total)||result.records.length<100){complete=true;break;}
 }
 if(failure&&!candidates.length)return reply({error:"match_"+failure},502);
 return reply({failure:failure||null,candidates:[...new Map(candidates.map(d=>[d.code,d])).values()].sort((a,b)=>Number(b.exact)-Number(a.exact)).slice(0,30),complete});
 }
 if(input.action==="trades"){
 const code=String(input.code??"");const months=Array.isArray(input.months)?[...new Set(input.months.map(String))]:[];
 const now=new Date(Date.now()+9*3600000);const current=now.getUTCFullYear()*12+now.getUTCMonth();
 if(!/^[A-Za-z0-9]{3,30}$/.test(code)||!months.length||months.length>3||months.some(m=>!/^\d{6}$/.test(m)||Number(m.slice(4))<1||Number(m.slice(4))>12||current-(Number(m.slice(0,4))*12+Number(m.slice(4))-1)<0||current-(Number(m.slice(0,4))*12+Number(m.slice(4))-1)>59))return reply({error:"query"},400);
 const result=await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:code});
 const d=result.records.find((r:any)=>String(r.kaptCode)===code);
 if(!d)return reply({error:"not_found"},404);
 const identity=await tradeIdentity(d);
 return reply({months:await Promise.all(months.map(m=>tradeMonth(code,m,identity)))});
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
