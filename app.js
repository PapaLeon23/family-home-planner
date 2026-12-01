const BASE='https://aizqybcctxbwenjwgefj.supabase.co';
const KEY='sb_publishable_Wy9c66G7-QgBeDQQA09hsQ_-oAvYkZP';
const $=s=>document.querySelector(s);
let session=null;
async function request(path,options={}){const response=await fetch(BASE+path,{...options,headers:{apikey:KEY,'Content-Type':'application/json',...(options.headers||{})}});let data;try{data=await response.json()}catch{data=null}return {ok:response.ok,status:response.status,data};}
$('#login').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:$('#email').value,password:$('#password').value})});if(!r.ok||!r.data?.access_token){$('#authStatus').textContent='로그인 실패: 이메일, 비밀번호 또는 계정 활성화 상태를 확인하세요.';return}session=r.data;$('#authStatus').textContent='로그인 성공';$('#login').hidden=true;$('#logout').hidden=false;$('#loginScreen').hidden=true;$('#appScreen').hidden=false;showPage('home')}catch{$('#authStatus').textContent='네트워크 오류'}finally{$('#password').value='';b.disabled=false}};
$('#logout').onclick=async()=>{try{if(session)await request('/auth/v1/logout',{method:'POST',headers:{Authorization:'Bearer '+session.access_token}})}finally{session=null;$('#appScreen').hidden=true;$('#loginScreen').hidden=false;$('#login').hidden=false;$('#logout').hidden=true;$('#authStatus').textContent='로그아웃되었습니다.'}};

const family=document.createElement('section');family.hidden=true;family.innerHTML='<h2>우리 가족 프로필</h2><p>한 번 등록하면 두 계정에서 공유합니다. 저장된 정보는 로그인한 가족만 조회할 수 있습니다.</p><pre id="familyStatus" role="status">설정 확인 필요</pre><form id="familyForm" hidden novalidate><div class="grid" id="parentFields"></div><h3>자녀 정보</h3><div id="childrenFields"></div><p><button type="button" id="addChild">자녀 추가</button></p><div class="grid"><div><label for="moveDate">이사 예정일</label><input id="moveDate" type="date"></div><div><label for="careEnd">필요 돌봄 종료시간</label><input id="careEnd" type="time" value="19:00"></div></div><p><button type="submit">가족 정보 저장</button> <button type="button" id="reloadFamily">다시 불러오기</button></p><p id="saveStatus" role="status" aria-live="polite" style="font-weight:600;min-height:24px"></p></form>';$('#familyMount').append(family);
let familyId=null,profileVersion=null,profileEpoch=0,savedProfile={},favoriteEpoch=0;
const parentFields=family.querySelector('#parentFields');
for(let i=0;i<2;i++){const div=document.createElement('div');div.className='tile';div.innerHTML='<h3>보호자 '+(i+1)+'</h3><label>호칭<input id="p'+i+'name" maxlength="40"></label><label>직장명<input id="p'+i+'work" maxlength="100"></label><label>직장 주소<input id="p'+i+'address" maxlength="300"></label><input type="hidden" id="p'+i+'start"><input type="hidden" id="p'+i+'end"><label>근무 유형<select id="p'+i+'workType"><option value="flex">유연근무</option><option value="shift">스케줄 근무</option><option value="fixed">고정 근무</option></select></label><label>선호 교통수단<select id="p'+i+'mode"><option value="transit">대중교통</option><option value="car">자가용</option><option value="both">둘 다 비교</option></select></label>';parentFields.append(div);}
function addChildRow(c={}){const div=document.createElement('div');div.className='tile';div.innerHTML='<div class="grid"><label>자녀 호칭<input class="child-name" maxlength="40" required></label><label>생년월일<input class="child-birth" type="date" required></label></div><button type="button">삭제</button>';div.querySelector('.child-name').value=c.name||'';div.querySelector('.child-birth').value=c.birth||'';div.querySelector('button').onclick=()=>div.remove();$('#childrenFields').append(div);}
$('#addChild').onclick=()=>{if($('#childrenFields').children.length<10)addChildRow();};
function fillProfile(p={}){for(let i=0;i<2;i++){const v=p.parents?.[i]||{};for(const k of ['name','work','address','start','end','mode','workType'])$('#p'+i+k).value=v[k]??({name:i===0?'아빠':'엄마',start:'09:00',end:'18:00',mode:'transit',workType:i===0?'flex':'shift'}[k]||'');}$('#childrenFields').replaceChildren();for(const c of (Array.isArray(p.children)?p.children.slice(0,10):[]))addChildRow(c);$('#moveDate').value=p.moveDate||'';$('#careEnd').value=p.careEnd||'19:00';}
async function loadFamily(){if(!session)return;const epoch=++profileEpoch;const token=session.access_token;familyId=null;profileVersion=null;$('#familyForm').hidden=true;$('#familyStatus').textContent='가족 정보 조회 중...';try{const headers={Authorization:'Bearer '+token};const m=await request('/rest/v1/family_access?select=family_id',{headers});if(epoch!==profileEpoch||!session)return;if(!m.ok||!Array.isArray(m.data)||m.data.length!==1){$('#familyStatus').textContent='가족 DB 및 계정 연결을 먼저 완료하세요. (HTTP '+m.status+')';return;}const id=m.data[0].family_id;const q=await request('/rest/v1/family_profiles?select=profile,updated_at&family_id=eq.'+encodeURIComponent(id),{headers});if(epoch!==profileEpoch||!session)return;if(!q.ok||!Array.isArray(q.data)||q.data.length!==1){$('#familyStatus').textContent='가족 프로필을 찾을 수 없습니다.';return;}familyId=id;profileVersion=q.data[0].updated_at;savedProfile=q.data[0].profile||{};fillProfile(savedProfile);syncFavoriteButtons();$('#familyForm').hidden=false;$('#familyStatus').textContent='가족 정보 연결 완료';}catch{if(epoch===profileEpoch)$('#familyStatus').textContent='가족 정보 조회 실패';}}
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
 const r=await request('/rest/v1/family_profiles?family_id=eq.'+encodeURIComponent(familyId)+'&updated_at=eq.'+encodeURIComponent(profileVersion),{method:'PATCH',headers:{Authorization:'Bearer '+session.access_token,Prefer:'return=representation'},body:JSON.stringify({profile:{...savedProfile,parents,children,moveDate:$('#moveDate').value,careEnd:$('#careEnd').value},updated_at:new Date().toISOString()}),signal:AbortSignal.timeout(15000)});
 if(epoch!==profileEpoch)return;
 if(r.ok&&Array.isArray(r.data)&&r.data.length===1){profileVersion=r.data[0].updated_at;savedProfile=r.data[0].profile||savedProfile;saveMessage('✓ 가족 정보 저장 완료');}
 else if(r.ok)saveMessage('저장된 행이 없습니다. 다른 기기에서 수정했거나 접근 권한이 변경되었습니다. 다시 불러와 주세요.');
 else saveMessage('저장 실패 (HTTP '+r.status+', 코드 '+String(r.data?.code||'없음').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,30)+')');
 }catch{if(epoch===profileEpoch)saveMessage('저장 중 오류가 발생했습니다. 입력은 유지됩니다. 다시 시도해 주세요.');}finally{b.disabled=false;}
};
new MutationObserver(()=>{family.hidden=$('#logout').hidden;if(family.hidden){profileEpoch++;familyId=null;profileVersion=null;savedProfile={};favoriteFilter='all';favoriteEpoch++;$('#favoritesMount').replaceChildren();$('#comparisonMount').replaceChildren();fillProfile({});$('#familyForm').hidden=true;$('#familyStatus').textContent='로그인 필요';}else loadFamily();}).observe($('#logout'),{attributes:true,attributeFilter:['hidden']});

