const BASE='https://aizqybcctxbwenjwgefj.supabase.co';
const KEY='sb_publishable_Wy9c66G7-QgBeDQQA09hsQ_-oAvYkZP';
const $=s=>document.querySelector(s);
let session=null;
async function request(path,options={}){const response=await fetch(BASE+path,{...options,headers:{apikey:KEY,'Content-Type':'application/json',...(options.headers||{})}});let data;try{data=await response.json()}catch{data=null}return {ok:response.ok,status:response.status,data};}
$('#login').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:$('#email').value,password:$('#password').value})});if(!r.ok||!r.data?.access_token){$('#authStatus').textContent='로그인 실패: 이메일, 비밀번호 또는 계정 활성화 상태를 확인하세요.';return}session=r.data;$('#authStatus').textContent='로그인 성공';$('#login').hidden=true;$('#logout').hidden=false;$('#loginScreen').hidden=true;$('#appScreen').hidden=false;showPage('home')}catch{$('#authStatus').textContent='네트워크 오류'}finally{$('#password').value='';b.disabled=false}};
$('#logout').onclick=async()=>{try{if(session)await request('/auth/v1/logout',{method:'POST',headers:{Authorization:'Bearer '+session.access_token}})}finally{session=null;$('#appScreen').hidden=true;$('#loginScreen').hidden=false;$('#login').hidden=false;$('#logout').hidden=true;$('#authStatus').textContent='로그아웃되었습니다.'}};

