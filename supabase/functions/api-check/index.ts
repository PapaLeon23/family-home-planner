// Supabase Edge Function: api-check
// Deploy with JWT verification enabled. Only administrator-created family accounts should exist.
const origin="https://papaleon23.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return respond({error:"Method not allowed"},405);
 const token=req.headers.get("authorization")||"";
 if(!token.startsWith("Bearer "))return respond({error:"Login required"},401);
 const base=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY");
 if(!base||!anon)return respond({error:"Auth configuration missing"},503);
 try{
 const auth=await fetch(base+"/auth/v1/user",{headers:{Authorization:token,apikey:anon},signal:AbortSignal.timeout(8000)});
 if(!auth.ok)return respond({error:"Invalid session"},401);
 const keys=["PUBLIC_DATA_API_KEY","KAKAO_REST_API_KEY","ODSAY_API_KEY","CHILDCARE_BASIC_API_KEY","CHILDCARE_LIST_API_KEY"];
 const configured=Object.fromEntries(keys.map(k=>[k,Boolean(Deno.env.get(k)?.trim())]));
 const kakao=Deno.env.get("KAKAO_REST_API_KEY");
 let test={status:"NOT_CONFIGURED",count:0};
 if(kakao){try{
 const u=new URL("https://dapi.kakao.com/v2/local/search/keyword.json");u.searchParams.set("query","헬리오시티");u.searchParams.set("size","3");
 const res=await fetch(u,{headers:{Authorization:"KakaoAK "+kakao},signal:AbortSignal.timeout(10000)});
 if(res.ok){const data=await res.json();const count=Array.isArray(data.documents)?data.documents.length:0;test={status:count?"DATA_OK":"EMPTY_RESULT",count};}
 else test={status:"HTTP_"+res.status,count:0};
 }catch{test={status:"NETWORK_ERROR",count:0}}}
 const publicKey=Deno.env.get("PUBLIC_DATA_API_KEY")?.trim();
 const publicTests:Record<string,{status:string,count?:number,code?:string,diagnostic?:Record<string,unknown>}>={};
 async function publicCall(service:string,operation:string,params:Record<string,string>,tag:string){
 if(!publicKey){publicTests[tag]={status:"NOT_CONFIGURED"};return null;}
 try{
 const url=new URL("https://apis.data.go.kr/1613000/"+service+"/"+operation);
 let key=publicKey;try{if(/%[0-9a-f]{2}/i.test(key))key=decodeURIComponent(key)}catch{/* retain original */}
 for(const [k,v] of Object.entries({...params,serviceKey:key,...(tag==="공동주택 기본정보"?{}:{pageNo:"1",numOfRows:"5"})}))url.searchParams.set(k,v);
 const res=await fetch(url,{signal:AbortSignal.timeout(12000)});
 if(!res.ok){publicTests[tag]={status:"HTTP_"+res.status};return null}
 const raw=await res.text();
 let parsed:any=null;try{parsed=JSON.parse(raw)}catch{/* XML */}
 const response=parsed?.response||parsed;
 const code=String(response?.header?.resultCode??raw.match(/<resultCode>\s*([^<]+)\s*<\/resultCode>/)?.[1]??raw.match(/<returnReasonCode>\s*([^<]+)\s*<\/returnReasonCode>/)?.[1]??"").trim();
 const items=response?.body?.items?.item??response?.body?.item??response?.body?.items??(response?.body?.kaptCode?response.body:null);
 const records=Array.isArray(items)?items:items&&typeof items==="object"?[items]:[];
 const xmlCount=(raw.match(/<item(?:\s[^>]*)?>/g)||[]).length;
 const detail=tag==="공동주택 기본정보";
 const validRecords=detail?records.filter((v:any)=>v?.kaptCode&&v?.kaptName):records;
 const count=parsed?validRecords.length:detail?(/<kaptName>\s*[^<]+<\/kaptName>/.test(raw)&&/<kaptCode>\s*[^<]+<\/kaptCode>/.test(raw)?1:0):xmlCount;
 publicTests[tag]={status:code&&!["0","00","000","NORMAL_SERVICE"].includes(code)?"API_ERROR":code?(count?"DATA_OK":"EMPTY_OR_CHECK"):"CHECK_RESPONSE",count,code};
 if(detail){
 const safeKeys=(v:any)=>v&&typeof v==="object"?Object.keys(v).filter(k=>/^[a-zA-Z_][a-zA-Z0-9_]{0,50}$/.test(k)).slice(0,40):[];
 publicTests[tag].diagnostic={requestedAptCode:params.kaptCode,format:parsed?"JSON":"XML",bodyKeys:safeKeys(response?.body),recordKeys:safeKeys(records[0]),xmlTags:parsed?[]:[...new Set(Array.from(raw.matchAll(/<([a-zA-Z_][a-zA-Z0-9_]{0,50})(?:\s[^<>]*)?>/g),m=>m[1]))].slice(0,50),hasName:!!(records[0]?.kaptName||/<kaptName>\s*[^<]+/.test(raw)),hasCode:!!(records[0]?.kaptCode||/<kaptCode>\s*[^<]+/.test(raw))};
 }
 if(publicTests[tag].status!=="DATA_OK")return null;
 return {records:validRecords,raw};
 }catch{publicTests[tag]={status:"NETWORK_ERROR"};return null}
 }
 const [list]=await Promise.all([
 publicCall("AptListService4","getSigunguAptList4",{sigunguCode:"11710"},"공동주택 목록"),
 publicCall("RTMSDataSvcAptTradeDev","getRTMSDataSvcAptTradeDev",{LAWD_CD:"11710",DEAL_YMD:"202610"},"매매 실거래가"),
 publicCall("RTMSDataSvcAptRent","getRTMSDataSvcAptRent",{LAWD_CD:"11710",DEAL_YMD:"202610"},"전월세 실거래가")
 ]);
 const aptCode=String(list?.records?.[0]?.kaptCode??list?.raw.match(/<kaptCode>\s*([^<]+)\s*<\/kaptCode>/)?.[1]??"").trim();
 if(/^[A-Za-z0-9]+$/.test(aptCode))await publicCall("AptBasisInfoServiceV5","getAphusBassInfoV5",{kaptCode:aptCode},"공동주택 기본정보");
 else publicTests["공동주택 기본정보"]={status:"SKIPPED_NO_APT_CODE"};
const childcareTests:Record<string,unknown>={};
 async function childcareCall(id:string,secret:string,label:string){
 const key=Deno.env.get(secret)?.trim();
 if(!key){childcareTests[label]={status:"NOT_CONFIGURED"};return;}
 try{
 const url=new URL("https://api.childcare.go.kr/mediate/rest/"+id+"/"+id+"/request");
 url.searchParams.set("key",key);url.searchParams.set("arcode","11710");
 if(id==="cpmsapi030")url.searchParams.set("stcode","");
 const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!res.ok){childcareTests[label]={status:"HTTP_"+res.status};return;}
 const raw=await res.text();
 const code=raw.match(/\b(?:ERROR|INFO)-\d{3}\b/)?.[0];
 const items=[...raw.matchAll(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)];
 const fields=items[0]?[...new Set(Array.from(items[0][0].matchAll(/<([a-zA-Z_][a-zA-Z0-9_]{0,50})(?:\s[^<>]*)?\s*\/?>/g),m=>m[1]))].filter(k=>k!=="item"):[];
 const count=items.length;
 childcareTests[label]={status:code==="INFO-200"?"EMPTY_RESULT":code?"API_ERROR":count&&fields.includes("stcode")&&fields.includes("crname")?"TEST_DATA_OK":"CHECK_RESPONSE",count,code:code||"",fields,note:"Development key: sample values only; production data not verified."};
 }catch{childcareTests[label]={status:"HTTPS_CONNECTION_ERROR",note:"Specification lists HTTP; credentials are never sent over unencrypted HTTP."};}
 }
 await Promise.all([childcareCall("cpmsapi021","CHILDCARE_LIST_API_KEY","전국 어린이집 정보"),childcareCall("cpmsapi030","CHILDCARE_BASIC_API_KEY","어린이집별 기본정보")]);
 return respond({version:"diagnostic-v4",configured,kakao:test,publicTests,childcareTests,note:"ODsay not yet verified."});
 }catch{return respond({error:"Backend request failed"},502)}
});