new MutationObserver(()=>{if($('#logout').hidden)$('#saveStatus').textContent='';}).observe($('#logout'),{attributes:true,attributeFilter:['hidden']});
function showPage(page){if(!session)return;for(const p of ['home','favorites','family'])$('#'+p+'Page').hidden=p!==page;document.querySelectorAll('[data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===page);if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});window.scrollTo({top:0,behavior:'auto'});if(page==='favorites')openFavorites();if(page==='home'&&activeMap){requestAnimationFrame(()=>{activeMap.relayout();if(activeMap._fhpCenter)activeMap.setCenter(activeMap._fhpCenter);});}}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>showPage(b.dataset.page));


let aptEpoch=0;
let activePlace=null,activeMap=null;
function aptText(tag,value,cls){const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el;}
async function aptCall(payload){if(!session)throw Error('login');const r=await request('/functions/v1/apt-search',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body:JSON.stringify(payload),signal:AbortSignal.timeout(90000)});if(!r.ok){const err=new Error(r.status===401?'login':'lookup');err.status=r.status;err.code=String(r.data?.error||'');throw err;}return r.data;}
function aptStatus(message){const box=$('#aptResults');box.hidden=false;box.replaceChildren(aptText('p',message,'muted'));}
function aptList(title,items,select,description){const box=$('#aptResults');box.hidden=false;box.replaceChildren(aptText('h3',title));if(description)box.append(aptText('p',description,'muted'));const list=document.createElement('div');list.className='result-list';for(const item of items){const row=document.createElement('div');row.className='result-item';const info=document.createElement('div');info.append(aptText('strong',item.name),aptText('small',item.roadAddress||item.address||'주소는 상세정보에서 확인'));const button=aptText('button','선택','secondary');button.type='button';button.onclick=()=>select(item);row.append(info,button);list.append(row);}box.append(list);}
$('#aptSearch').onsubmit=async e=>{e.preventDefault();const query=$('#aptQuery').value.trim();if(query.length<2)return;const epoch=++aptEpoch;activePlace=null;activeMap=null;$('#aptDetail').hidden=true;$('#aptDetail').replaceChildren();aptStatus('아파트를 검색하고 있습니다…');const b=e.target.querySelector('button');b.disabled=true;try{const r=await aptCall({action:'search',query});if(epoch!==aptEpoch)return;if(!r.places?.length){aptStatus('검색 결과가 없습니다. 지역명과 아파트 단지명을 함께 입력해 보세요.');return;}aptList('검색 결과',r.places,matchApartment,'주소를 확인한 뒤 원하는 단지를 선택하세요.');}catch{if(epoch===aptEpoch)aptStatus('현재 단지 정보를 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.');}finally{b.disabled=false;}};
async function matchApartment(place){const epoch=++aptEpoch;activePlace=place;activeMap=null;$('#aptDetail').hidden=true;aptStatus('공동주택 등록 정보를 확인하고 있습니다…');try{const r=await aptCall({action:'match',name:place.name,x:place.x,y:place.y});if(epoch!==aptEpoch)return;if(!r.candidates?.length){aptStatus('공동주택 등록 정보를 찾지 못했습니다. '+(r.complete?'다른 단지명으로 검색해 보세요.':'일부 목록만 조회되었습니다. 다시 검색해 보세요.'));return;}if(r.complete&&r.candidates.length===1&&r.candidates[0].exact){await showApartment(r.candidates[0]);return;}aptList('공동주택 등록 단지',r.candidates,showApartment,'공식 단지명과 주소를 확인해 선택하세요. '+(r.complete?'':'일부 목록만 조회되었습니다.'));}catch{if(epoch===aptEpoch)aptStatus('현재 공동주택 등록 정보를 조회할 수 없습니다.');}}
async function showApartment(item){const epoch=++aptEpoch;const box=$('#aptDetail');box.hidden=false;box.replaceChildren(aptText('p','단지 상세정보를 불러오고 있습니다…'));try{const r=await aptCall({action:'detail',code:item.code});if(epoch!==aptEpoch)return;const d=r.detail;if(!d){box.replaceChildren(aptText('p','상세정보가 없습니다.'));return;}$('#aptResults').hidden=true;const fmt=v=>v==null||v===''?'정보 없음':String(v);const num=(v,u)=>v==null||v===''||!Number.isFinite(Number(v))?'정보 없음':Number(v).toLocaleString('ko-KR')+u;const date=String(d.kaptUsedate||'');box.replaceChildren(aptText('div','APARTMENT OVERVIEW','eyebrow'),aptText('h2',fmt(d.kaptName)),aptText('p',fmt(d.doroJuso||d.kaptAddr),'muted'));attachFavoriteButton(box,d);const grid=document.createElement('div');grid.className='detail-grid';for(const [label,value] of [['세대수',num(d.kaptdaCnt,'세대')],['동수',num(d.kaptDongCnt,'개 동')],['사용승인일',/^\d{8}$/.test(date)?date.slice(0,4)+'.'+date.slice(4,6)+'.'+date.slice(6):fmt(date)],['난방 방식',fmt(d.codeHeatNm)],['최고 층수',num(d.kaptTopFloor,'층')],['분양 유형',fmt(d.codeSaleNm)],['시공사',fmt(d.kaptBcompany)],['시행사',fmt(d.kaptAcompany)],['경과연수',/^\d{8}$/.test(date)?Math.max(0,new Date().getFullYear()-Number(date.slice(0,4)))+'년 (연도 기준)':'정보 없음']]){const metric=document.createElement('div');metric.className='metric';metric.append(aptText('small',label),aptText('strong',value));grid.append(metric);}const layout=document.createElement('div');layout.className='apt-overview-layout';layout.append(grid);box.append(layout,aptText('p','출처: 국토교통부 공동주택 기본정보 · 위치: 카카오맵','status'));attachApartmentMap(layout,d,activePlace,epoch);attachAnalysis(box,d,epoch);box.scrollIntoView({behavior:'smooth',block:'start'});}catch{if(epoch===aptEpoch)box.replaceChildren(aptText('p','현재 단지 상세정보를 조회할 수 없습니다.'));}}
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

function attachAnalysis(box,d,epoch){
 const panel=document.createElement('div');panel.className='analysis-panel';
 const tabs=document.createElement('div');tabs.className='analysis-tabs';
 const content=document.createElement('div');panel.append(tabs,content);box.append(panel);
 const labels=['실거래가','출퇴근','어린이집','초등학교','생활환경','자금 계획'];
 const buttons=labels.map((label,i)=>{const b=aptText('button',label,i===0?'active':'');b.type='button';tabs.append(b);return b;});
 const controls=document.createElement('div');controls.className='trade-controls';
 function selectField(title,options){const label=aptText('label',title);const sel=document.createElement('select');for(const [v,t] of options){const o=aptText('option',t);o.value=v;sel.append(o);}label.append(sel);controls.append(label);return sel;}
 const area=selectField('전용면적',[['','조회 후 선택']]);
 const period=selectField('조회 기간',[['6','최근 6개월'],['12','최근 1년'],['36','최근 3년'],['60','최근 5년']]);
 const kind=document.createElement('select');kind.setAttribute('aria-label','거래 유형 필터');for(const [v,t] of [['all','전체'],['sale','매매'],['rent','전세'],['monthly','월세']]){const o=aptText('option',t);o.value=v;kind.append(o);}
 const reload=aptText('button','조회 / 다시 시도','secondary');reload.type='button';controls.append(reload);
 const status=aptText('p','실거래가를 불러오고 있습니다…','muted');status.setAttribute('role','status');
 const body=document.createElement('div');content.append(controls,status,body);
 const cache=new Map();const included=new Set();let running=0,selectedMonths=[],tradePage=1;const review=document.createElement('div');review.className='trade-review';content.insertBefore(review,body);
 function monthsFor(n){const now=new Date(Date.now()+9*3600000);return Array.from({length:n},(_,i)=>{const t=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-i,1));return String(t.getUTCFullYear())+String(t.getUTCMonth()+1).padStart(2,'0');});}
 const price=v=>v==null?'거래 없음':(v/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억 원';
 const band=v=>String(Math.floor(v+0.00001));
 function rows(){return selectedMonths.flatMap(m=>{const x=cache.get(m);return x&&!x.errors?.length?[...(x.rows||[]),...(x.candidates||[]).filter(c=>included.has(c.id)).flatMap(c=>c.rows||[])]:[];});}
 function renderReview(){review.replaceChildren();const candidates=new Map();for(const m of selectedMonths){const v=cache.get(m);if(!v||v.errors?.length)continue;for(const c of v.candidates||[]){const old=candidates.get(c.id)||{...c,count:0};old.count+=(c.rows||[]).length;candidates.set(c.id,old);}}if(!candidates.size){review.hidden=true;return;}review.hidden=false;review.append(aptText('h3','관련 단지 확인'),aptText('p','같은 법정동·준공연도의 유사 단지명입니다. 실제 동일 관리단지에 속하는 경우에만 선택하세요. 선택한 거래만 분석에 합산합니다.','muted'));for(const c of [...candidates.values()].sort((a,b)=>a.name.localeCompare(b.name,'ko'))){const label=document.createElement('label');label.className='trade-review-row';const check=document.createElement('input');check.type='checkbox';check.checked=included.has(c.id);check.onchange=()=>{if(check.checked)included.add(c.id);else included.delete(c.id);tradePage=1;updateAreas();render();};label.append(check,aptText('span',c.name+' · 지번 '+(c.lot||'미제공')+' · '+c.year+'년 · '+c.count+'건'));review.append(label);}}
 function updateAreas(){const previous=area.value;const sizes=[...new Set(rows().map(r=>band(r.area)))].sort((a,b)=>Number(a)-Number(b));area.replaceChildren();if(!sizes.length){const o=aptText('option','거래 데이터 없음');o.value='';area.append(o);return;}for(const size of sizes){const o=aptText('option',size+'㎡대');o.value=size;area.append(o);}area.value=sizes.includes(previous)?previous:sizes.includes('84')?'84':sizes[0];}
 function render(){if(epoch!==aptEpoch||!panel.isConnected)return;body.replaceChildren();const data=rows().filter(r=>band(r.area)===area.value).sort((a,b)=>b.date.localeCompare(a.date));if(!data.length){body.append(aptText('p','선택 기간에 자동 매칭된 거래가 없습니다. 관련 단지 후보가 있다면 위에서 확인해 주세요.','muted'));return;}
 const sale=data.filter(r=>r.type==='sale'),rent=data.filter(r=>r.type==='rent'),ratio=sale.length&&rent.length?(rent[0].amount/sale[0].amount*100).toFixed(1)+'%':'정보 없음';
 const cards=document.createElement('div');cards.className='detail-grid trade-metrics';
 for(const [label,value,sub] of [['최근 매매',price(sale[0]?.amount),sale[0]?.date||''],['최근 전세',price(rent[0]?.amount),rent[0]?.date||''],['전세가율',ratio,'최근 매매·전세 거래 기준']]){const el=document.createElement('div');el.className='metric';el.append(aptText('small',label),aptText('strong',value),aptText('small',sub));cards.append(el);}body.append(cards);
 const chart=document.createElement('div');chart.className='trade-chart-box';chart.append(aptText('h3','월별 실거래가 추이'),aptText('small','월별 거래 중앙값 · 억 원 · 거래 없는 달은 점 없이 연결'));
 const series=['sale','rent'].map(type=>selectedMonths.slice().reverse().map(m=>{const values=data.filter(r=>r.type===type&&r.date.replace(/-/g,'').slice(0,6)===m).map(r=>r.amount/10000).sort((a,b)=>a-b);return values.length?(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2:null;}));
 const all=series.flat().filter(v=>v!==null);
 if(all.length){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 720 250');svg.setAttribute('class','trade-chart');svg.setAttribute('role','img');svg.setAttribute('aria-label','월별 매매 및 전세 실거래 중앙값');const lo=Math.max(0,Math.floor(Math.min(...all)-1)),hi=Math.max(lo+1,Math.ceil(Math.max(...all)+1));const x=i=>55+i*640/Math.max(1,selectedMonths.length-1),y=v=>205-(v-lo)*175/(hi-lo);function shape(tag,attrs,txt){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(txt!==undefined)e.textContent=txt;svg.append(e);return e;}for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4;shape('line',{x1:55,x2:695,y1:y(v),y2:y(v),stroke:'#dce5df'});shape('text',{x:47,y:y(v)+4,'text-anchor':'end','font-size':11,fill:'#6c7c75'},v.toFixed(1));}
 const chronological=selectedMonths.slice().reverse();chronological.forEach((m,i)=>{if(i===0||i===chronological.length-1||(i%Math.ceil(chronological.length/6)===0&&chronological.length-1-i>=Math.ceil(chronological.length/6)/2))shape('text',{x:x(i),y:229,'text-anchor':'middle','font-size':10,fill:'#6c7c75'},m.slice(2,4)+'.'+m.slice(4));});
 series.forEach((values,j)=>{const color=['#286653','#d49b50'][j];let previous=null;values.forEach((v,i)=>{if(v===null){return;}if(previous!==null)shape('line',{x1:x(previous),y1:y(values[previous]),x2:x(i),y2:y(v),stroke:color,'stroke-width':2});const dot=shape('circle',{cx:x(i),cy:y(v),r:3,fill:color});const t=document.createElementNS(ns,'title');t.textContent=chronological[i]+' '+v.toFixed(2)+'억';dot.append(t);previous=i;});});const tip=document.createElement('div');tip.className='chart-tooltip';tip.hidden=true;tip.setAttribute('role','status');const legend=document.createElement('div');legend.className='trade-legend';for(const [name,cls] of [['매매','sale'],['전세','rent']]){const item=document.createElement('span');item.append(aptText('i','','legend-dot '+cls),document.createTextNode(name));legend.append(item);}chart.append(svg,tip,legend);
 chronological.forEach((m,i)=>{const left=Math.max(40,x(i)-640/Math.max(1,chronological.length-1)/2);const hit=shape('rect',{x:left,y:25,width:Math.min(710,x(i)+640/Math.max(1,chronological.length-1)/2)-left,height:195,fill:'transparent',tabindex:0,role:'button','aria-label':m.slice(0,4)+'년 '+m.slice(4)+'월 중앙값'});const show=()=>{tip.replaceChildren(aptText('strong',m.slice(0,4)+'년 '+Number(m.slice(4))+'월'),aptText('div','매매 중앙값: '+(series[0][i]===null?'거래 없음':price(series[0][i]*10000))),aptText('div','전세 중앙값: '+(series[1][i]===null?'거래 없음':price(series[1][i]*10000))));tip.hidden=false;const rect=chart.getBoundingClientRect(),sr=svg.getBoundingClientRect(),matrix=svg.getScreenCTM();const anchor=new DOMPoint(x(i),series[0][i]===null?(series[1][i]===null?100:y(series[1][i])):y(series[0][i]));const point=matrix?anchor.matrixTransform(matrix):{x:sr.left+x(i)/720*sr.width,y:sr.top+sr.height/2};const tw=tip.offsetWidth,th=tip.offsetHeight;tip.style.left=Math.max(8,Math.min(chart.clientWidth-tw-8,point.x-rect.left-tw/2))+'px';const above=point.y-rect.top-th-12;tip.style.top=Math.max(8,Math.min(chart.clientHeight-th-8,above>=8?above:point.y-rect.top+12))+'px';};hit.addEventListener('pointerenter',show);hit.addEventListener('pointerleave',()=>{tip.hidden=true;});hit.addEventListener('focus',show);hit.addEventListener('blur',()=>{tip.hidden=true;});hit.addEventListener('click',show);hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}});});
 }else chart.append(aptText('p','매매·전세 데이터 없음','muted'));body.append(chart);
 const selected=data.filter(r=>kind.value==='all'||r.type===kind.value);const tableHead=document.createElement('div');tableHead.className='trade-list-heading';tableHead.append(aptText('h3','거래 내역 · '+selected.length.toLocaleString('ko-KR')+'건'),kind);body.append(tableHead);
 const wrap=document.createElement('div');wrap.className='trade-table-wrap';const table=document.createElement('table');table.className='trade-table';const head=document.createElement('thead'),hr=document.createElement('tr');table.classList.add('combined-table');const cols=document.createElement('colgroup');for(const width of ['16%','27%','13%','9%','11%','24%']){const col=document.createElement('col');col.style.width=width;cols.append(col);}table.append(cols);for(const t of ['계약일','신고 단지명','전용면적','층','계약 구분','거래금액'])hr.append(aptText('th',t));head.append(hr);table.append(head);const tbody=document.createElement('tbody');const pageCount=Math.max(1,Math.ceil(selected.length/5));tradePage=Math.min(pageCount,Math.max(1,tradePage));for(const r of selected.slice((tradePage-1)*5,tradePage*5)){const tr=document.createElement('tr');for(const v of [r.date,r.reportedName||'-',r.area+'㎡',r.floor?r.floor+'층':'-',({sale:'매매',rent:'전세',monthly:'월세'})[r.type]||'-',r.type==='sale'?price(r.amount):'보증금 '+price(r.amount)+(r.type==='monthly'?' / 월 '+r.monthly.toLocaleString('ko-KR')+'만 원':' / 월 0원')])tr.append(aptText('td',v));tbody.append(tr);}table.append(tbody);wrap.append(table);body.append(wrap);const pages=document.createElement('div');pages.className='trade-pagination';pages.append(aptText('span',selected.length?((tradePage-1)*5+1)+'–'+Math.min(tradePage*5,selected.length)+' / '+selected.length+'건':'0건','muted'));const pageButton=(label,p,disabled=false,active=false)=>{const b=aptText('button',label,active?'active':'secondary');b.type='button';b.disabled=disabled;if(active)b.setAttribute('aria-current','page');b.onclick=()=>{tradePage=p;render();};pages.append(b);};pageButton('‹',tradePage-1,tradePage===1);let first=Math.max(1,Math.min(tradePage-2,pageCount-4));for(let p=first;p<=Math.min(pageCount,first+4);p++)pageButton(String(p),p,false,p===tradePage);pageButton('›',tradePage+1,tradePage===pageCount);if(selected.length>5)body.append(pages);body.append(aptText('p','국토교통부 실거래가 공개자료 · 계약일 기준 · 매매 해제 신고 제외 · 페이지당 5건. 면적은 정수 구간으로 묶으며 시세 또는 호가가 아닙니다. 최근 거래는 신고 지연으로 변경될 수 있습니다.','trade-note'));
 }
 async function load(){tradePage=1;const run=++running;selectedMonths=monthsFor([6,12,36,60].includes(Number(period.value))?Number(period.value):6);reload.disabled=true;period.disabled=false;body.replaceChildren();try{for(let i=0;i<selectedMonths.length;i+=3){if(epoch!==aptEpoch||run!==running)return;const batch=selectedMonths.slice(i,i+3).filter(m=>!cache.has(m)||cache.get(m).errors?.length);if(batch.length){status.textContent='실거래가 조회 중 · '+Math.min(i+3,selectedMonths.length)+' / '+selectedMonths.length+'개월';try{const res=await aptCall({action:'trades',code:d.kaptCode,months:batch});if(epoch!==aptEpoch||run!==running)return;for(const m of res.months||[])cache.set(m.month,m);for(const m of batch)if(!cache.has(m))cache.set(m,{month:m,rows:[],errors:['missing']});}catch{if(epoch!==aptEpoch||run!==running)return;for(const m of batch)cache.set(m,{month:m,rows:[],errors:['request']});if(i===0&&!selectedMonths.some(m=>cache.has(m)&&!cache.get(m).errors?.length)){status.textContent='현재 실거래가를 조회할 수 없습니다. 다시 시도해 주세요.';return;}}}renderReview();updateAreas();render();}
 const failed=selectedMonths.filter(m=>!cache.has(m)||cache.get(m).errors?.length).length;status.textContent=failed?'일부 월 조회 실패 ('+failed+'개월). 완료된 월만 표시합니다. 다시 시도할 수 있습니다.':'조회 완료 · '+selectedMonths.length+'개월 · 아래 분석은 확인된 단지 및 선택한 관련 단지 기준';}finally{if(run===running){reload.disabled=false;period.disabled=false;}}}
 const commute=document.createElement('div'),childcare=document.createElement('div'),school=document.createElement('div'),neighborhood=document.createElement('div'),finance=document.createElement('div');school.className='school-panel';panel.append(commute,childcare,school,neighborhood,finance);const panels=[content,commute,childcare,school,neighborhood,finance],started=new Set([0]);panels.slice(1).forEach(v=>v.hidden=true);
 function switchTab(i){panels.forEach((v,j)=>v.hidden=i!==j);buttons.forEach((v,j)=>v.classList.toggle('active',i===j));if(!started.has(i)){started.add(i);if(i===1)renderCommute(commute,d,epoch);if(i===2)renderChildcare(childcare,d,epoch);if(i===3)renderSchools(school,d,epoch);if(i===4)renderNeighborhood(neighborhood,d,epoch);if(i===5)renderFinance(finance,d,epoch);}requestAnimationFrame(()=>panels[i].querySelectorAll('.apt-map').forEach(el=>{if(el._fhpMap){el._fhpMap.relayout();if(el._fhpBounds)el._fhpMap.setBounds(el._fhpBounds);}}));}
 for(let i=0;i<6;i++)buttons[i].onclick=()=>switchTab(i);
 area.onchange=()=>{tradePage=1;render();};kind.onchange=()=>{tradePage=1;render();};period.onchange=load;reload.onclick=load;load();
}

