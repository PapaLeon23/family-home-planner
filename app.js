const BASE='https://aizqybcctxbwenjwgefj.supabase.co';
const KEY='sb_publishable_Wy9c66G7-QgBeDQQA09hsQ_-oAvYkZP';
const $=s=>document.querySelector(s);
let session=null;
async function request(path,options={}){const response=await fetch(BASE+path,{...options,headers:{apikey:KEY,'Content-Type':'application/json',...(options.headers||{})}});let data;try{data=await response.json()}catch{data=null}return {ok:response.ok,status:response.status,data};}
$('#check').onclick=async()=>{const b=$('#check');b.disabled=true;try{const r=await request('/auth/v1/settings');$('#result').textContent=r.ok?'Supabase Auth 연결 성공 (외부 API 미검증)':'연결 실패: HTTP '+r.status}catch{$('#result').textContent='네트워크 연결 실패'}finally{b.disabled=false}};
$('#login').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:$('#email').value,password:$('#password').value})});if(!r.ok||!r.data?.access_token){$('#authStatus').textContent='로그인 실패: 이메일, 비밀번호 또는 계정 활성화 상태를 확인하세요.';return}session=r.data;$('#authStatus').textContent='로그인 성공';$('#login').hidden=true;$('#logout').hidden=false}catch{$('#authStatus').textContent='네트워크 오류'}finally{$('#password').value='';b.disabled=false}};
$('#logout').onclick=async()=>{try{if(session)await request('/auth/v1/logout',{method:'POST',headers:{Authorization:'Bearer '+session.access_token}})}finally{session=null;$('#login').hidden=false;$('#logout').hidden=true;$('#authStatus').textContent='로그아웃되었습니다.'}};
