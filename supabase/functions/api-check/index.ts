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
 return respond({configured,kakao:test,note:"Other API endpoints are not yet verified."});
 }catch{return respond({error:"Backend request failed"},502)}
});