async function transitRoutes(from,to,key){
 if(!key)throw Error('missing_key');
 key=String(key).trim();if(/%[0-9a-f]{2}/i.test(key)){try{key=decodeURIComponent(key)}catch{}}
 const u=new URL('https://api.odsay.com/v1/api/searchPubTransPathT');
 for(const [k,v] of Object.entries({SX:from.x,SY:from.y,EX:to.x,EY:to.y,apiKey:key}))u.searchParams.set(k,String(v));
 let res;try{res=await fetch(u,{signal:AbortSignal.timeout(18000),referrerPolicy:'strict-origin-when-cross-origin'});}catch{throw Error('network');}
 let data;try{data=await res.json();}catch{throw Error('http_'+res.status);}
 if(data.error){const e=Array.isArray(data.error)?data.error[0]:data.error;const code=String(e?.code??'unknown').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,30);throw Error('odsay_'+code);}
 if(!res.ok)throw Error('http_'+res.status);
 return (Array.isArray(data.result?.path)?data.result.path:[]).filter(p=>Number.isFinite(Number(p.info?.totalTime))&&Number(p.info.totalTime)>0).sort((a,b)=>Number(a.info.totalTime)-Number(b.info.totalTime)).slice(0,3);
}
async function renderCommute(panel,d,epoch){
 panel.replaceChildren(aptText('h3','부부 출퇴근 분석'),aptText('p','등록된 직장 주소를 기준으로 편도 경로를 조회합니다.','muted'));
 const status=aptText('p','직장 위치 및 이동 경로 확인 중…','muted');status.setAttribute('role','status');panel.append(status);
 const retry=aptText('button','다시 조회','secondary');retry.type='button';retry.onclick=()=>renderCommute(panel,d,epoch);
 try{
 const data=await aptCall({action:'commute',code:d.kaptCode,place:activePlace?{x:activePlace.x,y:activePlace.y}:null});if(epoch!==aptEpoch||!panel.isConnected)return;
 const key=data.transitKey;delete data.transitKey;
 const results=await Promise.all(data.parents.map(async p=>{let routes=[];let failed=false;if(p.work){try{routes=await transitRoutes(data.home,p.work,key);}catch(e){failed=true;console.warn('ODsay route status',e.message);}}return {...p,mode:'transit',routes,failed};}));
 if(epoch!==aptEpoch||!panel.isConnected)return;
 status.textContent='아파트 → 직장 편도 기준 · 대중교통은 검색 시 제공되는 예상 경로이며 실제 출퇴근 시간대와 다를 수 있습니다.';
 const grid=document.createElement('div');grid.className='commute-grid';panel.append(grid);
 for(const p of results){const card=document.createElement('div');card.className='tile commute-card';card.append(aptText('h3',p.name+' · '+p.workName));grid.append(card);
 if(!p.work){card.append(aptText('p','직장 주소를 확인해 주세요.','muted'));continue;}
 if(p.mode!=='car'){card.append(aptText('h3','대중교통'));if(!p.routes.length)card.append(aptText('p',p.failed?'현재 대중교통 경로를 조회할 수 없습니다.':'검색된 대중교통 경로가 없습니다.','muted'));
 for(const [i,r] of p.routes.entries()){const box=document.createElement('div');box.className='commute-route';const info=r.info;box.append(aptText('strong',(i===0?'최단 시간 · ':'대안 '+i+' · ')+info.totalTime+'분'),aptText('p','환승 '+Math.max(0,Number(info.busTransitCount||0)+Number(info.subwayTransitCount||0)-1)+'회 · 도보 '+((r.subPath||[]).some(v=>v.trafficType===3)?(r.subPath||[]).filter(v=>v.trafficType===3).reduce((sum,v)=>sum+(Number(v.sectionTime)||0),0)+'분':'정보 없음'),'muted'));
 const legs=document.createElement('div');legs.className='commute-legs';for(const sub of r.subPath||[]){const name=sub.trafficType===3?'도보':sub.trafficType===2?(sub.lane||[]).map(v=>v.busNo).filter(Boolean).join(' / '): (sub.lane||[]).map(v=>v.name).filter(Boolean).join(' / ');legs.append(aptText('div',(name||'이동')+' · '+(sub.sectionTime??'?')+'분'+(sub.startName?' · '+sub.startName+' → '+(sub.endName||'') : '')));}box.append(legs);card.append(box);}
 }
 
 const link=aptText('a','카카오맵에서 길찾기 ↗');link.href='https://map.kakao.com/link/from/'+encodeURIComponent(d.kaptName)+','+data.home.y+','+data.home.x+'/to/'+encodeURIComponent(p.workName)+','+p.work.y+','+p.work.x;link.target='_blank';link.rel='noopener noreferrer';card.append(link);
 }
 const mapEl=document.createElement('div');mapEl.className='apt-map commute-map';const footer=document.createElement('div');footer.className='commute-footer';footer.append(retry,aptText('small','지도는 자택·직장 위치를 표시합니다. 대중교통 이동 경로선은 아직 제공하지 않습니다.','muted'));panel.append(aptText('h3','자택 및 직장 위치'),mapEl,footer);
 try{const maps=await loadKakaoSdk();if(epoch!==aptEpoch||!mapEl.isConnected)return;const center=new maps.LatLng(data.home.y,data.home.x);const map=new maps.Map(mapEl,{center,level:6});const bounds=new maps.LatLngBounds();function marker(point,title){const pos=new maps.LatLng(point.y,point.x);bounds.extend(pos);new maps.Marker({map,position:pos,title});const label=document.createElement('div');label.className='commute-map-label';label.textContent=title;new maps.CustomOverlay({map,position:pos,content:label,yAnchor:2.1});}marker(data.home,d.kaptName);for(const [i,p] of results.entries()){if(!p.work)continue;marker(p.work,p.name+' · '+p.workName);}mapEl._fhpBounds=bounds;map.setBounds(bounds);map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);}catch{mapEl.replaceChildren(aptText('p','지도를 불러올 수 없습니다.','map-message'));}
 }catch(error){if(epoch===aptEpoch&&panel.isConnected){console.warn('Commute lookup failed',{status:error?.status,code:error?.code});status.textContent=error?.code==='home_address'?'아파트 위치를 확인하지 못했습니다. 단지를 다시 검색해 주세요.':error?.code==='profile'?'저장된 가족 정보를 확인할 수 없습니다. 가족 설정에서 저장해 주세요.':error?.status===401?'로그인 시간이 만료되었습니다. 다시 로그인해 주세요.':'현재 출퇴근 정보를 조회할 수 없습니다. 다시 시도해 주세요.';panel.append(retry);}}
}