const family=document.createElement('section');family.hidden=true;family.innerHTML='<h2>우리 가족 프로필</h2><p>한 번 등록하면 두 계정에서 공유합니다. 저장된 정보는 로그인한 가족만 조회할 수 있습니다.</p><pre id="familyStatus" role="status">설정 확인 필요</pre><form id="familyForm" hidden novalidate><div class="grid" id="parentFields"></div><h3>자녀 정보</h3><div id="childrenFields"></div><p><button type="button" id="addChild">자녀 추가</button></p><div class="grid"><div><label for="moveDate">이사 예정일</label><input id="moveDate" type="date"></div><div><label for="careEnd">필요 돌봄 종료시간</label><input id="careEnd" type="time" value="19:00"></div></div><p><button type="submit">가족 정보 저장</button> <button type="button" id="reloadFamily">다시 불러오기</button></p><p id="saveStatus" role="status" aria-live="polite" style="font-weight:600;min-height:24px"></p></form>';$('#familyMount').append(family);
let familyId=null,profileVersion=null,profileEpoch=0;
const parentFields=family.querySelector('#parentFields');
for(let i=0;i<2;i++){const div=document.createElement('div');div.className='tile';div.innerHTML='<h3>보호자 '+(i+1)+'</h3><label>호칭<input id="p'+i+'name" maxlength="40"></label><label>직장명<input id="p'+i+'work" maxlength="100"></label><label>직장 주소<input id="p'+i+'address" maxlength="300"></label><input type="hidden" id="p'+i+'start"><input type="hidden" id="p'+i+'end"><label>근무 유형<select id="p'+i+'workType"><option value="flex">유연근무</option><option value="shift">스케줄 근무</option><option value="fixed">고정 근무</option></select></label><label>선호 교통수단<select id="p'+i+'mode"><option value="transit">대중교통</option><option value="car">자가용</option><option value="both">둘 다 비교</option></select></label>';parentFields.append(div);}
function addChildRow(c={}){const div=document.createElement('div');div.className='tile';div.innerHTML='<div class="grid"><label>자녀 호칭<input class="child-name" maxlength="40" required></label><label>생년월일<input class="child-birth" type="date" required></label></div><button type="button">삭제</button>';div.querySelector('.child-name').value=c.name||'';div.querySelector('.child-birth').value=c.birth||'';div.querySelector('button').onclick=()=>div.remove();$('#childrenFields').append(div);}
$('#addChild').onclick=()=>{if($('#childrenFields').children.length<10)addChildRow();};
function fillProfile(p={}){for(let i=0;i<2;i++){const v=p.parents?.[i]||{};for(const k of ['name','work','address','start','end','mode','workType'])$('#p'+i+k).value=v[k]??({name:i===0?'아빠':'엄마',start:'09:00',end:'18:00',mode:'transit',workType:i===0?'flex':'shift'}[k]||'');}$('#childrenFields').replaceChildren();for(const c of (Array.isArray(p.children)?p.children.slice(0,10):[]))addChildRow(c);$('#moveDate').value=p.moveDate||'';$('#careEnd').value=p.careEnd||'19:00';}
async function loadFamily(){if(!session)return;const epoch=++profileEpoch;const token=session.access_token;familyId=null;profileVersion=null;$('#familyForm').hidden=true;$('#familyStatus').textContent='가족 정보 조회 중...';try{const headers={Authorization:'Bearer '+token};const m=await request('/rest/v1/family_access?select=family_id',{headers});if(epoch!==profileEpoch||!session)return;if(!m.ok||!Array.isArray(m.data)||m.data.length!==1){$('#familyStatus').textContent='가족 DB 및 계정 연결을 먼저 완료하세요. (HTTP '+m.status+')';return;}const id=m.data[0].family_id;const q=await request('/rest/v1/family_profiles?select=profile,updated_at&family_id=eq.'+encodeURIComponent(id),{headers});if(epoch!==profileEpoch||!session)return;if(!q.ok||!Array.isArray(q.data)||q.data.length!==1){$('#familyStatus').textContent='가족 프로필을 찾을 수 없습니다.';return;}familyId=id;profileVersion=q.data[0].updated_at;fillProfile(q.data[0].profile||{});$('#familyForm').hidden=false;$('#familyStatus').textContent='가족 정보 연결 완료';}catch{if(epoch===profileEpoch)$('#familyStatus').textContent='가족 정보 조회 실패';}}
$('#reloadFamily').onclick=loadFamily;
function saveMessage(message){$('#saveStatus').textContent=message;$('#familyStatus').textContent=message;}
$('#familyForm').onsubmit=async e=>{
 e.preventDefault();if(!session||!familyId||!profileVersion){saveMessage('가족 정보 연결이 만료되었습니다. 다시 로그인해 주세요.');return;}
 const b=e.target.querySelector('button[type=submit]');b.disabled=true;const epoch=profileEpoch;
 saveMessage('가족 정보 저장 중...');
 try{
 const parents=[0,1].map(i=>Object.fromEntries(['name','work','address','start','end','mode','workType'].map(k=>[k,$('#p'+i+k).value.trim()])));
 const children=Array.from($('#childrenFields').children).map(d=>({name:d.querySelector('.child-name').value.trim(),birth:d.querySelector('.child-birth').value}));
 if(children.some(c=>!c.name||!c.birth||c.birth>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}))){saveMessage('자녀 호칭과 생년월일을 모두 입력해 주세요. 빈 자녀 항목은 삭제하세요.');return;}
 const r=await request('/rest/v1/family_profiles?family_id=eq.'+encodeURIComponent(familyId)+'&updated_at=eq.'+encodeURIComponent(profileVersion),{method:'PATCH',headers:{Authorization:'Bearer '+session.access_token,Prefer:'return=representation'},body:JSON.stringify({profile:{parents,children,moveDate:$('#moveDate').value,careEnd:$('#careEnd').value},updated_at:new Date().toISOString()}),signal:AbortSignal.timeout(15000)});
 if(epoch!==profileEpoch)return;
 if(r.ok&&Array.isArray(r.data)&&r.data.length===1){profileVersion=r.data[0].updated_at;saveMessage('✓ 가족 정보 저장 완료');}
 else if(r.ok)saveMessage('저장된 행이 없습니다. 다른 기기에서 수정했거나 접근 권한이 변경되었습니다. 다시 불러와 주세요.');
 else saveMessage('저장 실패 (HTTP '+r.status+', 코드 '+String(r.data?.code||'없음').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,30)+')');
 }catch{if(epoch===profileEpoch)saveMessage('저장 중 오류가 발생했습니다. 입력은 유지됩니다. 다시 시도해 주세요.');}finally{b.disabled=false;}
};
new MutationObserver(()=>{family.hidden=$('#logout').hidden;if(family.hidden){profileEpoch++;familyId=null;profileVersion=null;fillProfile({});$('#familyForm').hidden=true;$('#familyStatus').textContent='로그인 필요';}else loadFamily();}).observe($('#logout'),{attributes:true,attributeFilter:['hidden']});

