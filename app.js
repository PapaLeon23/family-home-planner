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
async function aptCall(payload){if(!session)throw Error('login');const r=await request('/functions/v1/apt-search',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body:JSON.stringify(payload),signal:AbortSignal.timeout(90000)});if(!r.ok){const err=new Error(r.status===401?'login':'lookup');err.status=r.status;err.code=String(r.data?.error||'');throw err;}return r.data;}
function aptStatus(message){const box=$('#aptResults');box.hidden=false;box.replaceChildren(aptText('p',message,'muted'));}
function aptList(title,items,select,description){const box=$('#aptResults');box.hidden=false;box.replaceChildren(aptText('h3',title));if(description)box.append(aptText('p',description,'muted'));const list=document.createElement('div');list.className='result-list';for(const item of items){const row=document.createElement('div');row.className='result-item';const info=document.createElement('div');info.append(aptText('strong',item.name),aptText('small',item.roadAddress||item.address||'주소는 상세정보에서 확인'));const button=aptText('button','선택','secondary');button.type='button';button.onclick=()=>select(item);row.append(info,button);list.append(row);}box.append(list);}
$('#aptSearch').onsubmit=async e=>{e.preventDefault();const query=$('#aptQuery').value.trim();if(query.length<2)return;const epoch=++aptEpoch;activePlace=null;activeMap=null;$('#aptDetail').hidden=true;$('#aptDetail').replaceChildren();aptStatus('아파트를 검색하고 있습니다…');const b=e.target.querySelector('button');b.disabled=true;try{const r=await aptCall({action:'search',query});if(epoch!==aptEpoch)return;if(!r.places?.length){aptStatus('검색 결과가 없습니다. 지역명과 아파트 단지명을 함께 입력해 보세요.');return;}aptList('검색 결과',r.places,matchApartment,'주소를 확인한 뒤 원하는 단지를 선택하세요.');}catch{if(epoch===aptEpoch)aptStatus('현재 단지 정보를 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.');}finally{b.disabled=false;}};
async function matchApartment(place){const epoch=++aptEpoch;activePlace=place;activeMap=null;$('#aptDetail').hidden=true;aptStatus('공동주택 등록 정보를 확인하고 있습니다…');try{const r=await aptCall({action:'match',name:place.name,x:place.x,y:place.y});if(epoch!==aptEpoch)return;if(!r.candidates?.length){aptStatus('공동주택 등록 정보를 찾지 못했습니다. '+(r.complete?'다른 단지명으로 검색해 보세요.':'일부 목록만 조회되었습니다. 다시 검색해 보세요.'));return;}if(r.complete&&r.candidates.length===1&&r.candidates[0].exact){await showApartment(r.candidates[0]);return;}aptList('공동주택 등록 단지',r.candidates,showApartment,'공식 단지명과 주소를 확인해 선택하세요. '+(r.complete?'':'일부 목록만 조회되었습니다.'));}catch{if(epoch===aptEpoch)aptStatus('현재 공동주택 등록 정보를 조회할 수 없습니다.');}}
async function showApartment(item){const epoch=++aptEpoch;const box=$('#aptDetail');box.hidden=false;box.replaceChildren(aptText('p','단지 상세정보를 불러오고 있습니다…'));try{const r=await aptCall({action:'detail',code:item.code});if(epoch!==aptEpoch)return;const d=r.detail;if(!d){box.replaceChildren(aptText('p','상세정보가 없습니다.'));return;}$('#aptResults').hidden=true;const fmt=v=>v==null||v===''?'정보 없음':String(v);const num=(v,u)=>v==null||v===''||!Number.isFinite(Number(v))?'정보 없음':Number(v).toLocaleString('ko-KR')+u;const date=String(d.kaptUsedate||'');box.replaceChildren(aptText('div','APARTMENT OVERVIEW','eyebrow'),aptText('h2',fmt(d.kaptName)),aptText('p',fmt(d.doroJuso||d.kaptAddr),'muted'));const grid=document.createElement('div');grid.className='detail-grid';for(const [label,value] of [['세대수',num(d.kaptdaCnt,'세대')],['동수',num(d.kaptDongCnt,'개 동')],['사용승인일',/^\d{8}$/.test(date)?date.slice(0,4)+'.'+date.slice(4,6)+'.'+date.slice(6):fmt(date)],['난방 방식',fmt(d.codeHeatNm)],['최고 층수',num(d.kaptTopFloor,'층')],['분양 유형',fmt(d.codeSaleNm)],['시공사',fmt(d.kaptBcompany)],['시행사',fmt(d.kaptAcompany)],['경과연수',/^\d{8}$/.test(date)?Math.max(0,new Date().getFullYear()-Number(date.slice(0,4)))+'년 (연도 기준)':'정보 없음']]){const metric=document.createElement('div');metric.className='metric';metric.append(aptText('small',label),aptText('strong',value));grid.append(metric);}const layout=document.createElement('div');layout.className='apt-overview-layout';layout.append(grid);box.append(layout,aptText('p','출처: 국토교통부 공동주택 기본정보 · 위치: 카카오맵','status'));attachApartmentMap(layout,d,activePlace,epoch);attachAnalysis(box,d,epoch);box.scrollIntoView({behavior:'smooth',block:'start'});}catch{if(epoch===aptEpoch)box.replaceChildren(aptText('p','현재 단지 상세정보를 조회할 수 없습니다.'));}}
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
 const labels=['실거래가','출퇴근','교육·돌봄','생활환경','자금 계획'];
 const buttons=labels.map((label,i)=>{const b=aptText('button',label,i===0?'active':'');b.type='button';if(i>1){b.disabled=true;b.title='개발 예정';}tabs.append(b);return b;});
 const controls=document.createElement('div');controls.className='trade-controls';
 function selectField(title,options){const label=aptText('label',title);const sel=document.createElement('select');for(const [v,t] of options){const o=aptText('option',t);o.value=v;sel.append(o);}label.append(sel);controls.append(label);return sel;}
 const area=selectField('전용면적',[['','조회 후 선택']]);
 const period=selectField('조회 기간',[['6','최근 6개월']]);
 const kind=selectField('거래 내역',[['sale','매매'],['rent','전세'],['monthly','월세']]);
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
 const chart=document.createElement('div');chart.className='trade-chart-box';chart.append(aptText('h3','월별 실거래가 추이'),aptText('small','월별 거래 중앙값 · 억 원 · 거래 없는 달은 공백'));
 const series=['sale','rent'].map(type=>selectedMonths.slice().reverse().map(m=>{const values=data.filter(r=>r.type===type&&r.date.replace(/-/g,'').slice(0,6)===m).map(r=>r.amount/10000).sort((a,b)=>a-b);return values.length?(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2:null;}));
 const all=series.flat().filter(v=>v!==null);
 if(all.length){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 720 250');svg.setAttribute('class','trade-chart');svg.setAttribute('role','img');svg.setAttribute('aria-label','월별 매매 및 전세 실거래 중앙값');const lo=Math.max(0,Math.floor(Math.min(...all)-1)),hi=Math.max(lo+1,Math.ceil(Math.max(...all)+1));const x=i=>55+i*640/Math.max(1,selectedMonths.length-1),y=v=>205-(v-lo)*175/(hi-lo);function shape(tag,attrs,txt){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(txt!==undefined)e.textContent=txt;svg.append(e);return e;}for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4;shape('line',{x1:55,x2:695,y1:y(v),y2:y(v),stroke:'#dce5df'});shape('text',{x:47,y:y(v)+4,'text-anchor':'end','font-size':11,fill:'#6c7c75'},v.toFixed(1));}
 const chronological=selectedMonths.slice().reverse();chronological.forEach((m,i)=>{if(i%Math.ceil(chronological.length/6)===0||i===chronological.length-1)shape('text',{x:x(i),y:229,'text-anchor':'middle','font-size':10,fill:'#6c7c75'},m.slice(2,4)+'.'+m.slice(4));});
 series.forEach((values,j)=>{const color=['#286653','#d49b50'][j];let previous=null;values.forEach((v,i)=>{if(v===null){previous=null;return;}if(previous!==null)shape('line',{x1:x(previous),y1:y(values[previous]),x2:x(i),y2:y(v),stroke:color,'stroke-width':2});const dot=shape('circle',{cx:x(i),cy:y(v),r:3,fill:color});const t=document.createElementNS(ns,'title');t.textContent=chronological[i]+' '+v.toFixed(2)+'억';dot.append(t);previous=i;});});const tip=document.createElement('div');tip.className='chart-tooltip';tip.hidden=true;tip.setAttribute('role','status');chart.append(svg,tip,aptText('small','● 매매 (녹색)   ● 전세 (황색)'));
 chronological.forEach((m,i)=>{const left=Math.max(40,x(i)-640/Math.max(1,chronological.length-1)/2);const hit=shape('rect',{x:left,y:25,width:Math.min(710,x(i)+640/Math.max(1,chronological.length-1)/2)-left,height:195,fill:'transparent',tabindex:0,role:'button','aria-label':m.slice(0,4)+'년 '+m.slice(4)+'월 중앙값'});const show=()=>{tip.replaceChildren(aptText('strong',m.slice(0,4)+'년 '+Number(m.slice(4))+'월'),aptText('div','매매 중앙값: '+(series[0][i]===null?'거래 없음':price(series[0][i]*10000))),aptText('div','전세 중앙값: '+(series[1][i]===null?'거래 없음':price(series[1][i]*10000))));tip.hidden=false;const width=chart.clientWidth;tip.style.left=Math.max(8,Math.min(width-Math.min(225,width-16)-8,svg.offsetLeft+x(i)/720*svg.clientWidth-85))+'px';tip.style.top=(svg.offsetTop+15)+'px';};hit.addEventListener('pointerenter',show);hit.addEventListener('pointerleave',()=>{tip.hidden=true;});hit.addEventListener('focus',show);hit.addEventListener('blur',()=>{tip.hidden=true;});hit.addEventListener('click',show);hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}});});
 }else chart.append(aptText('p','매매·전세 데이터 없음','muted'));body.append(chart);
 const selected=data.filter(r=>r.type===kind.value);body.append(aptText('h3','거래 내역 · '+selected.length.toLocaleString('ko-KR')+'건'));
 const wrap=document.createElement('div');wrap.className='trade-table-wrap';const table=document.createElement('table');table.className='trade-table';const head=document.createElement('thead'),hr=document.createElement('tr');for(const t of ['계약일','신고 단지명','전용면적','층','계약 구분',kind.value==='monthly'?'보증금 / 월세':'거래금액'])hr.append(aptText('th',t));head.append(hr);table.append(head);const tbody=document.createElement('tbody');const pageCount=Math.max(1,Math.ceil(selected.length/5));tradePage=Math.min(pageCount,Math.max(1,tradePage));for(const r of selected.slice((tradePage-1)*5,tradePage*5)){const tr=document.createElement('tr');for(const v of [r.date,r.reportedName||'-',r.area+'㎡',r.floor?r.floor+'층':'-',r.contractType||'-',price(r.amount)+(r.type==='monthly'?' / '+r.monthly.toLocaleString('ko-KR')+'만 원':'')])tr.append(aptText('td',v));tbody.append(tr);}table.append(tbody);wrap.append(table);body.append(wrap);const pages=document.createElement('div');pages.className='trade-pagination';pages.append(aptText('span',selected.length?((tradePage-1)*5+1)+'–'+Math.min(tradePage*5,selected.length)+' / '+selected.length+'건':'0건','muted'));const pageButton=(label,p,disabled=false,active=false)=>{const b=aptText('button',label,active?'active':'secondary');b.type='button';b.disabled=disabled;if(active)b.setAttribute('aria-current','page');b.onclick=()=>{tradePage=p;render();};pages.append(b);};pageButton('‹',tradePage-1,tradePage===1);let first=Math.max(1,Math.min(tradePage-2,pageCount-4));for(let p=first;p<=Math.min(pageCount,first+4);p++)pageButton(String(p),p,false,p===tradePage);pageButton('›',tradePage+1,tradePage===pageCount);if(selected.length>5)body.append(pages);body.append(aptText('p','국토교통부 실거래가 공개자료 · 계약일 기준 · 매매 해제 신고 제외 · 페이지당 5건. 면적은 정수 구간으로 묶으며 시세 또는 호가가 아닙니다. 최근 거래는 신고 지연으로 변경될 수 있습니다.','trade-note'));
 }
 async function load(){tradePage=1;const run=++running;selectedMonths=monthsFor(6);reload.disabled=true;period.disabled=true;body.replaceChildren();try{for(let i=0;i<selectedMonths.length;i+=3){if(epoch!==aptEpoch||run!==running)return;const batch=selectedMonths.slice(i,i+3).filter(m=>!cache.has(m)||cache.get(m).errors?.length);if(batch.length){status.textContent='실거래가 조회 중 · '+Math.min(i+3,selectedMonths.length)+' / '+selectedMonths.length+'개월';try{const res=await aptCall({action:'trades',code:d.kaptCode,months:batch});if(epoch!==aptEpoch||run!==running)return;for(const m of res.months||[])cache.set(m.month,m);}catch{if(epoch!==aptEpoch||run!==running)return;for(const m of batch)cache.set(m,{month:m,rows:[],errors:['request']});if(i===0){status.textContent='현재 실거래가를 조회할 수 없습니다. 다시 시도해 주세요.';return;}}}renderReview();updateAreas();render();}
 const failed=selectedMonths.filter(m=>!cache.has(m)||cache.get(m).errors?.length).length;status.textContent=failed?'일부 월 조회 실패 ('+failed+'개월). 완료된 월만 표시합니다. 다시 시도할 수 있습니다.':'조회 완료 · '+selectedMonths.length+'개월 · 아래 분석은 확인된 단지 및 선택한 관련 단지 기준';}finally{if(run===running){reload.disabled=false;period.disabled=false;}}}
 const commute=document.createElement('div');commute.hidden=true;panel.append(commute);let commuteStarted=false;
 buttons[0].onclick=()=>{content.hidden=false;commute.hidden=true;buttons[0].classList.add('active');buttons[1].classList.remove('active');};
 buttons[1].onclick=()=>{content.hidden=true;commute.hidden=false;buttons[0].classList.remove('active');buttons[1].classList.add('active');if(!commuteStarted){commuteStarted=true;renderCommute(commute,d,epoch);}};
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
 try{const maps=await loadKakaoSdk();if(epoch!==aptEpoch||!mapEl.isConnected)return;const center=new maps.LatLng(data.home.y,data.home.x);const map=new maps.Map(mapEl,{center,level:6});const bounds=new maps.LatLngBounds();function marker(point,title){const pos=new maps.LatLng(point.y,point.x);bounds.extend(pos);new maps.Marker({map,position:pos,title});const label=document.createElement('div');label.className='commute-map-label';label.textContent=title;new maps.CustomOverlay({map,position:pos,content:label,yAnchor:2.1});}marker(data.home,d.kaptName);for(const [i,p] of results.entries()){if(!p.work)continue;marker(p.work,p.name+' · '+p.workName);}map.setBounds(bounds);map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);}catch{mapEl.replaceChildren(aptText('p','지도를 불러올 수 없습니다.','map-message'));}
 }catch(error){if(epoch===aptEpoch&&panel.isConnected){console.warn('Commute lookup failed',{status:error?.status,code:error?.code});status.textContent=error?.code==='home_address'?'아파트 위치를 확인하지 못했습니다. 단지를 다시 검색해 주세요.':error?.code==='profile'?'저장된 가족 정보를 확인할 수 없습니다. 가족 설정에서 저장해 주세요.':error?.status===401?'로그인 시간이 만료되었습니다. 다시 로그인해 주세요.':'현재 출퇴근 정보를 조회할 수 없습니다. 다시 시도해 주세요.';panel.append(retry);}}
}