function childcareNeeds(){const move=$('#moveDate').value||new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});const year=Number(move.slice(0,4))-(Number(move.slice(5,7))<3?1:0);const kids=Array.from($('#childrenFields').children).map(el=>({name:el.querySelector('.child-name').value,birth:el.querySelector('.child-birth').value})).filter(c=>/^\d{4}-\d{2}-\d{2}$/.test(c.birth));return {move,year,kids:kids.map(c=>({...c,age:Math.max(0,year-Number(c.birth.slice(0,4))-1),eligible:c.birth<=move&&year-Number(c.birth.slice(0,4))-1<=5})),careEnd:$('#careEnd').value||'19:00'};}
function rankChildcare(facilities,needs){
 const children=needs.kids.filter(c=>c.eligible);if(!children.length)return [];
 const mixFor=age=>age===0?[]:age<=2?['m2']:age<=4?['m3','m5']:['m5'];
 return facilities.flatMap(f=>{
 const matches=children.map(c=>{const exact=f.ages?.find(a=>a.age===c.age);if(exact?.classes>0)return {...c,kind:'exact',classes:exact.classes,children:exact.children};const mixed=(f.mixed||[]).filter(m=>mixFor(c.age).includes(m.code)&&m.classes>0);if(mixed.length)return {...c,kind:'mixed',classes:mixed.reduce((n,v)=>n+v.classes,0),children:null};return {...c,kind:'none'};});
 if(matches.some(c=>c.kind==='none'))return [];
 if(/직장/.test(f.type||''))return [];
 if(f.capacity==null||f.enrolled==null||f.capacity-f.enrolled<children.length)return [];
 const extension=/(?:시간\s*연장|연장\s*보육|연장\s*반|야간\s*연장)/.test(f.special||'');
 return [{...f,matches,extension,exact:matches.filter(c=>c.kind==='exact').length,free:f.capacity-f.enrolled}];
 }).sort((a,b)=>b.exact-a.exact||Number(b.extension)-Number(a.extension)||a.distance-b.distance||a.name.localeCompare(b.name,'ko'));
}
async function renderChildcare(panel,d,epoch){
 panel.replaceChildren(aptText('h3','우리 아이 어린이집 추천'));
 const status=aptText('p','가족 정보와 어린이집 정보를 확인하고 있습니다…','muted');status.setAttribute('role','status');panel.append(status);
 const retry=aptText('button','다시 조회','secondary');retry.type='button';retry.onclick=()=>renderChildcare(panel,d,epoch);
 try{
 if(!profileVersion)await loadFamily();if(epoch!==aptEpoch||!panel.isConnected)return;
 if(!profileVersion){status.textContent='가족 설정에서 자녀 정보와 이사 예정일을 저장해 주세요.';panel.append(retry);return;}
 const needs=childcareNeeds(),eligible=needs.kids.filter(c=>c.eligible);
 const summary=document.createElement('div');summary.className='tile childcare-summary';summary.append(aptText('strong',needs.year+'학년도 보육반 기준'),aptText('p','이사 기준일 '+needs.move+' · 필요 돌봄 종료 '+needs.careEnd));
 for(const c of needs.kids)summary.append(aptText('p',c.name+' · '+(c.eligible?c.age+'세반':c.birth>needs.move?'이사일 기준 출생 전':'초등학교 연령')));panel.append(summary);
 if(!eligible.length){status.textContent='이사 예정일 기준 어린이집 보육연령에 해당하는 자녀가 없습니다. 가족 설정을 확인하세요.';panel.append(retry);return;}
 const r=await aptCall({action:'childcare',code:d.kaptCode});if(epoch!==aptEpoch||!panel.isConnected)return;
 const ranked=rankChildcare(r.facilities,needs),recommended=ranked.slice(0,5);
 status.textContent='같은 시·군·구 내 1.5km · 연령반과 전체 정원 여유 조건을 충족한 후보 '+ranked.length+'곳 중 상위 '+recommended.length+'곳';
 panel.append(aptText('p','추천 순서: 자녀별 해당 연령반 운영 → 연장보육 표시 → 가까운 거리. 직장어린이집과 정원 여유 미확인 시설은 제외합니다.','muted'));
 if(!recommended.length){panel.append(aptText('p','현재 공개정보에서 모든 조건을 확인한 후보가 없습니다. 실제 모집 또는 혼합반 운영 여부는 별도 문의할 수 있습니다.','muted'),retry);return;}
 const list=document.createElement('div');list.className='childcare-list';panel.append(list);
 for(const [i,f] of recommended.entries()){
 const card=document.createElement('div');card.className='tile childcare-item';card.append(aptText('h3',(i+1)+'. '+f.name),aptText('p',f.type+' · 직선거리 '+f.distance.toLocaleString('ko-KR')+'m'),aptText('small',f.address||''));
 const metrics=document.createElement('div');metrics.className='childcare-metrics';for(const [name,value] of [['정원 / 현원',f.capacity+' / '+f.enrolled+'명'],['전체 정원 여유',f.free+'명'],['연장보육',f.extension?'공개정보에 표시':'확인 필요']]){const m=document.createElement('div');m.append(aptText('small',name),aptText('strong',value));metrics.append(m);}card.append(metrics);
 for(const c of f.matches)card.append(aptText('p',c.name+' · '+c.age+'세반 '+(c.kind==='exact'?c.classes+'개 반 / 현원 '+(c.children==null?'미제공':c.children+'명'):'혼합반 후보 · 해당 연령 수용 확인 필요')));
 card.append(aptText('small','입소 가능 여부 및 '+needs.careEnd+'까지 돌봄은 시설 확인 필요','muted'));
 const link=aptText('a','카카오맵에서 위치 보기 ↗');link.href='https://map.kakao.com/link/map/'+encodeURIComponent(f.name)+','+f.y+','+f.x;link.target='_blank';link.rel='noopener noreferrer';card.append(link);if(f.phone)card.append(aptText('small','전화 '+f.phone));list.append(card);}
 const mapEl=document.createElement('div');mapEl.className='apt-map';panel.append(aptText('h3','추천 어린이집 위치'),mapEl);
 const footer=document.createElement('div');footer.className='commute-footer';footer.append(retry,aptText('small','출처: 어린이집정보공개포털 · 현재 공시 기준 후보입니다. 정원 여유는 연령별 빈자리나 미래 입소 확정을 의미하지 않습니다.','muted'));panel.append(footer);
 try{const maps=await loadKakaoSdk();if(epoch!==aptEpoch||!mapEl.isConnected)return;const center=new maps.LatLng(r.home.y,r.home.x),map=new maps.Map(mapEl,{center,level:5});mapEl._fhpMap=map;new maps.Marker({map,position:center,title:d.kaptName});const bounds=new maps.LatLngBounds();bounds.extend(center);for(const f of recommended){const pos=new maps.LatLng(f.y,f.x);bounds.extend(pos);const marker=new maps.Marker({map,position:pos,title:f.name});const info=document.createElement('div');info.style.padding='8px';info.textContent=f.name+' · '+f.distance+'m';const win=new maps.InfoWindow({content:info});maps.event.addListener(marker,'click',()=>win.open(map,marker));}mapEl._fhpBounds=bounds;map.setBounds(bounds);map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);}catch{mapEl.replaceChildren(aptText('p','지도를 불러올 수 없습니다.','map-message'));}
 }catch{if(epoch===aptEpoch&&panel.isConnected){status.textContent='현재 어린이집 정보를 조회할 수 없습니다. 다시 시도해 주세요.';panel.append(retry);}}
}
async function renderSchools(panel,d,epoch){
 panel.replaceChildren(aptText('h3','초등학교 및 통학구역'));
 const status=aptText('p','주변 초등학교를 조회하고 있습니다…','muted');panel.append(status);
 const official=document.createElement('div');official.className='tile school-assignment';
 official.append(aptText('p','공식 학구도에서 배정 조건을 최종 확인할 수 있습니다.','muted'));
 const address=String(d.doroJuso||d.kaptAddr||'');official.append(aptText('p',address));
 const copy=aptText('button','주소 복사','secondary');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(address);copy.textContent='복사 완료';}catch{copy.textContent='주소를 직접 복사해 주세요';}};
 const link=aptText('a','공식 학구도 확인 ↗');link.href='https://schoolzone.emac.kr/gis/gis.do';link.target='_blank';link.rel='noopener noreferrer';official.append(copy,link);panel.append(official);
 const kids=Array.from($('#childrenFields').children).map(el=>({name:el.querySelector('.child-name').value,birth:el.querySelector('.child-birth').value})).filter(c=>/^\d{4}-\d{2}-\d{2}$/.test(c.birth));
 if(kids.length){const box=document.createElement('div');box.className='school-kids';for(const c of kids)box.append(aptText('span',c.name+' · '+(Number(c.birth.slice(0,4))+7)+'년 3월 입학 예정'));panel.append(box);}
 try{const r=await aptCall({action:'schools',code:d.kaptCode});if(epoch!==aptEpoch||!panel.isConnected)return;
 const assigned=await renderAssignedSchools(official,r.home,d,epoch);if(epoch!==aptEpoch||!panel.isConnected)return;
 const normalizeSchool=n=>String(n||'').replace(/\s+/g,'').replace(/^서울/,'');const near=r.schools.filter(f=>!(assigned||[]).some(v=>normalizeSchool(v.name)===normalizeSchool(f.name)||(v.xy&&schoolDistance({x:v.xy[0],y:v.xy[1]},f)<80))).slice(0,2);status.textContent='주변 초등학교 '+near.length+'곳 · 배정학교 제외 · 직선거리 기준';
 const list=document.createElement('div');list.className='school-list';for(const school of near){const card=document.createElement('div');card.className='tile school-item';const detail=document.createElement('div');detail.append(aptText('strong',school.name),aptText('small',school.address));const distance=aptText('strong',school.distance.toLocaleString('ko-KR')+'m','school-distance');const a=aptText('a','지도 보기 ↗');a.href='https://map.kakao.com/link/map/'+encodeURIComponent(school.name)+','+school.y+','+school.x;a.target='_blank';a.rel='noopener noreferrer';card.append(detail,distance,a);list.append(card);}panel.append(list);
 if(!near.length){panel.append(aptText('p','검색된 주변 초등학교가 없습니다. 공식 학구도에서 확인하세요.','muted'));return;}
 const mapEl=document.createElement('div');mapEl.className='apt-map';panel.append(mapEl,aptText('small','출처: 카카오 장소 검색 · 실제 도보 경로 및 배정 학교가 아닙니다. 입학연도의 통학구역은 변경될 수 있습니다.','muted'));
 try{const maps=await loadKakaoSdk();if(epoch!==aptEpoch||!mapEl.isConnected)return;const center=new maps.LatLng(r.home.y,r.home.x),map=new maps.Map(mapEl,{center,level:5});mapEl._fhpMap=map;const bounds=new maps.LatLngBounds();bounds.extend(center);new maps.Marker({map,position:center,title:d.kaptName});for(const f of near){const pos=new maps.LatLng(f.y,f.x);bounds.extend(pos);const marker=new maps.Marker({map,position:pos,title:f.name});const label=document.createElement('div');label.className='commute-map-label';label.textContent=f.name;const win=new maps.InfoWindow({content:label});maps.event.addListener(marker,'click',()=>win.open(map,marker));}mapEl._fhpBounds=bounds;map.setBounds(bounds);map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);}catch{mapEl.replaceChildren(aptText('p','지도를 불러올 수 없습니다.','map-message'));}
 }catch{if(epoch===aptEpoch&&panel.isConnected){status.textContent='주변 학교를 조회할 수 없습니다. 공식 학구도에서 확인할 수 있습니다.';const retry=aptText('button','학교 다시 조회','secondary');retry.type='button';retry.onclick=()=>renderSchools(panel,d,epoch);panel.append(retry);}}
}