new MutationObserver(()=>{if($('#logout').hidden)$('#saveStatus').textContent='';}).observe($('#logout'),{attributes:true,attributeFilter:['hidden']});
function showPage(page){if(!session)return;for(const p of ['home','family'])$('#'+p+'Page').hidden=p!==page;document.querySelectorAll('[data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===page);if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});window.scrollTo({top:0,behavior:'auto'});if(page==='home'&&activeMap){requestAnimationFrame(()=>{activeMap.relayout();if(activeMap._fhpCenter)activeMap.setCenter(activeMap._fhpCenter);});}}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>showPage(b.dataset.page));


let aptEpoch=0;
let activePlace=null,activeMap=null;
function aptText(tag,value,cls){const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el;}
async function aptCall(payload){if(!session)throw Error('login');const r=await request('/functions/v1/apt-search',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body:JSON.stringify(payload),signal:AbortSignal.timeout(90000)});if(!r.ok)throw Error(r.status===401?'login':'lookup');return r.data;}
function aptStatus(message){const box=$('#aptResults');box.hidden=false;box.replaceChildren(aptText('p',message,'muted'));}
function aptList(title,items,select,description){const box=$('#aptResults');box.hidden=false;box.replaceChildren(aptText('h3',title));if(description)box.append(aptText('p',description,'muted'));const list=document.createElement('div');list.className='result-list';for(const item of items){const row=document.createElement('div');row.className='result-item';const info=document.createElement('div');info.append(aptText('strong',item.name),aptText('small',item.roadAddress||item.address||'주소는 상세정보에서 확인'));const button=aptText('button','선택','secondary');button.type='button';button.onclick=()=>select(item);row.append(info,button);list.append(row);}box.append(list);}
$('#aptSearch').onsubmit=async e=>{e.preventDefault();const query=$('#aptQuery').value.trim();if(query.length<2)return;const epoch=++aptEpoch;activePlace=null;activeMap=null;$('#aptDetail').hidden=true;$('#aptDetail').replaceChildren();aptStatus('아파트를 검색하고 있습니다…');const b=e.target.querySelector('button');b.disabled=true;try{const r=await aptCall({action:'search',query});if(epoch!==aptEpoch)return;if(!r.places?.length){aptStatus('검색 결과가 없습니다. 지역명과 아파트 단지명을 함께 입력해 보세요.');return;}aptList('검색 결과',r.places,matchApartment,'주소를 확인한 뒤 원하는 단지를 선택하세요.');}catch{if(epoch===aptEpoch)aptStatus('현재 단지 정보를 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.');}finally{b.disabled=false;}};
async function matchApartment(place){const epoch=++aptEpoch;activePlace=place;activeMap=null;$('#aptDetail').hidden=true;aptStatus('공동주택 등록 정보를 확인하고 있습니다…');try{const r=await aptCall({action:'match',name:place.name,x:place.x,y:place.y});if(epoch!==aptEpoch)return;if(!r.candidates?.length){aptStatus('공동주택 등록 정보를 찾지 못했습니다. '+(r.complete?'다른 단지명으로 검색해 보세요.':'일부 목록만 조회되었습니다. 다시 검색해 보세요.'));return;}if(r.complete&&r.candidates.length===1&&r.candidates[0].exact){await showApartment(r.candidates[0]);return;}aptList('공동주택 등록 단지',r.candidates,showApartment,'공식 단지명과 주소를 확인해 선택하세요. '+(r.complete?'':'일부 목록만 조회되었습니다.'));}catch{if(epoch===aptEpoch)aptStatus('현재 공동주택 등록 정보를 조회할 수 없습니다.');}}
async function showApartment(item){const epoch=++aptEpoch;const box=$('#aptDetail');box.hidden=false;box.replaceChildren(aptText('p','단지 상세정보를 불러오고 있습니다…'));try{const r=await aptCall({action:'detail',code:item.code});if(epoch!==aptEpoch)return;const d=r.detail;if(!d){box.replaceChildren(aptText('p','상세정보가 없습니다.'));return;}$('#aptResults').hidden=true;const fmt=v=>v==null||v===''?'정보 없음':String(v);const num=(v,u)=>v==null||v===''||!Number.isFinite(Number(v))?'정보 없음':Number(v).toLocaleString('ko-KR')+u;const date=String(d.kaptUsedate||'');box.replaceChildren(aptText('div','APARTMENT OVERVIEW','eyebrow'),aptText('h2',fmt(d.kaptName)),aptText('p',fmt(d.doroJuso||d.kaptAddr),'muted'));const grid=document.createElement('div');grid.className='detail-grid';for(const [label,value] of [['세대수',num(d.kaptdaCnt,'세대')],['동수',num(d.kaptDongCnt,'개 동')],['사용승인일',/^\d{8}$/.test(date)?date.slice(0,4)+'.'+date.slice(4,6)+'.'+date.slice(6):fmt(date)],['난방 방식',fmt(d.codeHeatNm)],['최고 층수',num(d.kaptTopFloor,'층')],['분양 유형',fmt(d.codeSaleNm)],['시공사',fmt(d.kaptBcompany)],['시행사',fmt(d.kaptAcompany)],['경과연수',/^\d{8}$/.test(date)?Math.max(0,new Date().getFullYear()-Number(date.slice(0,4)))+'년 (연도 기준)':'정보 없음']]){const metric=document.createElement('div');metric.className='metric';metric.append(aptText('small',label),aptText('strong',value));grid.append(metric);}const layout=document.createElement('div');layout.className='apt-overview-layout';layout.append(grid);box.append(layout,aptText('p','출처: 국토교통부 공동주택 기본정보 · 위치: 카카오맵','status'));attachApartmentMap(layout,d,activePlace,epoch);box.scrollIntoView({behavior:'smooth',block:'start'});}catch{if(epoch===aptEpoch)box.replaceChildren(aptText('p','현재 단지 상세정보를 조회할 수 없습니다.'));}}
new MutationObserver(()=>{if($('#logout').hidden){aptEpoch++;activePlace=null;activeMap=null;$('#aptQuery').value='';for(const id of ['aptResults','aptDetail']){$('#'+id).hidden=true;$('#'+id).replaceChildren();}}}).observe($('#logout'),{attributes:true,attributeFilter:['hidden']});

let kakaoSdkPromise=null;
function loadKakaoSdk(){
 if(window.kakao?.maps?.Map)return Promise.resolve(window.kakao.maps);
 if(kakaoSdkPromise)return kakaoSdkPromise;
 kakaoSdkPromise=new Promise((resolve,reject)=>{
 const script=document.createElement('script');script.async=true;
 script.src='https://dapi.kakao.com/v2/maps/sdk.js?appkey=9043701a8d294d7795ed5ec90569b0c6&autoload=false&libraries=services';
 const timer=setTimeout(()=>{script.remove();reject(Error('map_timeout'))},12000);
 script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('map_load'))};
 script.onload=()=>{try{window.kakao.maps.load(()=>{clearTimeout(timer);if(window.kakao.maps.Map)resolve(window.kakao.maps);else reject(Error('map_unavailable'))})}catch(e){clearTimeout(timer);script.remove();reject(e)}};
 document.head.append(script);
 }).catch(e=>{kakaoSdkPromise=null;throw e;});
 return kakaoSdkPromise;
}
async function attachApartmentMap(layout,d,place,epoch){
 const panel=document.createElement('div');panel.className='map-panel';
 const mapEl=document.createElement('div');mapEl.className='apt-map';mapEl.setAttribute('aria-label','아파트 위치 지도');mapEl.append(aptText('p','지도를 불러오고 있습니다…','map-message'));
 const toolbar=document.createElement('div');toolbar.className='map-toolbar';const link=aptText('a','카카오맵에서 크게 보기 ↗');link.href='https://map.kakao.com/link/search/'+encodeURIComponent(String(d.doroJuso||d.kaptAddr||d.kaptName||''));link.target='_blank';link.rel='noopener noreferrer';const reset=aptText('button','단지 위치로','secondary');reset.type='button';reset.hidden=true;toolbar.append(link,reset);
 const note=aptText('small','단지 대표 위치 기준','muted');panel.append(aptText('h3','단지 위치'),mapEl,toolbar,note);layout.append(panel);
 try{
 const maps=await loadKakaoSdk();if(epoch!==aptEpoch||!mapEl.isConnected)return;
 const address=String(d.doroJuso||d.kaptAddr||'').trim();
 let point=null;
 if(address&&maps.services?.Geocoder){point=await new Promise(resolve=>{const timeout=setTimeout(()=>resolve(null),6500);new maps.services.Geocoder().addressSearch(address,(result,status)=>{clearTimeout(timeout);if(status===maps.services.Status.OK&&result?.[0])resolve({x:Number(result[0].x),y:Number(result[0].y)});else resolve(null);});});}
 if(epoch!==aptEpoch||!mapEl.isConnected)return;
 if(!point&&place){point={x:Number(place.x),y:Number(place.y)};note.textContent='장소 검색 좌표 기준 · 공식 주소 좌표 확인 불가';}
 if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<124||point.x>132||point.y<33||point.y>39)throw Error('no_coordinate');
 const center=new maps.LatLng(point.y,point.x);mapEl.replaceChildren();const map=new maps.Map(mapEl,{center,level:4});activeMap=map;map._fhpCenter=center;
 new maps.Marker({map,position:center,title:String(d.kaptName||'아파트')});
 const label=document.createElement('div');label.style.cssText='background:white;border:1px solid #dce5df;border-radius:8px;padding:7px 11px;font-size:12px;font-weight:650;white-space:nowrap;color:#286653;box-shadow:0 2px 6px #0001';label.textContent=String(d.kaptName||'아파트');
 new maps.CustomOverlay({map,position:center,content:label,yAnchor:2.1});
 map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);
 map.addControl(new maps.MapTypeControl(),maps.ControlPosition.TOPRIGHT);
 link.href='https://map.kakao.com/link/map/'+encodeURIComponent(String(d.kaptName||'아파트'))+','+point.y+','+point.x;
 reset.hidden=false;reset.onclick=()=>{map.setLevel(4);map.setCenter(center);};
 }catch{if(epoch===aptEpoch&&mapEl.isConnected)mapEl.replaceChildren(aptText('p','지도를 불러올 수 없습니다. 아래 카카오맵 링크에서 위치를 확인해 주세요.','map-message'));}
}