let zoneDatasetPromise=null;
function loadZoneDataset(){
 if(!zoneDatasetPromise)zoneDatasetPromise=(async()=>{const res=await fetch('./schoolzones-20260920.json.gz',{signal:AbortSignal.timeout(60000)});if(!res.ok)throw Error('dataset_missing');const bytes=new Uint8Array(await res.arrayBuffer());const raw=bytes[0]===31&&bytes[1]===139?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text():new TextDecoder().decode(bytes);const data=JSON.parse(raw);if(data.version!==2||!Array.isArray(data.zones)||!data.schools)throw Error('dataset_format');return data;})().catch(e=>{zoneDatasetPromise=null;throw e;});
 return zoneDatasetPromise;
}
function decodeZoneRing(flat){let x=0,y=0;const out=[];for(let i=0;i+1<flat.length;i+=2){x+=flat[i];y+=flat[i+1];out.push([x/1e7,y/1e7]);}return out;}
function zoneRingHit(r,x,y){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[j],[c,d]=r[i];const dx=c-a,dy=d-b,len=dx*dx+dy*dy;if(len>0){const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/len));if(Math.hypot(x-a-t*dx,y-b-t*dy)<1e-7)return 2;}if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;}return inside?1:0;}
function matchSchoolZones(dataset,home){const out=[];for(const z of dataset.zones){const [a,b,c,d]=z[4];if(home.x<a-1e-7||home.x>c+1e-7||home.y<b-1e-7||home.y>d+1e-7)continue;const polys=z[6].map(p=>p.map(decodeZoneRing));let boundary=false;const hit=polys.some(p=>{const outer=zoneRingHit(p[0],home.x,home.y);if(!outer)return false;let inHole=false;for(const hole of p.slice(1)){const h=zoneRingHit(hole,home.x,home.y);if(h===1)inHole=true;if(h===2)boundary=true;}if(outer===2)boundary=true;return !inHole;});if(hit)out.push({id:z[0],name:z[1],group:z[2],office:z[3],ids:z[5],polys,boundary});}return out;}
function schoolDistance(a,b){const t=Math.PI/180,h=Math.sin((b.y-a.y)*t/2)**2+Math.cos(a.y*t)*Math.cos(b.y*t)*Math.sin((b.x-a.x)*t/2)**2;return Math.round(6371000*2*Math.asin(Math.sqrt(Math.min(1,h))));}
async function renderAssignedSchools(official,home,d,epoch){
 const result=document.createElement('div');result.className='assigned-result';official.prepend(result);result.append(aptText('p','공식 통학구역 데이터를 불러오는 중…','muted'));
 try{const dataset=await loadZoneDataset();if(epoch!==aptEpoch||!official.isConnected)return;const zones=matchSchoolZones(dataset,home);result.replaceChildren();
 if(!zones.length){result.append(aptText('strong','공식 통학구역 일치 결과 없음'),aptText('p','단지 대표 위치 기준으로 일치하는 경계를 찾지 못했습니다. 공식 학구도에서 확인하세요.','muted'));return;}
 const normal=zones.filter(z=>z.group===0),joint=zones.filter(z=>z.group===1),ids=[...new Set(zones.flatMap(z=>z.ids))];
 result.append(aptText('h3','통학구역 자동 조회'),aptText('p','공식 통학구역 '+dataset.zoneDate+' 기준 · 학교 위치 '+dataset.schoolDate+' 기준','muted'));
 if(zones.some(z=>z.boundary)||normal.length>1||zones.some(z=>!z.ids.length))result.append(aptText('p','경계 또는 복수 구역·연계 누락이 있어 실제 배정 확인이 필요합니다.','school-warning'));
 if(joint.length)result.append(aptText('p','공동통학구역 해당 · 일방 공동통학 등 세부 배정 조건은 교육지원청 확인이 필요합니다.','school-warning'));
 for(const z of zones)result.append(aptText('small',z.name+' · '+z.office));
 const linked=ids.map(id=>({id,record:dataset.schools[id],regular:normal.some(z=>z.ids.includes(id))})).filter(v=>v.record);const regular=linked.filter(v=>v.regular);const unambiguous=regular.length===1&&normal.length===1&&!zones.some(z=>z.boundary)&&normal[0].ids.length===1;const schools=unambiguous?regular:[];if(!unambiguous&&linked.length){result.append(aptText('p','단일 배정학교 자동 확정 불가 · 연계 학교: '+linked.map(v=>v.record[0]).join(', '),'school-warning'));return linked.map(v=>({name:v.record[0],xy:v.record[2]}));}if(joint.length){const options=linked.filter(v=>!v.regular);if(options.length)result.append(aptText('small','공동통학 선택 가능성: '+options.map(v=>v.record[0]).join(', ')+' · 조건 확인 필요','muted'));}
 if(!schools.length){result.append(aptText('p','학교 연계정보가 없습니다. 공식 학구도를 확인하세요.','muted'));return;}
 const mapEl=document.createElement('div');mapEl.className='apt-map assigned-map';
 const schoolList=document.createElement('div');schoolList.className='assigned-schools';result.append(schoolList,mapEl,aptText('small','단지·학교 대표 좌표 기준입니다. 실제 동 출입구 및 학교 정문, 입학연도 배정은 달라질 수 있습니다.','muted'));
 let map=null,maps=null,routeLines=[];
 const mapReady=(async()=>{try{maps=await loadKakaoSdk();if(epoch!==aptEpoch||!mapEl.isConnected)return;const center=new maps.LatLng(home.y,home.x);map=new maps.Map(mapEl,{center,level:5});mapEl._fhpMap=map;const bounds=new maps.LatLngBounds();bounds.extend(center);new maps.Marker({map,position:center,title:d.kaptName});for(const z of zones){for(const polygon of z.polys){if(!polygon.length)continue;const rings=polygon.map(r=>r.map(([x,y])=>new maps.LatLng(y,x)));new maps.Polygon({map,path:rings,strokeWeight:2,strokeColor:z.group?'#be8a3e':'#286653',strokeOpacity:.8,fillColor:z.group?'#e9c382':'#82b99d',fillOpacity:.16});}}for(const item of schools){const xy=item.record[2];if(!xy)continue;const pos=new maps.LatLng(xy[1],xy[0]);bounds.extend(pos);new maps.Marker({map,position:pos,title:item.record[0]});}map.setBounds(bounds);map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);}catch{mapEl.replaceChildren(aptText('p','지도를 불러올 수 없습니다.','map-message'));}})();
 for(const item of schools){const [name,address,xy]=item.record;const card=document.createElement('div');card.className='tile assigned-school';card.append(aptText('strong',name),aptText('small','현재 기준 배정 초등학교'),aptText('small',address||'학교 주소 미제공'));schoolList.append(card);
 if(!xy){card.append(aptText('p','학교 좌표 미제공 · 도보 경로 확인 불가','muted'));continue;}
 const to={x:xy[0],y:xy[1]},straight=schoolDistance(home,to);const metrics=aptText('p','직선거리 '+straight.toLocaleString('ko-KR')+'m · 도보 경로 조회 중…','muted');card.append(metrics);
 const link=aptText('a','카카오맵 도보 길찾기 ↗');link.href='https://map.kakao.com/link/by/walk/'+encodeURIComponent(d.kaptName)+','+home.y+','+home.x+'/'+encodeURIComponent(name)+','+to.y+','+to.x;link.target='_blank';link.rel='noopener noreferrer';card.append(link);
 let route=null;const draw=async()=>{await mapReady;if(!map||!route||epoch!==aptEpoch||!card.isConnected)return;for(const l of routeLines)l.setMap(null);routeLines=[];const bounds=new maps.LatLngBounds();bounds.extend(new maps.LatLng(home.y,home.x));bounds.extend(new maps.LatLng(to.y,to.x));for(const line of route.lines||[]){const path=line.map(([x,y])=>new maps.LatLng(y,x));path.forEach(p=>bounds.extend(p));routeLines.push(new maps.Polyline({map,path,strokeWeight:5,strokeColor:'#286653',strokeOpacity:.9}));}map.setBounds(bounds);};
 const btn=aptText('button','지도에서 통학 경로 보기','secondary');btn.type='button';btn.hidden=true;btn.onclick=draw;card.append(btn);
 try{route=await aptCall({action:'school_walk',from:home,to});if(epoch!==aptEpoch||!card.isConnected)return;metrics.textContent='직선 '+straight.toLocaleString('ko-KR')+'m · 도보 '+route.distance.toLocaleString('ko-KR')+'m · 약 '+Math.ceil(route.seconds/60)+'분 · 어린이 기준 약 '+Math.ceil(route.distance/60)+'분 (분당 60m 가정)';btn.hidden=!route.lines?.length;if(schools.length===1&&route.lines?.length)draw();}catch{if(epoch===aptEpoch)metrics.textContent='직선 '+straight.toLocaleString('ko-KR')+'m · 도보 경로 API 조회 불가 (외부 길찾기 이용 가능)';}
 }
 return linked.map(v=>({name:v.record[0],xy:v.record[2]}));
 }catch{if(epoch===aptEpoch&&official.isConnected)result.replaceChildren(aptText('p','통학구역 데이터가 아직 설치되지 않았거나 조회할 수 없습니다. 아래 공식 학구도를 이용하세요.','muted'));}
}

async function renderNeighborhood(panel,d,epoch){
 panel.replaceChildren(aptText('h3','우리 가족 생활환경'),aptText('p','아파트 대표 위치 기준 가까운 생활시설을 확인합니다.','muted'));
 const categories=[['medical','의료'],['shopping','생활 편의'],['leisure','육아·여가'],['education','교육'],['transit','교통']];
 const tabs=document.createElement('div');tabs.className='neighborhood-tabs';
 const summary=document.createElement('div');summary.className='neighborhood-summary';
 const status=aptText('p','','muted');status.setAttribute('role','status');
 const details=document.createElement('div');details.className='neighborhood-details';
 const mapEl=document.createElement('div');mapEl.className='apt-map';mapEl.hidden=true;
 const note=aptText('small','출처: 카카오 장소 검색 · 직선거리 기준 · 시설 운영 및 진료시간은 별도 확인 필요','muted');
 const footer=document.createElement('div');footer.className='commute-footer';
 const retry=aptText('button','다시 조회','secondary');retry.type='button';footer.append(retry,note);
 panel.append(tabs,aptText('h4','시설별 최단거리','neighborhood-summary-heading'),summary,status,details,mapEl,footer);
 const cache=new Map(),walkCache=new Map(),buttons=new Map();let selected='medical',run=0,map=null,markers=[],lines=[],activeBounds=null;
 const alive=()=>epoch===aptEpoch&&panel.isConnected;
 function clearMap(){for(const m of [...markers,...lines])m.setMap(null);markers=[];lines=[];}
 const num=n=>Number(n).toLocaleString('ko-KR');
 const distance=n=>n>=1000?(n/1000).toFixed(1)+'km':num(n)+'m';
 function mapLink(home,p,walk){const a=aptText('a',walk?'카카오맵 도보 길찾기 ↗':'지도 보기 ↗');a.href=walk?'https://map.kakao.com/link/by/walk/'+encodeURIComponent(d.kaptName)+','+home.y+','+home.x+'/'+encodeURIComponent(p.name)+','+p.y+','+p.x:'https://map.kakao.com/link/map/'+encodeURIComponent(p.name)+','+p.y+','+p.x;a.target='_blank';a.rel='noopener noreferrer';return a;}
 async function showMap(data,version){
 try{const maps=await loadKakaoSdk();if(!alive()||version!==run)return;mapEl.hidden=false;const center=new maps.LatLng(data.home.y,data.home.x);
 if(!map){map=new maps.Map(mapEl,{center,level:5});mapEl._fhpMap=map;map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);}else{map.relayout();clearMap();}
 const bounds=new maps.LatLngBounds();bounds.extend(center);markers.push(new maps.Marker({map,position:center,title:d.kaptName}));
 const seen=new Set();for(const section of data.sections)for(const p of section.places){if(seen.has(p.id))continue;seen.add(p.id);const pos=new maps.LatLng(p.y,p.x);bounds.extend(pos);const marker=new maps.Marker({map,position:pos,title:p.name});markers.push(marker);const label=document.createElement('div');label.className='commute-map-label';label.textContent=p.name+' · '+distance(p.distance);const win=new maps.InfoWindow({content:label});maps.event.addListener(marker,'click',()=>win.open(map,marker));}
 activeBounds=bounds;mapEl._fhpBounds=bounds;if(seen.size)map.setBounds(bounds);else{map.setCenter(center);map.setLevel(5);}
 }catch{if(alive()&&version===run){mapEl.hidden=false;mapEl.replaceChildren(aptText('p','지도를 불러올 수 없습니다.','map-message'));map=null;}}
 }
 async function walk(data,p,button,label,version){const key=p.id;button.disabled=true;label.textContent='도보 경로 조회 중…';try{let route=walkCache.get(key);if(!route){route=await aptCall({action:'school_walk',from:data.home,to:{x:p.x,y:p.y}});if(!Number.isFinite(route.distance)||!Number.isFinite(route.seconds)||route.distance<0||route.seconds<0)throw Error('invalid_route');walkCache.set(key,route);}if(!alive()||version!==run)return;label.textContent='실제 도보 '+distance(route.distance)+' · 약 '+Math.ceil(route.seconds/60)+'분';button.textContent='경로 다시 보기';if(map&&route.lines?.length){const maps=await loadKakaoSdk();if(!alive()||version!==run)return;for(const l of lines)l.setMap(null);lines=[];const bounds=new maps.LatLngBounds();bounds.extend(new maps.LatLng(data.home.y,data.home.x));bounds.extend(new maps.LatLng(p.y,p.x));for(const line of route.lines){const path=line.map(([x,y])=>new maps.LatLng(y,x));if(path.length<2)continue;path.forEach(pt=>bounds.extend(pt));lines.push(new maps.Polyline({map,path,strokeWeight:5,strokeColor:'#286653',strokeOpacity:.9}));}mapEl._fhpBounds=bounds;map.setBounds(bounds);}}catch{if(alive()&&version===run)label.textContent='도보 API 조회 불가 · 카카오맵 길찾기 이용 가능';}finally{if(alive()&&version===run)button.disabled=false;}}
 function draw(data,version){
 summary.replaceChildren();details.replaceChildren();
 const unique=new Set(data.sections.flatMap(g=>g.places.map(p=>p.id)));const failed=data.sections.filter(g=>g.status!=='ok').length;
 status.textContent='가까운 시설 '+unique.size+'곳 표시'+(failed?' · 일부 시설 검색 실패':'');
 for(const g of data.sections){const metric=document.createElement('div');metric.className='metric';metric.append(aptText('small',g.label));metric.append(aptText('strong',g.status!=='ok'?'조회 실패':g.places.length?distance(g.places[0].distance):'검색 결과 없음'),aptText('small',g.places[0]?.name||'반경 '+distance(g.radius)));summary.append(metric);
 const section=document.createElement('section');section.className='neighborhood-section';section.append(aptText('h3',g.label),aptText('small','검색 반경 '+distance(g.radius),'muted'));
 if(g.status!=='ok')section.append(aptText('p','현재 검색할 수 없습니다. 다시 조회해 주세요.','muted'));else if(!g.places.length)section.append(aptText('p','검색된 시설이 없습니다.','muted'));
 for(const p of g.places){const card=document.createElement('div');card.className='tile neighborhood-place';const top=document.createElement('div');top.className='neighborhood-place-top';const title=document.createElement('div');title.append(aptText('strong',p.name),aptText('small',p.address||''));top.append(title,aptText('strong',distance(p.distance),'neighborhood-distance'));card.append(top);
 if(p.phone)card.append(aptText('small','전화 '+p.phone));if(selected==='medical')card.append(aptText('small',g.id==='emergency'?'응급실 운영 여부와 수용 가능 여부 확인 필요':'야간·주말 진료 여부 확인 필요','muted'));if(g.id==='bus')card.append(aptText('small','정류장 검색 결과 · 노선 및 운행정보는 카카오맵 확인','muted'));
 const actions=document.createElement('div');actions.className='neighborhood-actions';const btn=aptText('button','도보 경로 조회','secondary');btn.type='button';const label=aptText('small','','muted');btn.onclick=()=>walk(data,p,btn,label,version);actions.append(btn,mapLink(data.home,p,true),mapLink(data.home,p,false));card.append(actions,label);section.append(card);}
 details.append(section);}
 showMap(data,version);
 }
 async function select(group,force=false){selected=group;const version=++run;buttons.forEach((b,k)=>b.classList.toggle('active',k===group));summary.replaceChildren();details.replaceChildren();mapEl.hidden=true;clearMap();status.textContent='생활시설을 조회하고 있습니다…';retry.disabled=true;
 try{let data=force?null:cache.get(group);if(!data){data=await aptCall({action:'neighborhood',code:d.kaptCode,group});if(!alive()||version!==run)return;cache.set(group,data);}if(!alive()||version!==run)return;draw(data,version);}catch{if(alive()&&version===run)status.textContent='현재 생활환경을 조회할 수 없습니다. 다시 시도해 주세요.';}finally{if(alive()&&version===run)retry.disabled=false;}
 }
 for(const [id,name] of categories){const b=aptText('button',name,'secondary');b.type='button';b.onclick=()=>select(id);buttons.set(id,b);tabs.append(b);}retry.onclick=()=>{walkCache.clear();select(selected,true);};select('medical');
}

function favoriteList(){return Array.isArray(savedProfile.favorites)?savedProfile.favorites.filter(f=>f&&typeof f.code==='string'&&f.code):[];}
async function updateFavorites(transform,roleChoice=null,profileTransform=null){
 const token=session?.access_token;if(!token)throw Error('login');const epoch=profileEpoch,headers={Authorization:'Bearer '+token};
 // Read latest version before every mutation, then compare-and-swap; preserve every other family field.
 const m=await request('/rest/v1/family_access?select=family_id',{headers});if(!m.ok||m.data?.length!==1||session?.access_token!==token)throw Error('access');
 const id=m.data[0].family_id,path='/rest/v1/family_profiles?family_id=eq.'+encodeURIComponent(id);
 for(let attempt=0;attempt<3;attempt++){
 const q=await request(path+'&select=profile,updated_at',{headers});if(!q.ok||q.data?.length!==1||session?.access_token!==token)throw Error('profile');
 const current=q.data[0],p=current.profile||{},list=Array.isArray(p.favorites)?p.favorites:[];
 const roles={...(p.favoriteRoles||{})},uid=session?.user?.id;if(!uid)throw Error('login');if(roleChoice){if(!['dad','mom'].includes(roleChoice))throw Error('role');if(Object.entries(roles).some(([id,role])=>id!==uid&&role===roleChoice))throw Error('role_taken');roles[uid]=roleChoice;}const next=transform(list,roles[uid],uid);if(next.length>100)throw Error('limit');
 const r=await request(path+'&updated_at=eq.'+encodeURIComponent(current.updated_at),{method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({profile:{...(profileTransform?profileTransform(p):p),favorites:next,favoriteRoles:roles},updated_at:new Date().toISOString()}),signal:AbortSignal.timeout(15000)});
 if(session?.access_token!==token)throw Error('login');
 if(!r.ok)throw Error('save');
 if(r.data?.length===1){if(epoch===profileEpoch){savedProfile=r.data[0].profile;if(profileVersion===current.updated_at)profileVersion=r.data[0].updated_at;else profileVersion=null;familyId=id;}syncFavoriteButtons();return;}
 }
 throw Error('conflict');
}
function myFavoriteRole(){return savedProfile.favoriteRoles?.[session?.user?.id]||null;}
function favoriteOwner(f){return savedProfile.favoriteRoles?.[f.ownerId]||'shared';}
function roleLabel(role){return role==='dad'?'아빠':role==='mom'?'엄마':'기존 공동 목록';}
function ownFavorite(f){return !!session?.user?.id&&f.ownerId===session.user.id;}
function syncFavoriteButtons(){for(const b of document.querySelectorAll('[data-favorite-code]')){const exists=favoriteList().some(v=>v.code===b.dataset.favoriteCode&&ownFavorite(v));b.textContent=exists?'♥ 내 관심 아파트 저장됨':'♡ 내 관심 아파트 저장';b.setAttribute('aria-pressed',String(exists));}}
function attachFavoriteButton(box,d){
 const row=document.createElement('div');row.className='favorite-detail-actions';const button=aptText('button','♡ 관심 아파트 저장','secondary');button.type='button';button.dataset.favoriteCode=String(d.kaptCode);const message=aptText('small','','muted favorite-save-message');message.setAttribute('role','status');message.hidden=true;let messageTimer;row.append(button,message);box.insertBefore(row,box.children[2]||null);syncFavoriteButtons();
 button.onclick=async()=>{if(!myFavoriteRole()){showPage('favorites');return;}button.disabled=true;clearTimeout(messageTimer);message.hidden=false;message.textContent='저장 중…';try{const code=String(d.kaptCode),item={code,name:String(d.kaptName||''),address:String(d.doroJuso||d.kaptAddr||''),households:Number(d.kaptdaCnt)||null,usedDate:String(d.kaptUsedate||''),stage:'관심 있음',memo:'',targetArea:84,targetPrice:'',listingUrl:'',addedAt:new Date().toISOString()};await updateFavorites((list,role,uid)=>{if(!role)throw Error('role');return list.some(f=>f.code===code&&f.ownerId===uid)?list.filter(f=>!(f.code===code&&f.ownerId===uid)):[...list,{...item,ownerId:uid}];});message.textContent=favoriteList().some(f=>f.code===code&&ownFavorite(f))?'내 관심 목록에 저장했습니다.':'내 관심 목록에서 삭제했습니다.';messageTimer=setTimeout(()=>{message.hidden=true;message.textContent='';},3000);}catch(e){message.textContent=e.message==='limit'?'최대 50개까지 저장할 수 있습니다.':'저장하지 못했습니다. 다시 시도해 주세요.';}finally{button.disabled=false;}};
}
const favoriteStages=['관심 있음','방문 예정','방문 완료','최종 후보','제외'];
let comparisonRun=0;
async function openFavorites(){
 const mount=$('#favoritesMount'),epoch=++favoriteEpoch,token=session?.access_token;comparisonRun++;$('#comparisonMount').replaceChildren();mount.replaceChildren(aptText('p','관심 아파트를 불러오는 중…','muted'));
 try{const headers={Authorization:'Bearer '+token};const m=await request('/rest/v1/family_access?select=family_id',{headers});if(!m.ok||m.data?.length!==1)throw Error('access');const q=await request('/rest/v1/family_profiles?family_id=eq.'+encodeURIComponent(m.data[0].family_id)+'&select=profile,updated_at',{headers});if(!q.ok||q.data?.length!==1)throw Error('profile');if(epoch!==favoriteEpoch||session?.access_token!==token)return;
 // Do not silently replace the version of a potentially edited family form.
 if(q.data[0].updated_at!==profileVersion){savedProfile=q.data[0].profile||{};profileVersion=null;}else savedProfile=q.data[0].profile||{};
 syncFavoriteButtons();renderFavorites();
 }catch{if(epoch===favoriteEpoch&&session?.access_token===token)mount.replaceChildren(aptText('p','관심 목록을 불러올 수 없습니다. 다시 메뉴를 선택해 주세요.','muted'));}
}
let favoriteFilter='all';
function renderFavorites(selected=new Set()){
 const mount=$('#favoritesMount'),all=favoriteList(),groups=groupFavorites(all),matches=(g,key)=>key==='all'||(key==='common'?g.owners.has('dad')&&g.owners.has('mom'):g.owners.has(key)),visible=groups.filter(g=>matches(g,favoriteFilter)),list=visible.map(g=>g.entries.find(ownFavorite)||g.entries[0]);mount.replaceChildren();const roleBox=document.createElement('div');roleBox.className='favorite-role-box';const role=myFavoriteRole();roleBox.append(aptText('strong',role?'내 계정: '+roleLabel(role):'최초 1회 내 계정을 선택해 주세요.'));if(!role){const msg=aptText('small','아빠 또는 엄마를 선택하면 내 관심 목록에 저장됩니다.','muted');for(const r of ['dad','mom']){const b=aptText('button',roleLabel(r),'secondary');b.type='button';b.onclick=async()=>{b.disabled=true;try{await updateFavorites(list=>list,r);renderFavorites(selected);}catch(e){msg.textContent=e.message==='role_taken'?'이미 다른 계정에서 선택한 역할입니다.':'계정 설정 실패 · 다시 시도해 주세요.';}finally{b.disabled=false;}};roleBox.append(b);}roleBox.append(msg);}mount.append(roleBox);const filters=document.createElement('div');filters.className='neighborhood-tabs';for(const [key,label] of [['all','전체'],['dad','아빠의 관심 아파트'],['mom','엄마의 관심 아파트'],['common','공통 관심'],['shared','기존 공동 목록']]){if(key==='shared'&&!all.some(f=>favoriteOwner(f)==='shared'))continue;const count=groups.filter(g=>matches(g,key)).length;const b=aptText('button',label+' ('+count+')',favoriteFilter===key?'active':'secondary');b.type='button';b.onclick=()=>{favoriteFilter=key;renderFavorites(selected);};filters.append(b);}mount.append(filters);const toolbar=document.createElement('div');toolbar.className='favorites-toolbar';const count=aptText('strong',list.length+'개 단지');const compare=aptText('button','선택한 아파트 비교 (0/3)');compare.type='button';compare.disabled=true;toolbar.append(count,compare);mount.append(toolbar);
 const status=aptText('p','비교할 단지를 2~3개 선택하세요.','muted');mount.append(status);
 if(!list.length){mount.append(aptText('p','이 목록에 저장된 관심 아파트가 없습니다. 홈에서 아파트를 검색해 추가하세요.','muted'));if(selected.size>=2){compare.disabled=false;compare.textContent='선택한 아파트 비교 ('+selected.size+'/3)';compare.onclick=()=>{const unique=new Map();for(const f of all.filter(f=>selected.has(f.code)))if(!unique.has(f.code)||ownFavorite(f))unique.set(f.code,f);runComparison([...unique.values()]);};}return;}
 const grid=document.createElement('div');grid.className='favorites-grid';mount.append(grid);
 const checkboxes=[];function selectionChanged(){compare.disabled=selected.size<2;compare.textContent='선택한 아파트 비교 ('+selected.size+'/3)';for(const cb of checkboxes){cb.checked=selected.has(cb.dataset.code);cb.disabled=selected.size>=3&&!cb.checked;}}
 compare.onclick=()=>{const unique=new Map();for(const f of all.filter(f=>selected.has(f.code))){if(!unique.has(f.code)||ownFavorite(f))unique.set(f.code,f);}runComparison([...unique.values()]);};
 for(const f of list){const card=document.createElement('article');card.className='tile favorite-card';const title=document.createElement('div');title.className='favorite-title';const cb=document.createElement('input');cb.type='checkbox';cb.dataset.code=f.code;cb.checked=selected.has(f.code);cb.setAttribute('aria-label',f.name+' 비교 선택');checkboxes.push(cb);cb.onchange=()=>{if(cb.checked&&selected.size<3)selected.add(f.code);else selected.delete(f.code);cb.checked=selected.has(f.code);selectionChanged();};const name=document.createElement('div');const g=groups.find(v=>v.code===f.code);name.append(aptText('h3',f.name),aptText('small',[...g.owners].map(roleLabel).join(' · ')+' · '+(f.address||'')));if(g.owners.has('dad')&&g.owners.has('mom'))name.append(aptText('span','♥ 공통 관심','common-interest'));title.append(cb,name);card.append(title);
 const details=aptText('p',(f.households?Number(f.households).toLocaleString('ko-KR')+'세대':'세대수 미제공')+' · '+(f.usedDate?f.usedDate.slice(0,4)+'년 준공':'준공일 미제공'),'muted');card.append(details);
 const fields=document.createElement('div');fields.className='favorite-fields';
 const stage=document.createElement('select');for(const v of favoriteStages){const o=aptText('option',v);o.value=v;stage.append(o);}stage.value=favoriteStages.includes(f.stage)?f.stage:'관심 있음';
 const area=document.createElement('input');area.type='number';area.min='10';area.max='300';area.step='1';area.value=f.targetArea??84;
 const target=document.createElement('input');target.type='number';target.min='0';target.step='0.01';target.placeholder='억원';target.value=f.targetPrice??'';
 const url=document.createElement('input');url.type='url';url.placeholder='https://';url.value=f.listingUrl||'';url.maxLength=1000;
 const memo=document.createElement('textarea');memo.rows=3;memo.maxLength=2000;memo.placeholder='장점·단점·가족 의견';memo.value=f.memo||'';
 const label=(t,el)=>{const l=aptText('label',t);l.append(el);return l;};fields.append(label('관심 단계',stage),label('희망 전용면적(㎡대)',area),label('희망 매수가(억 원)',target),label('매물 링크',url),label('공유 메모',memo));card.append(fields);for(const other of g.entries.filter(v=>v!==f)){const info=document.createElement('details');info.className='favorite-other';info.append(aptText('summary',roleLabel(favoriteOwner(other))+'의 관심 정보'),aptText('p','단계: '+(other.stage||'관심 있음')+' · 희망 면적 '+(other.targetArea||84)+'㎡대 · 희망 매수가 '+(other.targetPrice?other.targetPrice+'억 원':'미입력')),aptText('p',other.memo||'메모 없음'));if(other.listingUrl){try{const u=new URL(other.listingUrl);if(['https:','http:'].includes(u.protocol)){const link=aptText('a','매물 링크 ↗');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';info.append(link);}}catch{}}card.append(info);}
 const actions=document.createElement('div');actions.className='favorite-actions';const save=aptText('button','저장','secondary'),open=aptText('button','상세 보기','secondary'),remove=aptText('button','삭제','secondary');for(const b of [save,open,remove])b.type='button';const msg=aptText('small','','muted');
 const editable=ownFavorite(f);for(const el of [stage,area,target,url,memo])el.disabled=!editable;save.hidden=!editable;remove.hidden=!editable;
 save.onclick=async()=>{if(!ownFavorite(f))return;const a=Number(area.value),p=target.value.trim(),u=url.value.trim();if(!Number.isInteger(a)||a<10||a>300||p!==''&&(!Number.isFinite(Number(p))||Number(p)<0)){msg.textContent='면적과 희망 가격을 확인해 주세요.';return;}if(u){try{if(!['http:','https:'].includes(new URL(u).protocol))throw Error();}catch{msg.textContent='올바른 웹 주소를 입력해 주세요.';return;}}save.disabled=true;try{await updateFavorites(list=>list.map(v=>v.code===f.code&&v.ownerId===session?.user?.id?{...v,stage:stage.value,targetArea:a,targetPrice:p,listingUrl:u,memo:memo.value.trim()}:v));msg.textContent='저장 완료';}catch{msg.textContent='저장 실패 · 다시 시도해 주세요.';}finally{save.disabled=false;}};
 open.onclick=()=>{activePlace=null;activeMap=null;showPage('home');showApartment({code:f.code});};
 remove.onclick=async()=>{if(!ownFavorite(f))return;if(!confirm(f.name+'을 관심 목록에서 삭제할까요?'))return;remove.disabled=true;try{await updateFavorites(list=>list.filter(v=>!(v.code===f.code&&v.ownerId===session?.user?.id)));if(!favoriteList().some(v=>v.code===f.code))selected.delete(f.code);comparisonRun++;$('#comparisonMount').replaceChildren();renderFavorites(selected);}catch{msg.textContent='삭제 실패';remove.disabled=false;}};
 actions.append(save,open,remove);if(!editable&&role){const add=aptText('button','내 관심 목록에 추가','secondary');add.type='button';add.disabled=all.some(v=>v.code===f.code&&ownFavorite(v));add.onclick=async()=>{add.disabled=true;try{await updateFavorites((list,r,uid)=>list.some(v=>v.code===f.code&&v.ownerId===uid)?list:[...list,{...f,ownerId:uid,stage:'관심 있음',memo:'',addedAt:new Date().toISOString()}]);renderFavorites(selected);}catch{msg.textContent='추가 실패';add.disabled=false;}};actions.append(add);}card.append(actions,msg);grid.append(card);
 }selectionChanged();
}
function comparisonMonths(){const now=new Date(Date.now()+9*3600000);return Array.from({length:6},(_,i)=>{const t=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-i,1));return String(t.getUTCFullYear())+String(t.getUTCMonth()+1).padStart(2,'0');});}
function profileNeeds(p){const move=p.moveDate||new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),year=Number(move.slice(0,4))-(Number(move.slice(5,7))<3?1:0);return {move,year,careEnd:p.careEnd||'19:00',kids:(p.children||[]).filter(c=>/^\d{4}-\d{2}-\d{2}$/.test(c.birth)).map(c=>({...c,age:Math.max(0,year-Number(c.birth.slice(0,4))-1),eligible:c.birth<=move&&year-Number(c.birth.slice(0,4))-1<=5}))};}
async function compareApartment(f,area,needs,alive){
 const out={f,errors:[],prices:null,commute:null,care:null,school:null,near:{}};
 const safe=async(label,fn)=>{try{if(!alive())return;await fn();}catch{out.errors.push(label);}};
 const jobs=[
 safe('실거래가',async()=>{const months=comparisonMonths(),rows=[];let partial=false;for(let i=0;i<6;i+=3){if(!alive())return;try{const r=await aptCall({action:'trades',code:f.code,months:months.slice(i,i+3)});for(const m of r.months||[]){if(m.errors?.length)partial=true;else rows.push(...(m.rows||[]));}if((r.months||[]).length!==3)partial=true;}catch{partial=true;}}const same=rows.filter(r=>Math.floor(r.area+.00001)===area).sort((a,b)=>b.date.localeCompare(a.date));out.prices={sale:same.find(r=>r.type==='sale')||null,rent:same.find(r=>r.type==='rent')||null,partial};}),
 safe('출퇴근',async()=>{const r=await aptCall({action:'commute',code:f.code});const key=r.transitKey;delete r.transitKey;out.commute=await Promise.all(r.parents.map(async p=>{if(!p.work||!alive())return null;try{const route=(await transitRoutes(r.home,p.work,key))[0];return route?{minutes:Number(route.info.totalTime),transfers:Math.max(0,Number(route.info.busTransitCount||0)+Number(route.info.subwayTransitCount||0)-1)}:null;}catch{return null;}}));}),
 safe('어린이집',async()=>{if(!needs.kids.some(c=>c.eligible)){out.care={notApplicable:true};return;}const r=await aptCall({action:'childcare',code:f.code});const ranked=rankChildcare(r.facilities,needs);out.care={count:ranked.length,extension:ranked.filter(v=>v.extension).length,closest:ranked.length?ranked[0].distance:null};}),
 safe('초등학교',async()=>{const r=await aptCall({action:'schools',code:f.code});const dataset=await loadZoneDataset(),zones=matchSchoolZones(dataset,r.home),normal=zones.filter(z=>z.group===0);if(normal.length!==1||normal[0].ids.length!==1||zones.some(z=>z.boundary)){out.school={name:'배정 확인 필요'};return;}const rec=dataset.schools[normal[0].ids[0]];if(!rec){out.school={name:'배정 확인 필요'};return;}out.school={name:rec[0],joint:zones.some(z=>z.group===1)};if(rec[2]){const to={x:rec[2][0],y:rec[2][1]};out.school.distance=schoolDistance(r.home,to);if(alive())try{const route=await aptCall({action:'school_walk',from:r.home,to});out.school.walk=Math.ceil(route.seconds/60);}catch{}}}),
 ...['medical','shopping','leisure','transit'].map(group=>safe(group,async()=>{const r=await aptCall({action:'neighborhood',code:f.code,group});for(const g of r.sections||[])if(g.status==='ok'&&g.places?.length)out.near[g.id]={name:g.places[0].name,distance:g.places[0].distance};}))
 ];await Promise.all(jobs);return out;
}
async function runComparison(items){
 if(items.length<2||items.length>3)return;const mount=$('#comparisonMount'),token=session?.access_token,version=++comparisonRun;
 mount.replaceChildren(aptText('h2','관심 아파트 비교'));const controls=document.createElement('div');controls.className='comparison-controls';const area=document.createElement('input');area.type='number';area.min='10';area.max='300';area.step='1';area.value=items[0].targetArea||84;const label=aptText('label','공통 전용면적(㎡대)');label.append(area);const refresh=aptText('button','비교 조회');refresh.type='button';controls.append(label,refresh);mount.append(controls);
 const status=aptText('p','','muted');status.setAttribute('role','status');const body=document.createElement('div');mount.append(status,body);mount.scrollIntoView({behavior:'smooth',block:'start'});
 let localRun=0;const alive=()=>version===comparisonRun&&session?.access_token===token&&mount.isConnected;
 const execute=async()=>{const n=Number(area.value);if(!Number.isInteger(n)||n<10||n>300){status.textContent='10~300㎡ 범위의 정수 면적을 입력해 주세요.';return;}const run=++localRun,valid=()=>alive()&&run===localRun;refresh.disabled=true;body.replaceChildren();status.textContent='비교 정보를 조회하고 있습니다… (대중교통은 단지당 최대 2회 호출)';
 const needs=profileNeeds(savedProfile),results=[];try{for(const [i,f] of items.entries()){if(!valid())return;status.textContent='단지 '+(i+1)+' / '+items.length+' · '+f.name+' 조회 중…';results.push(await compareApartment(f,n,needs,valid));if(valid())renderComparison(body,results,n,needs);}if(valid())status.textContent='비교 완료 · '+new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 조회 실패 항목은 별도 표시';}catch{if(valid())status.textContent='일부 정보를 조회하지 못했습니다.';}finally{if(valid())refresh.disabled=false;}};
 refresh.onclick=execute;execute();
}
function renderComparison(body,results,area,needs){
 body.replaceChildren();const wrap=document.createElement('div');wrap.className='comparison-table-wrap';const table=document.createElement('table');table.className='comparison-table';const head=document.createElement('thead'),hr=document.createElement('tr');hr.append(aptText('th','비교 항목'));for(const r of results)hr.append(aptText('th',r.f.name));head.append(hr);table.append(head);const tb=document.createElement('tbody');
 const group=name=>{const tr=document.createElement('tr'),td=aptText('th',name,'compare-group');td.colSpan=results.length+1;tr.append(td);tb.append(tr);};
 const amount=r=>r?(r.amount/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억 원 · '+r.date:'거래 없음';
 function row(name,get,format,better){const tr=document.createElement('tr');tr.append(aptText('th',name));const vs=results.map(get),nums=vs.filter(v=>typeof v==='number'&&Number.isFinite(v));const best=better&&nums.length===results.length&&nums.length>1&&Math.max(...nums)!==Math.min(...nums)?(better==='min'?Math.min(...nums):Math.max(...nums)):null;for(const v of vs){const td=aptText('td',v==null?'미확인':format?format(v):String(v),best!==null&&v===best?'compare-best':'');tr.append(td);}tb.append(tr);}
 group('주거 및 가격 · '+area+'㎡대');row('세대수',r=>r.f.households,v=>v.toLocaleString('ko-KR')+'세대');row('준공연도',r=>r.f.usedDate?.slice(0,4)||null);row('최근 매매가',r=>r.prices,r=>amount(r.sale)+(r.partial?' (일부 조회)':''));row('최근 전세가',r=>r.prices,r=>amount(r.rent)+(r.partial?' (일부 조회)':''));row('희망 매수가',r=>r.f.targetPrice===''||r.f.targetPrice==null?null:Number(r.f.targetPrice),v=>v.toLocaleString('ko-KR')+'억 원');
 group('부부 출퇴근 · 대중교통 편도');for(let i=0;i<2;i++){const name=savedProfile.parents?.[i]?.name||'보호자 '+(i+1);row(name+' 소요시간',r=>r.commute?.[i]?.minutes,v=>v+'분','min');row(name+' 환승',r=>r.commute?.[i]?.transfers,v=>v+'회','min');}row('부부 합산',r=>r.commute?.length===2&&r.commute.every(v=>v)?r.commute[0].minutes+r.commute[1].minutes:null,v=>v+'분','min');
 group('교육 및 돌봄 · '+needs.year+'학년도');row('보육 조건 충족 후보',r=>r.care?.notApplicable?'해당 없음':r.care?.count,v=>typeof v==='number'?v+'곳':v,'max');row('연장보육 표시 후보',r=>r.care?.notApplicable?'해당 없음':r.care?.extension,v=>typeof v==='number'?v+'곳':v,'max');row('1순위 어린이집 직선거리',r=>r.care?.closest,v=>v.toLocaleString('ko-KR')+'m','min');row('배정 초등학교',r=>r.school?.name?(r.school.name+(r.school.joint?' · 공동통학 확인 필요':'')):null);row('학교 직선거리',r=>r.school?.distance,v=>v+'m','min');row('학교 도보시간',r=>r.school?.walk,v=>v+'분','min');
 group('생활환경 · 직선거리');for(const [id,label] of [['pediatrics','소아청소년과'],['emergency','응급실'],['mart','대형마트'],['park','어린이공원'],['library','도서관'],['subway','지하철역']])row(label,r=>r.near[id]?.distance,v=>v.toLocaleString('ko-KR')+'m','min');
 group('자금 계획 · 만원 / 월');row('계획 매수가',r=>comparisonFinance(r)?.price,wonMan);row('총 구입 필요자금',r=>comparisonFinance(r)?.total,wonMan);row('필요 대출금',r=>comparisonFinance(r)?.required,wonMan,'min');row('월 원리금',r=>comparisonFinance(r)?.payment,wonMan,'min');row('월 생활비 잔액',r=>comparisonFinance(r)?.remaining,wonMan,'max');row('자금 부족액',r=>comparisonFinance(r)?.gap,wonMan,'min');group('가족 메모');for(const role of ['dad','mom','shared']){if(!results.some(r=>favoriteList().some(f=>f.code===r.f.code&&favoriteOwner(f)===role)))continue;const entry=r=>favoriteList().find(f=>f.code===r.f.code&&favoriteOwner(f)===role);row(roleLabel(role)+' 관심 단계',r=>entry(r)?.stage);row(roleLabel(role)+' 메모',r=>entry(r)?.memo||null);}table.append(tb);wrap.append(table);body.append(wrap,aptText('p','녹색: 모든 비교 단지의 값이 확인된 경우에만 상대적 우위 표시. 실거래가는 최근 6개월 자동 매칭 거래만 포함하며 수동 관련단지 합산은 제외합니다. 보육 후보는 실제 입소 확정이 아니며, 배정학교는 현재 통학구역 기준입니다.','trade-note'));
}

function groupFavorites(all){
 const map=new Map();for(const f of all){if(!map.has(f.code))map.set(f.code,{code:f.code,entries:[],owners:new Set()});const g=map.get(f.code);g.entries.push(f);g.owners.add(favoriteOwner(f));}
 return [...map.values()].sort((a,b)=>Number(b.owners.has('dad')&&b.owners.has('mom'))-Number(a.owners.has('dad')&&a.owners.has('mom'))||a.entries[0].name.localeCompare(b.entries[0].name,'ko'));
}
const financeFields=[
 ['cash','현금·예금 (만원)'],['deposit','회수할 전세보증금 (만원)'],['investments','매각 예정 금융자산 (만원)'],['other','기타 확정 유입자금 (만원)'],['repay','이사 시 상환할 기존 채무 (만원)'],['reserve','남겨둘 비상금 (만원)'],
 ['income','부부 월 실수령액 (만원)'],['living','월 생활비·교육비·돌봄비 (만원)'],['existingMonthly','이사 후 유지되는 기존 월 채무상환 (만원)'],['loanLimit','예상 신규 대출 한도 (만원)'],['rate','예상 연 금리 (%)'],['years','상환기간 (년)']];
const financePlanFields=[['price','계획 매수가 (만원)'],['tax','취득세 등 세금 (만원)'],['broker','중개보수·부가세 (만원)'],['registration','등기·법무 비용 (만원)'],['moving','이사비 (만원)'],['renovation','인테리어·가전·가구 (만원)'],['otherCost','기타 구입비용 (만원)'],['maintenance','월 관리비 (만원)'],['utilities','월 공과금·기타 주거비 (만원)']];
function wonMan(n){return n==null?'미입력':Math.round(n).toLocaleString('ko-KR')+'만원';}
function financeNumber(obj,k){const v=obj?.[k];return v===undefined||v===null||v===''?null:Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;}
function financeCalc(common,plan){
 const g=k=>financeNumber(common,k),p=k=>financeNumber(plan,k),price=p('price');
 const keys=['cash','deposit','investments','other','repay','reserve'],costKeys=['tax','broker','registration','moving','renovation','otherCost'];
 const assets=keys.every(k=>g(k)!==null)?g('cash')+g('deposit')+g('investments')+g('other')-g('repay')-g('reserve'):null;
 const total=price>0&&costKeys.every(k=>p(k)!==null)?price+costKeys.reduce((sum,k)=>sum+p(k),0):null;
 const required=assets!==null&&total!==null?Math.max(0,total-assets):null;
 const limit=g('loanLimit'),rate=g('rate'),years=g('years');
 const gap=required!==null&&limit!==null?Math.max(0,required-limit):null;
 // Model the entire required loan, not a smaller loan that leaves the purchase unfunded.
 let payment=null;if(required!==null&&rate!==null&&years!==null&&years>0){const n=years*12,r=rate/1200;payment=r===0?required/n:required*r/(-Math.expm1(-n*Math.log1p(r)));}
 const monthly=payment!==null&&p('maintenance')!==null&&p('utilities')!==null?payment+p('maintenance')+p('utilities'):null;
 const remaining=monthly!==null&&g('income')!==null&&g('living')!==null&&g('existingMonthly')!==null?g('income')-g('living')-g('existingMonthly')-monthly:null;
 return {price:price>0?price:null,assets,total,required,gap,payment,monthly,remaining};
}
function comparisonFinance(r){const common=savedProfile.financeCommon||{},plan=savedProfile.financePlans?.[r.f.code];return plan?financeCalc(common,plan):null;}
async function renderFinance(panel,d,epoch){
 panel.replaceChildren(aptText('h3','주택 구입 자금 계획'),aptText('p','가족 공통 자금과 단지별 매수 시나리오를 저장합니다. 금액 단위는 만원입니다.','muted'));
 const status=aptText('p','저장된 자금 계획을 확인하고 있습니다…','muted');panel.append(status);
 const token=session?.access_token,alive=()=>epoch===aptEpoch&&panel.isConnected&&session?.access_token===token;
 try{
 const headers={Authorization:'Bearer '+token};const m=await request('/rest/v1/family_access?select=family_id',{headers});if(!m.ok||m.data?.length!==1)throw Error();
 const q=await request('/rest/v1/family_profiles?family_id=eq.'+encodeURIComponent(m.data[0].family_id)+'&select=profile,updated_at',{headers});if(!q.ok||q.data?.length!==1)throw Error();if(!alive())return;
 const profile=q.data[0].profile||{},code=String(d.kaptCode),common={...(profile.financeCommon||{})},plan={...(profile.financePlans?.[code]||{})};
 const favored=(profile.favorites||[]).find(f=>f.code===code&&f.ownerId===session?.user?.id);
 if(plan.price==null&&favored?.targetPrice!==''&&Number(favored?.targetPrice)>0)plan.price=Number(favored.targetPrice)*10000;
 status.textContent='입력되지 않은 금액은 미확인으로 처리합니다. 해당 없는 비용은 0을 입력하세요.';
 const form=document.createElement('div');form.className='finance-layout';panel.append(form);
 const commonInputs=new Map(),planInputs=new Map();
 function fieldset(title,desc,defs,values,inputs){const section=document.createElement('section');section.className='tile finance-section';section.append(aptText('h3',title),aptText('p',desc,'muted'));const grid=document.createElement('div');grid.className='finance-fields';for(const [key,label] of defs){const l=aptText('label',label),el=document.createElement('input');el.type='number';el.min=key==='years'?'1':'0';el.max=key==='years'?'50':key==='rate'?'30':'100000000';el.step=key==='rate'?'0.01':key==='years'?'1':'any';el.value=values[key]??'';el.placeholder='미입력';inputs.set(key,el);el.oninput=draw;l.append(el);grid.append(l);}section.append(grid);form.append(section);}
 fieldset('가족 공통 자금','모든 아파트에 동일하게 적용됩니다. 기존 전세보증금은 실제 회수 예상액만 입력하세요.',financeFields,common,commonInputs);
 fieldset('이 아파트 구입 비용','세금·중개보수 등은 실제 예상액을 직접 입력합니다.',financePlanFields,plan,planInputs);
 const result=document.createElement('div');result.className='finance-results';panel.append(result);
 const actions=document.createElement('div');actions.className='favorite-actions';const save=aptText('button','자금 계획 저장');save.type='button';const msg=aptText('small','','muted');actions.append(save,msg);panel.append(actions);
 panel.append(aptText('p','원리금균등상환·고정금리 가정. 예상 대출 한도는 직접 입력한 값이며 실제 LTV·DSR·은행 심사 결과가 아닙니다. 취득세·중개보수 등은 자동 산정하지 않습니다.','trade-note'));
 function read(inputs){return Object.fromEntries([...inputs].map(([k,v])=>[k,v.value===''?null:Number(v.value)]));}
 function draw(){const c=financeCalc(read(commonInputs),read(planInputs));result.replaceChildren(aptText('h3','구입 및 월간 현금흐름'));const grid=document.createElement('div');grid.className='finance-metrics';for(const [label,value] of [['사용 가능 자기자금',c.assets],['총 구입 필요자금',c.total],['필요 대출금',c.required],['예상 대출 한도 대비 부족액',c.gap],['월 원리금 상환액',c.payment],['월 주거비 합계',c.monthly],['월 생활비 지출 후 잔액',c.remaining]]){const box=document.createElement('div');box.className='metric';box.append(aptText('small',label),aptText('strong',wonMan(value)));if(value!==null&&((label.includes('부족액')&&value>0)||(label.includes('잔액')&&value<0)))box.classList.add('finance-warning');grid.append(box);}result.append(grid);if(c.gap>0)result.append(aptText('p','입력한 대출 한도로는 구입자금이 부족합니다. 월 상환액은 필요 대출 전액을 가정한 참고값입니다.','school-warning'));if(c.remaining!==null&&c.remaining<0)result.append(aptText('p','월간 지출이 실수령액을 초과합니다.','school-warning'));if(c.required!==null){const stress=financeCalc({...read(commonInputs),rate:financeNumber(read(commonInputs),'rate')===null?null:financeNumber(read(commonInputs),'rate')+1},read(planInputs));result.append(aptText('p','금리 +1%p 시 월 원리금: '+wonMan(stress.payment)+' · 월 잔액: '+wonMan(stress.remaining),'muted'));}}
 save.onclick=async()=>{if([...commonInputs.values(),...planInputs.values()].some(el=>!el.checkValidity())){msg.textContent='입력 범위를 확인하세요.';return;}save.disabled=true;msg.textContent='저장 중…';try{const c=read(commonInputs),p=read(planInputs);await updateFavorites(list=>list,null,latest=>({...latest,financeCommon:c,financePlans:{...(latest.financePlans||{}),[code]:{...p,updatedAt:new Date().toISOString()}}}));if(alive())msg.textContent='가족 공통 자금 및 단지별 계획 저장 완료';}catch{if(alive())msg.textContent='저장 실패 · 다시 시도해 주세요.';}finally{save.disabled=false;}};draw();
 }catch{if(alive()){status.textContent='자금 계획을 불러오지 못했습니다.';const retry=aptText('button','다시 조회','secondary');retry.type='button';retry.onclick=()=>renderFinance(panel,d,epoch);panel.append(retry);}}
}
