/* Tag list v95 — конвертор газоанализа.
   Загружается по требованию при нажатии на шапку «Tag list».
   Работает полностью на устройстве: без интернета и без внешних запросов.

   Пересчёт (идеальный газ):
     Vm [л/моль] = R·T / P            (при 0 °C и 101,325 кПа = 22,414; при 20 °C = 24,055)
     C [мг/м³]   = C [ppm] · M / Vm
     C [% об.]   = C [ppm] / 10 000
     C [% НКПР]  = C [% об.] / НКПР [% об.] · 100
     I [мА]      = 4 + 16 · (C − Cн) / (Cв − Cн)
*/
(function(){
"use strict";

// v107: язык интерфейса — js/i18n.js (TX). Без него — русский, как раньше.
const TX=typeof window.TX==="function"?window.TX:(s,...a)=>String(s??"").replace(/\{(\d+)\}/g,(m,i)=>a[i]!==undefined?String(a[i]):m);
const NUM=s=>window.I18N?window.I18N.num(s):String(s);       // вывод ru-RU форматирования → 1.5 в английском
const DEC=()=>window.I18N?window.I18N.dec:",";
const IN=v=>window.I18N?window.I18N.inNum(v):String(v??"");   // значение поля ввода
const isEn=()=>!!window.I18N?.en;

const STORE_KEY="kip-gas-converter-v1";
const R=8.314462618;            // Дж/(моль·К)
const T0=273.15;
const P_UNITS={kpa:{label:"кПа",k:1},mmhg:{label:"мм рт. ст.",k:0.133322368},bar:{label:"бар",k:100}};
const ATOMS={H:1.008,C:12.011,N:14.007,O:15.999,S:32.06,Cl:35.45};

// НКПР — справочные значения по ГОСТ 31610.20-1-2020 (IEC 60079-20-1) / ГОСТ Р 51330.19-99.
// ПДК р.з. (максимально разовая) — справочно по СанПиН 1.2.3685-21.
// Для пересчёта показаний конкретного прибора используйте НКПР из его паспорта —
// значения можно изменить в «Параметрах».
const GROUPS=[
  ["hc","Углеводороды — пиролиз, ПЭ, ПП"],
  ["aro","Ароматика, спирты, растворители"],
  ["fuel","Водород и другие горючие"],
  ["tox","Токсичные и негорючие"],
  ["user","Пользовательский"]
];
const GASES=[
  {id:"ch4",name:"Метан",f:"CH4",lel:4.4,g:"hc"},
  {id:"c2h6",name:"Этан",f:"C2H6",lel:2.5,g:"hc"},
  {id:"c2h4",name:"Этилен",f:"C2H4",lel:2.3,g:"hc"},
  {id:"c2h2",name:"Ацетилен",f:"C2H2",lel:2.3,g:"hc"},
  {id:"c3h8",name:"Пропан",f:"C3H8",lel:1.7,g:"hc"},
  {id:"c3h6",name:"Пропилен",f:"C3H6",lel:2.0,g:"hc"},
  {id:"nc4h10",name:"н-Бутан",f:"C4H10",lel:1.4,g:"hc"},
  {id:"ic4h10",name:"Изобутан",f:"C4H10",lel:1.3,g:"hc"},
  {id:"ic4h8",name:"Изобутилен",f:"C4H8",lel:1.6,g:"hc"},
  {id:"c4h6",name:"1,3-Бутадиен",f:"C4H6",lel:1.4,g:"hc"},
  {id:"c5h12",name:"Пентан (смесь изомеров)",f:"C5H12",lel:1.4,g:"hc"},
  {id:"c6h14",name:"Гексан (смесь изомеров)",f:"C6H14",lel:1.0,g:"hc"},
  {id:"c7h16",name:"Гептан (смесь изомеров)",f:"C7H16",lel:1.1,g:"hc"},
  {id:"c8h18",name:"Октан",f:"C8H18",lel:0.8,g:"hc"},
  {id:"c6h6",name:"Бензол",f:"C6H6",lel:1.2,g:"aro"},
  {id:"c7h8",name:"Толуол",f:"C7H8",lel:1.1,g:"aro"},
  {id:"c8h10",name:"Ксилол (смесь изомеров)",f:"C8H10",lel:1.0,g:"aro"},
  {id:"c8h8",name:"Стирол",f:"C8H8",lel:1.1,g:"aro"},
  {id:"ch3oh",name:"Метанол",f:"CH4O",display:"CH3OH",lel:6.0,g:"aro"},
  {id:"c2h5oh",name:"Этанол",f:"C2H6O",display:"C2H5OH",lel:3.1,g:"aro"},
  {id:"acetone",name:"Ацетон",f:"C3H6O",lel:2.5,g:"aro"},
  {id:"eo",name:"Этиленоксид",f:"C2H4O",lel:2.6,g:"aro"},
  {id:"h2",name:"Водород",f:"H2",lel:4.0,g:"fuel"},
  {id:"co",name:"Оксид углерода",f:"CO",lel:10.9,pdk:20,g:"fuel"},
  {id:"h2s",name:"Сероводород",f:"H2S",lel:4.0,pdk:10,pdkNote:"3 мг/м³ — в смеси с углеводородами С1–С5",g:"fuel"},
  {id:"nh3",name:"Аммиак",f:"NH3",lel:15.0,pdk:20,g:"fuel"},
  {id:"cl2",name:"Хлор",f:"Cl2",pdk:1,g:"tox"},
  {id:"so2",name:"Диоксид серы",f:"SO2",pdk:10,g:"tox"},
  {id:"no2",name:"Диоксид азота",f:"NO2",pdk:2,g:"tox"},
  {id:"hcl",name:"Хлороводород",f:"HCl",pdk:5,g:"tox"},
  {id:"co2",name:"Диоксид углерода",f:"CO2",g:"tox"},
  {id:"o2",name:"Кислород",f:"O2",note:"в атмосферном воздухе ≈ 20,9 % об.",g:"tox"},
  {id:"custom",name:"Свой газ",f:"",g:"user"}
];
// v134: буквенные коды датчиков загазованности «тэг — вещество» (установка пиролиза).
// v135: сам список — в js/tag-format.js: по нему же строятся вкладки веществ в тэг-листе.
const TAG_GASES=window.TagFormat?.GAS_CODES||[];
// Места переноса длинных названий (мягкий дефис) — чтобы слово не рвалось где попало.
const TAG_SHY=/(Диметил|Моноэтанол|Сероводо|Угле(?=кисл)|амино(?=этанол)|Monoethanol|amino(?=ethanol)|дизель(?=ного))/g;
const tagName=t=>esc(TX(t)).replace(TAG_SHY,"$1\u00AD").replace("2-","2\u2011");
const QUICK=["ch4","c2h6","c2h4","c3h8","c3h6","h2","h2s","co","nh3","o2"];
const UNITS=[
  {id:"ppm",label:"ppm",title:"миллионные доли (млн⁻¹)"},
  {id:"mg",label:"мг/м³",title:"массовая концентрация"},
  {id:"vol",label:"% об.",title:"объёмная доля"},
  {id:"lel",label:"% НКПР",title:"доля нижнего концентрационного предела распространения пламени"},
  {id:"ppb",label:"ppb",title:"миллиардные доли (млрд⁻¹)"},
  {id:"g",label:"г/м³",title:"массовая концентрация (= мг/л)"}
];
const SCALE_UNITS=["lel","vol","ppm","mg"];
const PRESETS=[
  {id:"std20",label:"20 °C · 101,325 кПа",t:20,p:101.325,title:"Стандартные условия (ГОСТ 2939-63), ПДК рабочей зоны"},
  {id:"n0",label:"0 °C · н. у.",t:0,p:101.325,title:"Нормальные физические условия"},
  {id:"t25",label:"25 °C",t:25,p:101.325,title:"25 °C и 101,325 кПа"}
];

// ---------------------------------------------------------------- v137: допустимая погрешность прибора
// Числа — из описаний типа (Госреестр СИ) и руководств; список источников — SOURCES_HTML, «Источники и формулы».
//   seg — участки диапазона: [верхняя граница, a, b, c] → предел основной погрешности a + b·(C − c) в единицах прибора;
//   kT  — добавка на каждые 10 °C (доля основной): [ниже 20 °C, выше 20 °C]; kP — на каждые 3,3 кПа;
//   null — не задано (в «Своём паспорте» поле пустое);
//   tr, pr — температура и давление, для которых эти добавки действуют.
// Чего в источниках нет или что читается неоднозначно (фотоионизационные) — не выдумано:
// для таких приборов «Свой паспорт».
const LEL5=[[50,5,0,0]];
const forGases=(ids,row)=>Object.fromEntries(ids.map(id=>[id,row]));
const LEL_IDS=GASES.filter(g=>g.g==="hc"||g.g==="aro").map(g=>g.id);
const SENSORS=[
  {id:"ir",label:"ИК",title:"Инфракрасный (оптический)"},
  {id:"ec",label:"Электрохимический",title:"Электрохимический"},
  {id:"own",label:"Свой паспорт",title:"Любой прибор — значения из его паспорта"}
];
// v138: приборы объекта; v139: только три модели — АТОМ IR (84673-22), ЭРИС Advant 2 IR EC (81093-20), ДГС ЭРИС-210 IR (61055-15).
// Строка ERR_MODELS — вариант сенсора: dev — прибор, v — подпись варианта (второй список, если вариантов больше одного).
// Сенсор с буквой «Т» в обозначении (IR-CH4-50T) — ±3 % НКПР, без неё — ±5 %. Добавка на 10 °C у всех 0,2;
// добавки на давление в описаниях типа нет, поэтому kP:0. У Advant 84…106,7 кПа — нормальные условия,
// у ЭРИС-210 84…106,7 и у АТОМ 80…120 кПа — рабочие (v140: сверено с описаниями типа).
// IR-C7H16-100 у АТОМ не внесён: в описании типа % об. и % НКПР расходятся.
const LEL3=[[50,3,0,0]],LEL5_100=[[100,5,0,0]];
const without=(ids,...no)=>ids.filter(id=>!no.includes(id));
const HI100="Выше 50 % НКПР — только для сенсора «-100»; у «-50» диапазон до 50 % НКПР.";
const HI100T="Выше 50 % НКПР — только для сенсора «-100T»; у «-50T» диапазон до 50 % НКПР.";
const ATOM100=["ch4","c2h6","c2h4","c2h2","c3h8","c3h6","nc4h10","ic4h10","ic4h8","c5h12","c6h14","c6h6","c7h8","eo"];
const DEVICES={
  atom:{name:"АТОМ IR",tr:[-40,60],pr:[80,120]},
  adv:{name:"ЭРИС Advant 2 IR EC",tr:[-60,65]},
  dgs:{name:"ДГС ЭРИС-210 IR",tr:[-60,65]}
};
const V5="Без «Т» — ±5 % НКПР",V3="С буквой «Т» — ±3 % НКПР";
const CO2_25=[[.5,.05,0,0],[2.5,0,.1,0]],CO2_5=[[2.5,.25,0,0],[5,0,.1,0]];
// Электрохимические сенсоры Advant 2: [газ, обозначение, граница, верх, %] — до границы погрешность
// приведённая к границе (как в МП-357/09-2021, ф. 2: предел диапазона, «для которого нормирована»), выше — относительная.
const EC_ROWS=[
  ["h2s","EC-H2S-50",5,50,15],["h2s","EC-H2S-7,1",7.1,7.1,15],["h2s","EC-H2S-20",10,20,10],["h2s","EC-H2S-100",10,100,10],
  ["h2s","EC-H2S-200",20,200,15],["h2s","EC-H2S-2000",200,2000,15],
  ["co","EC-CO-200",15,200,20],["co","EC-CO-500",15,500,20],["co","EC-CO-5000",1000,5000,20],
  ["nh3","EC-NH3-100",10,100,20],["nh3","EC-NH3-500",30,500,20],["nh3","EC-NH3-1000",100,1000,20],
  ["cl2","EC-Cl2-5",.3,5,20],["cl2","EC-Cl2-20",5,20,20],
  ["so2","EC-SO2-20",5,20,20],["so2","EC-SO2-5",1,5,20],["so2","EC-SO2-50",10,50,20],
  ["so2","EC-SO2-100",10,100,20],["so2","EC-SO2-2000",100,2000,20],
  ["no2","EC-NO2-20",1,20,20],["hcl","EC-HCl-30",3,30,20],
  ["o2","EC-O2-30",10,30,5],
  ["h2","EC-H2-1000",100,1000,10],["h2","EC-H2-10000",1000,10000,10]
];
const ERR_MODELS=[
  {id:"atomIr",dev:"atom",v:V5,hi:HI100,gases:{...forGases(without(LEL_IDS,"c8h10","c8h8"),LEL5),...forGases(ATOM100,LEL5_100)}},
  {id:"atomIrT",dev:"atom",v:V3,gases:forGases(["ch4","c3h8"],LEL3)},
  {id:"atomCo25",dev:"atom",v:"IR-CO2-2,5",unit:"vol",gases:{co2:CO2_25}},
  {id:"atomCo5",dev:"atom",v:"IR-CO2-5",unit:"vol",gases:{co2:CO2_5}},
  {id:"advIr",dev:"adv",v:V5,hi:HI100,gases:{...forGases(LEL_IDS,LEL5),ch4:[[50,5,0,0],[100,4,.02,0]],c3h8:LEL5_100}},
  {id:"advIrT",dev:"adv",v:V3,hi:HI100T,gases:{...forGases(without(LEL_IDS,"c8h10","c8h8"),LEL3),...forGases(["ch4","c3h8"],[[50,3,0,0],[100,5,0,0]])}},
  {id:"advCo25",dev:"adv",v:"IR-CO2-2,5",unit:"vol",gases:{co2:CO2_25}},
  {id:"advCo5",dev:"adv",v:"IR-CO2-5",unit:"vol",gases:{co2:CO2_5}},
  {id:"dgsIr",dev:"dgs",v:V5,hi:HI100,gases:{...forGases(LEL_IDS,LEL5),...forGases(["ch4","c3h8"],[[50,5,0,0],[100,4,.02,0]])}},
  {id:"dgsIrT",dev:"dgs",v:V3,hi:HI100T,gases:{...forGases(without(LEL_IDS,"c8h10"),LEL3),...forGases(["ch4","c3h8"],[[50,3,0,0],[100,-.1,.062,0]])}},
  ...EC_ROWS.map(([g,v,lim,top,pc])=>({id:v,dev:"adv",s:"ec",v,unit:g==="o2"?"vol":"ppm",
    gases:{[g]:[[lim,lim*pc/100,0,0],...(top>lim?[[top,0,pc/100,0]]:[])]}}))
].map(m=>({s:"ir",unit:"lel",kT:[.2,.2],kP:0,pr:[84,106.7],...DEVICES[m.dev],...m}));
const OWN_UNITS=[["lel","% НКПР"],["mg","мг/м³"],["ppm","ppm"],["vol","% об."],["rel","% от показания"]];
// Нормальные условия, в которых действует основная погрешность: (20 ± 5) °C и (101,3 ± 4) кПа.
const NORM={t:20,dt:5,p:101.3,dp:4};

const uLabel=id=>TX(unitById.get(id).label);
const pLabel=id=>TX(P_UNITS[id].label);
const gasById=new Map(GASES.map(g=>[g.id,g]));
const unitById=new Map(UNITS.map(u=>[u.id,u]));

function molarMass(formula){
  let m=0,ok=false;
  String(formula||"").replace(/([A-Z][a-z]?)(\d*)/g,(_,el,n)=>{
    if(!(el in ATOMS)){m=NaN;return "";}
    m+=ATOMS[el]*(n?Number(n):1);ok=true;return "";
  });
  return ok?Math.round(m*1000)/1000:NaN;
}
const SUB="₀₁₂₃₄₅₆₇₈₉";
function subText(f){return String(f||"").replace(/\d/g,d=>SUB[d]);}
function subHtml(f){return esc(f).replace(/(\d+)/g,"<sub>$1</sub>");}
function esc(v){return String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}

function parseNum(v){
  const s=String(v??"").replace(/[\s  ]/g,"").replace(/,/g,".").replace(/[−–]/g,"-");
  if(!s||s==="-"||s===".")return NaN;
  if(!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s))return NaN;
  return Number(s);
}
const NF=new Map();
function nf(sig){if(!NF.has(sig))NF.set(sig,new Intl.NumberFormat("ru-RU",{maximumSignificantDigits:sig}));return NF.get(sig);}
const SUP={"-":"⁻","0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹"};
function fmt(x,sig=5){
  if(!Number.isFinite(x))return "—";
  if(x===0)return "0";
  const a=Math.abs(x);
  if(a>=1e9||a<1e-6){
    const [mant,exp]=x.toExponential(Math.max(0,sig-2)).split("e");
    return `${mant.replace(".",DEC())}·10${String(Number(exp)).replace(/[-\d]/g,c=>SUP[c])}`;
  }
  return NUM(nf(sig).format(x));
}
// НКПР показываем как в стандарте: с одним знаком после запятой (4,0; 0,8; 15,0).
function fmtLel(x){return Number.isFinite(x)?NUM(x.toLocaleString("ru-RU",{minimumFractionDigits:1,maximumFractionDigits:3})):"—";}
function fmtFixed(x,d){return Number.isFinite(x)?NUM(x.toLocaleString("ru-RU",{minimumFractionDigits:d,maximumFractionDigits:d})):"—";}
function plain(s){return String(s).replace(/[  ]/g," ");}

// ---------------------------------------------------------------- состояние
const DEFAULT_STATE={
  gas:"ch4",value:"1000",unit:"ppm",t:"20",p:"101,325",pUnit:"kpa",
  overrides:{},custom:{name:"",M:"",lel:"",pdk:""},
  ma:{lo:"0",hi:"100",unit:"lel",mA:"12",val:"",last:"mA"},
  params:false,tag:"",
  // v137: сенсор, модель по каждому сенсору, условия на месте, значения из своего паспорта
  err:{sensor:"ir",model:{},t:"20",p:"101,325",own:{d:"5",unit:"lel",kT:"",kP:""}}
};
function loadState(){
  try{
    const raw=JSON.parse(localStorage.getItem(STORE_KEY)||"null");
    if(raw&&typeof raw==="object"){
      const s={...DEFAULT_STATE,...raw};
      s.overrides=raw.overrides&&typeof raw.overrides==="object"?raw.overrides:{};
      s.custom={...DEFAULT_STATE.custom,...(raw.custom||{})};
      s.ma={...DEFAULT_STATE.ma,...(raw.ma||{})};
      const re=raw.err&&typeof raw.err==="object"?raw.err:null;   // до v137 поля нет — значения по умолчанию
      s.err={...DEFAULT_STATE.err,...(re||{}),model:{...(re?.model||{})},own:{...DEFAULT_STATE.err.own,...(re?.own||{})}};
      if(!SENSORS.some(x=>x.id===s.err.sensor))s.err.sensor="ir";
      if(!OWN_UNITS.some(u=>u[0]===s.err.own.unit))s.err.own.unit="lel";
      if(!gasById.has(s.gas))s.gas="ch4";
      if(!unitById.has(s.unit))s.unit="ppm";
      if(!P_UNITS[s.pUnit])s.pUnit="kpa";
      if(!raw.err)s.err.p=String(Number((101.325/P_UNITS[s.pUnit].k).toPrecision(6))).replace(".",",");
      if(!SCALE_UNITS.includes(s.ma.unit))s.ma.unit="lel";
      return s;
    }
  }catch(_){}
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}
let state=loadState();
let saveTimer=0;
let dirty=false;
function persist(){
  dirty=true;
  clearTimeout(saveTimer);
  saveTimer=setTimeout(flush,250);
}
// v100: при смене раздела состояние пишется, только если что-то менялось.
function flush(){
  clearTimeout(saveTimer);
  if(!dirty)return;
  dirty=false;
  try{localStorage.setItem(STORE_KEY,JSON.stringify(state));}catch(_){}
}

// Параметры выбранного газа с учётом правок пользователя.
function gasParams(){
  const g=gasById.get(state.gas)||GASES[0];
  if(g.id==="custom"){
    const c=state.custom;
    return {g,name:String(c.name||"").trim()||TX("Свой газ"),formula:"",M:parseNum(c.M),lel:parseNum(c.lel),pdk:parseNum(c.pdk),edited:false};
  }
  const o=state.overrides[g.id]||{};
  const baseM=molarMass(g.f);
  const M=o.M!=null&&o.M!==""?parseNum(o.M):baseM;
  const lel=o.lel!=null&&o.lel!==""?parseNum(o.lel):(g.lel??NaN);
  const pdk=o.pdk!=null&&o.pdk!==""?parseNum(o.pdk):(g.pdk??NaN);
  return {g,name:TX(g.name),formula:g.display||g.f,M,lel,pdk,baseM,edited:Object.keys(o).some(k=>o[k]!==""&&o[k]!=null)};
}
function conditions(){
  const t=parseNum(state.t),pRaw=parseNum(state.p),k=P_UNITS[state.pUnit].k;
  const pk=pRaw*k;
  const ok=Number.isFinite(t)&&t>-T0&&Number.isFinite(pk)&&pk>0;
  const Vm=ok?R*(t+T0)/pk:NaN; // Дж/(моль·кПа) = л/моль
  return {t,pk,pRaw,Vm,ok};
}
// Объёмная (мольная) доля x ↔ единицы.
function toFraction(v,unit,c){
  switch(unit){
    case "ppm":return v/1e6;
    case "ppb":return v/1e9;
    case "vol":return v/100;
    case "lel":return c.lel>0?v/100*c.lel/100:NaN;
    case "mg":return c.M>0&&c.Vm>0?v*c.Vm/c.M/1e6:NaN;
    case "g":return c.M>0&&c.Vm>0?v*1000*c.Vm/c.M/1e6:NaN;
  }
  return NaN;
}
function fromFraction(x,unit,c){
  switch(unit){
    case "ppm":return x*1e6;
    case "ppb":return x*1e9;
    case "vol":return x*100;
    case "lel":return c.lel>0?x*100/c.lel*100:NaN;
    case "mg":return c.M>0&&c.Vm>0?x*1e6*c.M/c.Vm:NaN;
    case "g":return c.M>0&&c.Vm>0?x*1e6*c.M/c.Vm/1000:NaN;
  }
  return NaN;
}
function context(){
  const p=gasParams(),cond=conditions();
  return {...p,Vm:cond.Vm,cond};
}
function unitAvailable(unit,c){
  if(unit==="lel")return c.lel>0;
  if(unit==="mg"||unit==="g")return c.M>0&&c.Vm>0;
  return true;
}
function unitBlockReason(unit,c){
  if(unit==="lel")return c.g.id==="custom"?TX("Укажи НКПР в параметрах газа"):TX("Газ не горючий — НКПР не нормируется");
  if(unit==="mg"||unit==="g")return !(c.Vm>0)?TX("Проверь температуру и давление"):TX("Укажи молярную массу");
  return "";
}

// ---------------------------------------------------------------- v137: расчёт погрешности
const sensorModels=(sensor,gasId)=>ERR_MODELS.filter(m=>m.s===sensor&&m.gases[gasId]);
const sensorFits=(sensor,gasId)=>sensor==="own"||sensorModels(sensor,gasId).length>0;
// Выбранный сенсор или, если для этого газа он не подходит, первый подходящий. Выбор пользователя не затирается.
function activeSensor(gasId){
  if(sensorFits(state.err.sensor,gasId))return state.err.sensor;
  return SENSORS.find(x=>sensorFits(x.id,gasId)).id;
}
function sensorReason(sensor,gasId){
  if(sensor==="ir"&&["h2","o2","cl2"].includes(gasId))return TX("ИК-сенсор этот газ не видит");
  return TX("Для этого газа нет данных — выбери «Свой паспорт» и впиши значения");
}
function errModel(gasId){
  const sensor=activeSensor(gasId);
  if(sensor==="own"){
    const o=state.err.own,num=v=>{const n=Math.abs(parseNum(v));return Number.isFinite(n)?n:null;};
    const d=num(o.d),kT=num(o.kT),kP=num(o.kP),rel=o.unit==="rel";
    const unit=rel?state.unit:o.unit;
    return {sensor,name:TX("Свой паспорт"),unit,own:true,kT:kT==null?null:[kT,kT],kP,
      seg:d>0?[[Infinity,rel?0:d,rel?d/100:0,0]]:null};
  }
  const list=sensorModels(sensor,gasId);
  // Для этого газа такого сенсора нет — остаёмся на том же приборе, если он газ измеряет.
  const saved=state.err.model[sensor],dev=ERR_MODELS.find(x=>x.id===saved)?.dev;
  const m=list.find(x=>x.id===saved)||list.find(x=>x.dev===dev)||list[0];
  const variants=list.filter(x=>x.dev===m.dev);
  return {...m,sensor,name:TX(m.name)+(variants.length>1?`, ${TX(m.v)}`:""),seg:m.gases[gasId],variants};
}
// Предел погрешности для доли x: основная, добавки за температуру и давление, сумма, пределы показания.
function errorFor(c,x){
  const m=errModel(c.g.id),out={m,ok:false,why:""};
  if(!m.seg){out.why=TX("Впиши основную погрешность из паспорта");return out;}
  if(!unitAvailable(m.unit,c)){out.why=unitBlockReason(m.unit,c);return out;}
  if(!Number.isFinite(x)||x<0){out.why=TX("Введи значение концентрации");return out;}
  // мг/м³ в паспортах приборов — для 20 °C и 101,325 кПа, независимо от «Условий пересчёта».
  const c20={...c,Vm:R*(T0+20)/101.325};
  const C=fromFraction(x,m.unit,c20),eps=1e-9*Math.max(1,C);
  const top=m.seg[m.seg.length-1][0];
  if(C>top+eps){out.why=TX("Вне диапазона измерения прибора: {0}",`0–${fmt(top)} ${uLabel(m.unit)}`);return out;}
  const [,a,b,z]=m.seg.find(q=>C<=q[0]+eps);
  const base=a+b*(C-z);
  const t=parseNum(state.err.t),pk=parseNum(state.err.p)*P_UNITS[state.pUnit].k;
  if(!(t>-T0)||!(pk>0)){out.why=TX("Проверь температуру и давление");return out;}
  const dT=Math.abs(t-NORM.t),dP=Math.abs(pk-NORM.p);
  // null — нужна поправка, но в источнике её нет.
  const addT=dT<=NORM.dt+1e-9?0:(m.kT?base*m.kT[t<NORM.t?0:1]*dT/10:null);
  const addP=dP<=NORM.dp+1e-9?0:(m.kP!=null?base*m.kP*dP/3.3:null);
  const warn=[];
  if(m.tr&&(t<m.tr[0]||t>m.tr[1]))warn.push(TX("Температура вне {0} °C — смотри паспорт прибора.",`${fmt(m.tr[0])}…${fmt(m.tr[1])}`));
  if(m.pr&&(pk<m.pr[0]||pk>m.pr[1]))warn.push(TX("Давление вне {0} кПа — смотри паспорт прибора.",`${fmt(m.pr[0])}…${fmt(m.pr[1])}`));
  if(m.hi&&C>50+eps)warn.push(TX(m.hi));   // v138
  if(addT==null||addP==null)warn.push(TX("Поправка на условия не учтена — возьми её из паспорта."));
  const total=base+(addT||0)+(addP||0);
  const lo=toFraction(Math.max(0,C-total),m.unit,c20),hi=toFraction(C+total,m.unit,c20);
  return {...out,ok:true,C,base,addT,addP,total,lo,hi,t,pk,warn,partial:addT==null||addP==null,normal:addT===0&&addP===0};
}
const errNum=v=>fmt(v,3);
const sensorLabel=id=>TX(SENSORS.find(x=>x.id===id).label);
// Пределы показания в заданной единице: «15…25 % НКПР».
function rangeText(e,unit,c){
  const lo=fromFraction(e.lo,unit,c),hi=fromFraction(e.hi,unit,c);
  return Number.isFinite(hi)?`${fmt(lo,4)}…${fmt(hi,4)} ${uLabel(unit)}`:"";
}
function rangeMa(e,c){
  const s=maScale();
  if(!s.ok||!unitAvailable(state.ma.unit,c))return "";
  const cl=v=>Math.max(3.8,Math.min(20.5,v));          // дальше ток ограничен (NAMUR NE 43)
  const v=[e.lo,e.hi].map(x=>cl(mAFor(fromFraction(x,state.ma.unit,c),s))).sort((a,b)=>a-b);
  return v.every(Number.isFinite)?`${fmtFixed(v[0],2)}…${fmtFixed(v[1],2)} ${TX("мА")}`:"";
}

// ---------------------------------------------------------------- v140: откуда взята погрешность
// url — описание типа на сайте производителя, page — запасная страница прибора со всеми редакциями.
// Ссылки открываются в браузере (в APK — через shouldOverrideUrlLoading), текст справки доступен и офлайн.
const SRC={
  gost:{ru:"ГОСТ 8.618-2013",en:"GOST 8.618-2013",url:"https://meganorm.ru/mega_doc/norm/gost_gosudarstvennyj-standart/19/gost_8_618-2013_mezhgosudarstvennyy_standart.html"},
  atom:{ru:"описание типа № 84673-22",en:"type description No. 84673-22",maker:"ООО «Миракс»",makerEn:"Mirax LLC",url:"https://mirax-safety.com/ru/assets/uploads/1766645736-%D0%9E%D0%BF%D0%B8%D1%81%D0%B0%D0%BD%D0%B8%D0%B5%20%D1%82%D0%B8%D0%BF%D0%B0%20(%D0%BD%D0%BE%D0%B2%D1%8B%D0%B9%20%D1%8E%D1%80.%20%D0%B0%D0%B4%D1%80%D0%B5%D1%81).pdf",page:"https://mirax-safety.com/ru/production/gazoanalizator/staczionarnyie-gazoanalizatoryi/atom",
    p:"добавка не указана; рабочий диапазон <span class=\"nw\">80…120 кПа</span>.",pEn:"no addition is given; operating range <span class=\"nw\">80…120 kPa</span>.",norm:"от нормальной температуры (приложение берёт <span class=\"nw\">15…25 °C</span>)",normEn:"from normal temperature (the app uses <span class=\"nw\">15…25 °C</span>)"},
  adv:{ru:"описание типа № 81093-20",en:"type description No. 81093-20",maker:"ООО «ЭРИС»",makerEn:"ERIS LLC",url:"https://eriskip.com/uploads/files/ru/9/347/2024-81093-20-fgis.pdf",page:"https://all-pribors.ru/opisanie/81093-20-advant",
    p:"добавки нет: <span class=\"nw\">84…106,7 кПа</span> — нормальные условия.",pEn:"no addition: <span class=\"nw\">84…106.7 kPa</span> counts as normal conditions.",norm:"от нормальных <span class=\"nw\">15…25 °C</span>",normEn:"from the normal <span class=\"nw\">15…25 °C</span>"},
  dgs:{ru:"описание типа № 61055-15",en:"type description No. 61055-15",maker:"ООО «ЭРИС»",makerEn:"ERIS LLC",url:"https://eriskip.com/uploads/files/ru/9/701/ot-dgs-eris-ot-17-04-2026.pdf",page:"https://eriskip.com/ru/product/dgs-210",
    p:"добавка не указана; рабочий диапазон <span class=\"nw\">84…106,7 кПа</span>.",pEn:"no addition is given; operating range <span class=\"nw\">84…106.7 kPa</span>.",norm:"от нормальных <span class=\"nw\">15…25 °C</span>",normEn:"from the normal <span class=\"nw\">15…25 °C</span>"}
};
// В APK окна (_blank) не создаются — обычную ссылку перехватывает оболочка и открывает в браузере.
const LINK_ATTR=window.AndroidApp?"":' target="_blank" rel="noopener noreferrer"';
const srcLink=(k,en)=>`<a class="hLink" href="${SRC[k].url}"${LINK_ATTR}>${en?SRC[k].en:SRC[k].ru}</a>`;
// Допуск при другой температуре на месте — для таблицы в справке; состояние не меняется.
function errorAtT(c,x,t){
  const keep=state.err.t;
  try{state.err.t=String(t);return errorFor(c,x);}finally{state.err.t=keep;}
}
// «Почему на морозе допуск больше»: расчёт по шагам и таблица для выбранного прибора и концентрации.
function coldHtml(T,c,x,e){
  const m=e.m;
  if(!e.ok||!m.kT||m.own)return "";
  const u=esc(uLabel(m.unit)),cold=e.t<NORM.t-NORM.dt,t=cold?e.t:-30,z=cold?e:errorAtT(c,x,t);
  if(!z.ok||!(z.addT>0))return "";
  const k=m.kT[0],d=NORM.t-t,n=errNum(d/10),step=errNum(k*z.base);
  const deg=v=>fmt(v).replace("-","−"),q=d/10;
  const stepWord=q%1?"шага":(q===1?"шаг":(q<5?"шага":"шагов"));
  const temps=[...new Set([20,-25,-30,-40,...(cold?[e.t]:[])])].sort((a,b)=>b-a);
  const rows=temps.map(v=>[v,errorAtT(c,x,v)]).filter(q=>q[1].ok)
    .map(([v,q])=>`<tr${v===e.t?' class="hNow"':""}><td>${deg(v)} °C</td><td>±${errNum(q.total)}</td><td>${rangeText(q,m.unit,c).replace(/ [^ ]*(?: [^ ]*)?$/,"")}</td></tr>`).join("");
  return `<h3>${T("Почему на морозе допуск больше","Why the tolerance is wider in the cold")}</h3>
<p>${T("Основная погрешность обещана только для 15…25 °C. На холоде сенсор и электроника «уплывают», поэтому изготовитель заранее указал, сколько можно добавить на каждые 10 °C.","The basic error is promised only for 15…25 °C. In the cold the sensor and electronics drift, so the manufacturer states in advance how much may be added for each 10 °C.")}</p>
<ol class="hSteps">
<li>${T(`От 20 до ${deg(t)} °C — разница ${fmt(d)} °C, это ${n} ${stepWord} по 10 °C.`,`From 20 to ${deg(t)} °C is ${fmt(d)} °C, that is ${n} steps of 10 °C.`)}</li>
<li>${T("Один шаг:","One step:")} ${errNum(k)} × ${errNum(z.base)} = ${step} ${u}.</li>
<li>${T("Добавка:","Addition:")} ${n} × ${step} = ${errNum(z.addT)} ${u}.</li>
<li>${T("Допуск:","Tolerance:")} ${errNum(z.base)} + ${errNum(z.addT)}${z.addP>0?" + "+errNum(z.addP):""} = <b>±${errNum(z.total)} ${u}</b>.</li>
</ol>
<table class="hpTbl"><tr><th>${T("На месте","On site")}</th><th>${T("Допуск","Tolerance")}</th><th>${T("Покажет","Reads")}</th></tr>${rows}</table>
<p>${T(`Таблица — для ${fmt(e.C,4)} ${u}, числа тоже в ${u}. <b>Большой допуск не значит, что прибор исправен.</b> Если на морозе он сильно уходит, проверьте его в тепле при 15…25 °C: там действует только основная погрешность ±${errNum(e.base)}.`,`The table is for ${fmt(e.C,4)} ${u}, figures are in ${u} too. <b>A wide tolerance does not mean the detector is good.</b> If it drifts a lot in the cold, check it indoors at 15…25 °C: only the basic error ±${errNum(e.base)} applies there.`)}</p>
<p class="helpNote">${T("Разницу считаем от 20 °C — середины нормальных условий. Если считать от края, 15 °C, допуск будет меньше на полшага.","The difference is counted from 20 °C, the middle of normal conditions. Counted from the edge, 15 °C, the tolerance is half a step smaller.")}</p>`;
}
function errorInfoHtml(){
  const en=isEn(),c=context(),x=currentFraction(c).x,e=errorFor(c,x),m=e.m,s=m.own?null:SRC[m.dev];
  const T=(ru,eng)=>en?eng:ru;
  const by=s&&T(`Согласно производителю ${s.maker}, ${srcLink(m.dev)}`,`According to the manufacturer ${s.makerEn}, ${srcLink(m.dev,true)}`);
  const val=v=>`<b class="nw">${v} ${esc(uLabel(m.unit))}</b>`;
  const now=e.ok?T(`${val("±"+errNum(e.base))} в нормальных условиях.`,`${val("±"+errNum(e.base))} under normal conditions.`)
    :T("предел в нормальных условиях, зависит от сенсора и концентрации.","the limit under normal conditions; depends on the sensor and concentration.");
  const addT=e.ok&&e.addT>0?T(` Сейчас ${val("+"+errNum(e.addT))}.`,` Now ${val("+"+errNum(e.addT))}.`):"";
  const gost=m.unit==="lel"?`<h3>${T("Поверка","Verification")}</h3>
<p>${T(`Согласно ${srcLink("gost")}: 20 ± 5 °C, 84…106 кПа, влажность 30…80 %. Общий предел — ±5 % НКПР до 50 % НКПР, выше — ±10 % от показания.`,`According to ${srcLink("gost",true)}: 20 ± 5 °C, 84…106 kPa, humidity 30…80 %. General limit — ±5 % LEL up to 50 % LEL, above it ±10 % of reading.`)}</p>`:"";
  const body=s?`<p class="hErrDev"><b>${esc(TX(DEVICES[m.dev].name))}</b> · ${esc(TX(m.v))}</p>
<h3>${T("Основная","Basic")}</h3>
<p>${by}: ${now}</p>
<h3>${T("Температура","Temperature")}</h3>
<p>${by}: ${T(`+0,2 от основной на каждые 10 °C отклонения ${s.norm}.`,`+0.2 of the basic error for each 10 °C of deviation ${s.normEn}.`)}${addT}</p>
${coldHtml(T,c,x,e)}
<h3>${T("Давление","Pressure")}</h3>
<p>${by}: ${T(s.p,s.pEn)}</p>
<p class="helpNote">${T("Если файл перенесли или нужна другая редакция:","If the file has moved or you need another edition:")} <a class="hLink" href="${s.page}"${LINK_ATTR}>${T("страница прибора","instrument page")}</a></p>`
  :`<p>${T("Значения введены вручную: берите их из паспорта или описания типа своего прибора — «основная погрешность» и «дополнительная погрешность» от температуры и давления.","The values are entered by hand: take them from the datasheet or type description of your instrument — basic error and additional errors from temperature and pressure.")}</p>`;
  return `${body}
${gost}
<h3>${T("Итого","Total")}</h3>
<p>${T("Основная и добавки складываются напрямую — худший случай. Это способ расчёта приложения, а не требование источника. Годность прибора решает поверка, не этот итог.","The basic error and the additions are summed directly — the worst case. This is how the app calculates, not a requirement of the source. Verification decides whether the detector passes, not this total.")}</p>
<p class="helpNote">${T("Ссылки открываются в браузере, нужен интернет.","Links open in the browser and need internet.")}</p>`;
}

// ---------------------------------------------------------------- разметка
const ICON={
  info:'<svg class="helpIcon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.6"/><circle class="helpDot" cx="12" cy="7.6" r="1.15"/></svg>',
  chev:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9.5 6 6 6-6"></path></svg>',
  copy:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"></rect><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"></path></svg>',
  send:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 10.5 13.5"></path><path d="m21 3-6.5 18-4-7.5L3 9.5Z"></path></svg>',
  down:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15"></path><path d="m6 13 6 6 6-6"></path></svg>',
  up:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5"></path><path d="m6 11 6-6 6 6"></path></svg>',
  x:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"></path></svg>',
  task:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5h6M9 4.5a1.5 1.5 0 0 0-1.5 1.5H6.5A2 2 0 0 0 4.5 8v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-1A1.5 1.5 0 0 0 15 4.5"></path><path d="m8.5 13.5 2.5 2.5 4.5-5"></path></svg>',
  book:'<svg class="btnIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5a2 2 0 0 1 2-2h11.5v14H7a2 2 0 0 0-2 2Z"></path><path d="M5 19.5a2 2 0 0 0 2 2h11.5v-4"></path><path d="M8.5 7.5h6.5M8.5 11h4.5"></path></svg>'
};
let root=null,els={},getTags=null;
function chip(cls,attrs,text){return `<button type="button" class="tab ${cls}" ${attrs}>${text}</button>`;}
function template(){
  const groups=GROUPS.map(([gid,label])=>{
    const opts=GASES.filter(g=>g.g===gid).map(g=>`<option value="${g.id}">${esc(TX(g.name))}${g.f?` — ${subText(g.display||g.f)}`:""}</option>`).join("");
    return `<optgroup label="${esc(TX(label))}">${opts}</optgroup>`;
  }).join("");
  const quick=QUICK.map(id=>{const g=gasById.get(id);return chip("gasQuickBtn",`data-gas="${id}" title="${esc(TX(g.name))}"`,subHtml(g.display||g.f));}).join("");
  const units=UNITS.map(u=>chip("gasUnitBtn",`data-unit="${u.id}" role="radio" aria-checked="false" title="${esc(TX(u.title))}"`,esc(TX(u.label)))).join("");
  const presets=PRESETS.map(p=>chip("gasPresetBtn",`data-preset="${p.id}" title="${esc(TX(p.title))}"`,esc(NUM(TX(p.label))))).join("");
  const scale=SCALE_UNITS.map(id=>chip("gasScaleBtn",`data-scale="${id}" role="radio" aria-checked="false"`,esc(uLabel(id)))).join("");
  const pUnits=Object.entries(P_UNITS).map(([id,u])=>`<option value="${id}">${esc(TX(u.label))}</option>`).join("");
  const sensors=SENSORS.map(x=>chip("gasSensorBtn",`data-sensor="${x.id}" title="${esc(TX(x.title))}"`,esc(TX(x.label)))).join("");
  const ownUnits=OWN_UNITS.map(([id,l])=>`<option value="${id}">${esc(TX(l))}</option>`).join("");
  const tagRows=TAG_GASES.map(([tag,f,name,alt])=>{
    const sub=[f?subHtml(f):"",alt?tagName(alt):""].filter(Boolean).join(" · ");
    return `<li><b>${tag}</b><span>${tagName(name)}${sub?`<i>${sub}</i>`:""}</span></li>`;
  }).join("");
  return `
<section class="gasTags" id="gasTags">
  <button type="button" class="gasTagsHead" id="gasTagsToggle" aria-expanded="false" aria-controls="gasTagsPanel"><span>${TX("Тэг — вещество")}</span><i>${TX("Пиролиз")}</i>${ICON.chev}</button>
  <div class="gasTagsPanel" id="gasTagsPanel"><div class="gasTagsClip"><ul class="gasTagsList">${tagRows}</ul></div></div>
</section>
<div class="gasGrid">
  <div class="gasCol">
    <section class="gasCard gasO1" aria-labelledby="gasSubstanceTitle">
      <div class="gasCardHead">
        <h2 id="gasSubstanceTitle">${TX("Вещество")}</h2>
        <button type="button" class="gasLink" id="gasParamsToggle" aria-expanded="false" aria-controls="gasParams">${TX("Параметры")}</button>
      </div>
      <div class="field gasField"><label class="gasSr" for="gasSelect">${TX("Газ или пар")}</label><select id="gasSelect">${groups}</select></div>
      <div class="gasChips gasQuick" role="group" aria-label="${TX("Быстрый выбор газа")}">${quick}</div>
      <div class="gasInfo" id="gasInfo"></div>
      <div class="gasParams" id="gasParams" hidden>
        <div class="field" id="gasNameField"><label for="gasCustomName">${TX("Название")}</label><input id="gasCustomName" autocomplete="off" placeholder="${TX("Например, смесь С3–С4")}"/></div>
        <div class="gasParamGrid">
          <div class="field"><label for="gasM">${TX("M, г/моль")}</label><input id="gasM" inputmode="decimal" autocomplete="off"/></div>
          <div class="field"><label for="gasLel">${TX("НКПР, % об.")}</label><input id="gasLel" inputmode="decimal" autocomplete="off" placeholder="—"/></div>
          <div class="field"><label for="gasPdk">${TX("ПДК, мг/м³")}</label><input id="gasPdk" inputmode="decimal" autocomplete="off" placeholder="—"/></div>
        </div>
        <div class="gasParamFoot">
          <span class="mini" id="gasParamsNote">${TX("НКПР берите из паспорта прибора, если он отличается.")}</span>
          <button type="button" class="secondary" id="gasReset">${TX("Справочные")}</button>
        </div>
      </div>
    </section>

    <section class="gasCard gasInputCard gasO2" aria-labelledby="gasValueTitle">
      <div class="gasCardHead"><h2 id="gasValueTitle">${TX("Концентрация")}</h2><span class="gasHeadNote" id="gasValueGas"></span></div>
      <div class="gasValueRow">
        <input id="gasValue" class="gasValueInput" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-label="${TX("Значение концентрации")}" placeholder="0"/>
        <span class="gasValueUnit" id="gasValueUnit" aria-hidden="true">ppm</span>
        <button type="button" class="gasClear" id="gasClear" aria-label="${TX("Очистить значение")}" title="${TX("Очистить")}">${ICON.x}</button>
      </div>
      <div class="gasUnits" role="radiogroup" aria-label="${TX("Единица исходного значения")}">${units}</div>
      <div class="gasWarn" id="gasWarn" role="status" hidden></div>
    </section>

    <section class="gasCard gasO5" aria-labelledby="gasCondTitle">
      <div class="gasCardHead"><h2 id="gasCondTitle">${TX("Условия пересчёта")}</h2><span class="gasHeadNote" id="gasVm"></span></div>
      <div class="gasChips" role="group" aria-label="${TX("Типовые условия")}">${presets}</div>
      <div class="gasParamGrid gasCondGrid">
        <div class="field"><label for="gasT">${TX("Температура, °C")}</label>
          <div class="gasJoin"><input id="gasT" inputmode="decimal" autocomplete="off"/><button type="button" class="gasSign" id="gasTSign" aria-label="${TX("Сменить знак температуры")}" title="${TX("Плюс / минус")}">±</button></div>
        </div>
        <div class="field"><label for="gasP">${TX("Давление (абс.)")}</label>
          <div class="gasJoin"><input id="gasP" inputmode="decimal" autocomplete="off"/><select id="gasPUnit" aria-label="${TX("Единица давления")}">${pUnits}</select></div>
        </div>
      </div>
      <div class="mini">${TX("мг/м³ и г/м³ зависят от температуры и давления; ppm, % об. и % НКПР — нет.")}</div>
    </section>
  </div>

  <div class="gasCol">
    <section class="gasCard gasResultCard gasO3" aria-labelledby="gasResultTitle">
      <div class="gasCardHead"><h2 id="gasResultTitle">${TX("Результат")}</h2><span class="gasHeadNote" id="gasResultCond"></span></div>
      <div class="gasResults" id="gasResults" aria-live="polite"></div>
      <div class="field gasTagField"><label for="gasTag">${TX("Тэг для задания")}</label><input id="gasTag" autocomplete="off" spellcheck="false" autocapitalize="characters" enterkeyhint="done" placeholder="${TX("Например, 2131-QT-501")}"/></div>
      <div class="gasActions gasActions3">
        <button type="button" class="action iconOnly" id="gasCopy" aria-label="${TX("Копировать результат")}" title="${TX("Копировать результат")}">${ICON.copy}</button>
        <button type="button" class="action" id="gasTask" title="${TX("Дописать результат в задание тэга")}">${ICON.task}<span>${TX("В задание")}</span></button>
        <button type="button" class="action primary" id="gasShare">${ICON.send}<span>${TX("Отправить")}</span></button>
      </div>
    </section>

    <!-- v137: допустимая погрешность по типу сенсора и условиям на месте -->
    <section class="gasCard gasErrCard gasO4" aria-labelledby="gasErrTitle">
      <div class="gasCardHead"><span class="gasErrHead"><h2 id="gasErrTitle">${TX("Допустимая погрешность")}</h2><!-- v140: короткая справка с источниками по выбранному прибору --><button type="button" class="helpBtn" id="gasErrInfo" aria-label="${TX("Откуда эта погрешность")}" title="${TX("Откуда эта погрешность")}">${ICON.info}</button></span><span class="gasHeadNote" id="gasErrGas"></span></div>
      <!-- Как выбор газа: список «сенсор → модель» и под ним кнопки быстрого выбора. -->
      <div class="field gasField"><label class="gasSr" for="gasErrModel">${TX("Сенсор и модель прибора")}</label><select id="gasErrModel"></select></div>
      <!-- v139: вариант сенсора — только когда у прибора их несколько -->
      <div class="field gasField" id="gasErrVarField" hidden><label for="gasErrVar">${TX("Обозначение сенсора")}</label><select id="gasErrVar"></select></div>
      <div class="gasChips gasSensors" role="group" aria-label="${TX("Быстрый выбор сенсора")}">${sensors}</div>
      <div class="gasErrOwn" id="gasErrOwn" hidden>
        <div class="field"><label for="gasOwnD">${TX("Основная погрешность, ±")}</label>
          <div class="gasJoin"><input id="gasOwnD" inputmode="decimal" autocomplete="off"/><select id="gasOwnUnit" aria-label="${TX("Единица погрешности")}">${ownUnits}</select></div>
        </div>
        <div class="gasScaleRow">
          <div class="field"><label for="gasOwnT">${TX("Доля на 10 °C")}</label><input id="gasOwnT" inputmode="decimal" autocomplete="off" placeholder="${IN("0,5")}"/></div>
          <div class="field"><label for="gasOwnP">${TX("Доля на 3,3 кПа")}</label><input id="gasOwnP" inputmode="decimal" autocomplete="off" placeholder="${IN("0,3")}"/></div>
        </div>
      </div>
      <div class="gasParamGrid gasCondGrid">
        <div class="field"><label for="gasErrT">${TX("На месте, °C")}</label>
          <div class="gasJoin"><input id="gasErrT" inputmode="decimal" autocomplete="off"/><button type="button" class="gasSign" id="gasErrTSign" aria-label="${TX("Сменить знак температуры")}" title="${TX("Плюс / минус")}">±</button></div>
        </div>
        <div class="field"><label for="gasErrP">${TX("Атм. давление")}</label>
          <div class="gasJoin"><input id="gasErrP" inputmode="decimal" autocomplete="off"/><select id="gasErrPUnit" aria-label="${TX("Единица давления")}">${pUnits}</select></div>
        </div>
      </div>
      <div class="gasErrOut" id="gasErrOut" aria-live="polite"></div>
    </section>

    <section class="gasCard gasO6" aria-labelledby="gasMaTitle">
      <div class="gasCardHead"><h2 id="gasMaTitle">${TX("Сигнал 4–20 мА")}</h2><span class="gasHeadNote">${TX("линейная шкала")}</span></div>
      <div class="gasScaleRow">
        <div class="field"><label for="gasLo">${TX("Начало шкалы")}</label><input id="gasLo" inputmode="decimal" autocomplete="off"/></div>
        <div class="field"><label for="gasHi">${TX("Конец шкалы")}</label><input id="gasHi" inputmode="decimal" autocomplete="off"/></div>
      </div>
      <div class="gasChips gasScaleUnits" role="radiogroup" aria-label="${TX("Единица шкалы")}">${scale}</div>
      <div class="gasMaRow">
        <div class="field"><label for="gasMa">${TX("Ток, мА")}</label><input id="gasMa" inputmode="decimal" autocomplete="off"/></div>
        <span class="gasMaArrow" aria-hidden="true">⇄</span>
        <div class="field"><label for="gasMaVal" id="gasMaValLabel">${TX("Значение")}</label><input id="gasMaVal" inputmode="decimal" autocomplete="off"/></div>
      </div>
      <div class="gasMaStatus" id="gasMaStatus" role="status"></div>
      <div class="gasActions">
        <button type="button" class="action" id="gasFromMain" title="${TX("Подставить значение из результата расчёта")}">${ICON.down}<span>${TX("Из расчёта")}</span></button>
        <button type="button" class="action" id="gasToMain" title="${TX("Передать значение шкалы в поле «Концентрация»")}">${ICON.up}<span>${TX("В расчёт")}</span></button>
      </div>
    </section>

  </div>
</div>
<div class="convFoot"><button type="button" class="convInfoBtn" id="gasSources">${ICON.book}<span>${TX("Источники и формулы")}</span></button></div>`;
}

// v98: короткая справка — формулы и откуда взяты данные (кнопка внизу страницы).
const SOURCES_HTML=`
<h3>Формулы</h3>
<div class="hF">V<sub>m</sub> = R·T / P, л/моль</div>
<p>R = 8,314462618 Дж/(моль·К). При 101,325 кПа: 22,414 л/моль при 0 °C, 24,055 л/моль при 20 °C.</p>
<div class="hF">мг/м³ = ppm · M / V<sub>m</sub></div>
<div class="hF">г/м³ = мг/м³ / 1000</div>
<div class="hF">% об. = ppm / 10 000</div>
<div class="hF">ppb = ppm · 1000</div>
<div class="hF">% НКПР = % об. / НКПР · 100</div>
<div class="hF">доля ПДК = мг/м³ / ПДК р.з.</div>
<div class="hF">I = 4 + 16 · (C − C<sub>н</sub>) / (C<sub>в</sub> − C<sub>н</sub>), мА</div>
<h3>Допустимая погрешность</h3>
<div class="hF">Δ = Δ₀ + Δ<sub>T</sub> + Δ<sub>P</sub></div>
<div class="hF">Δ<sub>T</sub> = Δ₀ · k<sub>T</sub> · |t − 20| / 10</div>
<div class="hF">Δ<sub>P</sub> = Δ₀ · k<sub>P</sub> · |P − 101,3| / 3,3</div>
<p>В пределах (20 ± 5) °C и (101,3 ± 4) кПа добавок нет. Складываются по модулю — худший случай. Влажность, вариация и мешающие газы не учтены.</p>
<table class="hpTbl"><tr><th>Прибор</th><th>Δ₀</th><th>k<sub>T</sub></th><th>k<sub>P</sub></th></tr>
<tr><td>АТОМ IR, Advant 2 IR, ЭРИС-210 IR</td><td>±5 % НКПР; сенсор «Т» — ±3 %</td><td>0,2</td><td>нет</td></tr>
<tr><td>Advant 2 EC</td><td>H₂S 10–15 %, H₂ 10 %, O₂ 5 %, прочие 20 %</td><td>0,2</td><td>нет</td></tr></table>
<h3>Источники погрешностей</h3>
<ul class="hSrc">
<li>МИРАКС АТОМ — описание типа, Госреестр СИ <a class="hLink nw" href="${SRC.atom.url}"${LINK_ATTR}>84673-22</a>; методика поверки <span class="nw">МП-357/09-2021</span>; <span class="nw">РУСГ.413216.001 РЭ</span>.</li>
<li>ЭРИС Advant 2 — описание типа, Госреестр СИ <a class="hLink nw" href="${SRC.adv.url}"${LINK_ATTR}>81093-20</a>.</li>
<li>ДГС ЭРИС-210 — описание типа, Госреестр СИ <a class="hLink nw" href="${SRC.dgs.url}"${LINK_ATTR}>61055-15</a>.</li>
<li>Добавки на давление ни в одном из трёх описаний типа нет. Для «Своего паспорта» её можно вписать.</li>
<li>Электрохимические сенсоры: до границы участка — % от этой границы, выше — % от показания.</li>
</ul>
<p>Описания типа — по номеру на сайте ФГИС «Аршин» (fgis.gost.ru) или all-pribors.ru.</p>
<h3>Откуда данные</h3>
<ul class="hSrc">
<li>НКПР — <span class="nw">ГОСТ 31610.20-1-2020</span> <span class="nw">(IEC 60079-20-1)</span>, <span class="nw">ГОСТ Р 51330.19-99</span>.</li>
<li>ПДК рабочей зоны, максимальная разовая — <span class="nw">СанПиН 1.2.3685-21</span>.</li>
<li>Молярная масса — по формуле вещества из стандартных атомных масс ИЮПАК.</li>
<li>Стандартные условия 20 °C и 101,325 кПа — <span class="nw">ГОСТ 2939-63</span>.</li>
<li>Состояние сигнала — <span class="nw">NAMUR NE 43</span>: <span class="nw">3,8…20,5 мА</span> — измерение, <span class="nw">≤ 3,6</span> и <span class="nw">≥ 21 мА</span> — отказ.</li>
</ul>
<h3>Ограничения</h3>
<p>Расчёт для идеального газа, давление абсолютное. Справочные значения — для ориентира: для настройки и проверки газоанализатора берите НКПР и шкалу из паспорта прибора, свидетельства о поверке и проекта.</p>
<p class="helpNote">Считается на телефоне, без интернета.</p>`;
const SOURCES_HTML_EN=`
<h3>Formulas</h3>
<div class="hF">V<sub>m</sub> = R·T / P, L/mol</div>
<p>R = 8.314462618 J/(mol·K). At 101.325 kPa: 22.414 L/mol at 0 °C, 24.055 L/mol at 20 °C.</p>
<div class="hF">mg/m³ = ppm · M / V<sub>m</sub></div>
<div class="hF">g/m³ = mg/m³ / 1000</div>
<div class="hF">% vol = ppm / 10 000</div>
<div class="hF">ppb = ppm · 1000</div>
<div class="hF">% LEL = % vol / LEL · 100</div>
<div class="hF">OEL fraction = mg/m³ / OEL</div>
<div class="hF">I = 4 + 16 · (C − C<sub>lo</sub>) / (C<sub>hi</sub> − C<sub>lo</sub>), mA</div>
<h3>Permissible error</h3>
<div class="hF">Δ = Δ₀ + Δ<sub>T</sub> + Δ<sub>P</sub></div>
<div class="hF">Δ<sub>T</sub> = Δ₀ · k<sub>T</sub> · |t − 20| / 10</div>
<div class="hF">Δ<sub>P</sub> = Δ₀ · k<sub>P</sub> · |P − 101.3| / 3.3</div>
<p>Within (20 ± 5) °C and (101.3 ± 4) kPa nothing is added. Absolute values are summed — the worst case. Humidity, hysteresis and interfering gases are not included.</p>
<table class="hpTbl"><tr><th>Instrument</th><th>Δ₀</th><th>k<sub>T</sub></th><th>k<sub>P</sub></th></tr>
<tr><td>ATOM IR, Advant 2 IR, ERIS-210 IR</td><td>±5 % LEL; “T” sensor — ±3 %</td><td>0.2</td><td>none</td></tr>
<tr><td>Advant 2 EC</td><td>H₂S 10–15 %, H₂ 10 %, O₂ 5 %, others 20 %</td><td>0.2</td><td>none</td></tr></table>
<h3>Error sources</h3>
<ul class="hSrc">
<li>MIRAX ATOM — type description, Russian register <a class="hLink nw" href="${SRC.atom.url}"${LINK_ATTR}>84673-22</a>; verification procedure <span class="nw">МП-357/09-2021</span>; manual <span class="nw">РУСГ.413216.001 РЭ</span>.</li>
<li>ERIS Advant 2 — type description, register <a class="hLink nw" href="${SRC.adv.url}"${LINK_ATTR}>81093-20</a>.</li>
<li>DGS ERIS-210 — type description, register <a class="hLink nw" href="${SRC.dgs.url}"${LINK_ATTR}>61055-15</a>.</li>
<li>None of the three type descriptions gives a pressure addition. For “Own datasheet” you can enter it.</li>
<li>Electrochemical sensors: up to the segment limit — % of that limit, above it — % of reading.</li>
</ul>
<p>Type descriptions can be found by number at fgis.gost.ru or all-pribors.ru.</p>
<h3>Data sources</h3>
<ul class="hSrc">
<li>LEL — <span class="nw">GOST 31610.20-1-2020</span> <span class="nw">(IEC 60079-20-1)</span>, <span class="nw">GOST R 51330.19-99</span>.</li>
<li>OEL — Russian work-area maximum single concentration (ПДК р.з.), <span class="nw">SanPiN 1.2.3685-21</span>.</li>
<li>Molar mass — from the chemical formula with IUPAC standard atomic weights.</li>
<li>Standard conditions 20 °C and 101.325 kPa — <span class="nw">GOST 2939-63</span>.</li>
<li>Signal status — <span class="nw">NAMUR NE 43</span>: <span class="nw">3.8…20.5 mA</span> — measurement, <span class="nw">≤ 3.6</span> and <span class="nw">≥ 21 mA</span> — failure.</li>
</ul>
<h3>Limitations</h3>
<p>Ideal gas, absolute pressure. Reference values are for orientation: to set up and check a gas detector take the LEL and the range from the instrument datasheet, the calibration certificate and the design.</p>
<p class="helpNote">Calculated on the phone, offline.</p>`;

function $(id){return els[id]||(els[id]=root.querySelector("#"+id));}

// ---------------------------------------------------------------- отрисовка
function setInput(id,value){
  const el=$(id);
  if(id!=="gasTag"&&id!=="gasCustomName")value=IN(value);
  if(el&&document.activeElement!==el&&el.value!==value)el.value=value;
}
function renderGas(c){
  $("gasSelect").value=state.gas;
  root.querySelectorAll(".gasQuickBtn").forEach(b=>{
    const on=b.dataset.gas===state.gas;
    b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));
  });
  const parts=[];
  const formula=c.formula?`<b>${subHtml(c.formula)}</b>`:"";
  parts.push(`<span>${formula?formula+" · ":""}M ${Number.isFinite(c.M)?fmt(c.M,6):"—"} ${TX("г/моль")}</span>`);
  parts.push(`<span>${TX("НКПР")} ${c.lel>0?`${fmtLel(c.lel)} ${TX("% об.")}`:(c.g.id==="custom"?"—":TX("не нормируется"))}</span>`);
  if(c.pdk>0)parts.push(`<span>${TX("ПДК р.з.")} ${fmt(c.pdk,4)} ${TX("мг/м³")}</span>`);
  let html=`<div class="gasInfoLine">${parts.join("")}</div>`;
  const notes=[];
  if(c.edited)notes.push(TX("Изменены параметры — используется значение пользователя"));
  if(c.g.pdkNote&&!c.edited)notes.push(TX("ПДК р.з.: {0}",TX(c.g.pdkNote)));
  if(c.g.note)notes.push(TX(c.g.note));
  if(notes.length)html+=`<div class="mini gasInfoNote">${notes.map(esc).join(" · ")}</div>`;
  $("gasInfo").innerHTML=html;
  $("gasValueGas").textContent=c.g.id==="custom"?c.name:`${c.name}${c.formula?` · ${subText(c.formula)}`:""}`;

  const custom=c.g.id==="custom";
  const open=custom||state.params;
  $("gasParams").hidden=!open;
  $("gasParamsToggle").setAttribute("aria-expanded",String(open));
  $("gasParamsToggle").classList.toggle("active",open);
  $("gasParamsToggle").hidden=custom;
  $("gasNameField").hidden=!custom;
  $("gasReset").hidden=custom;
  $("gasParamsNote").textContent=custom
    ?TX("Укажи молярную массу и НКПР (для горючих газов) — значения сохраняются на устройстве.")
    :TX("НКПР берите из паспорта прибора, если он отличается от справочного.");
  if(custom){
    setInput("gasCustomName",state.custom.name||"");
    setInput("gasM",state.custom.M||"");
    setInput("gasLel",state.custom.lel||"");
    setInput("gasPdk",state.custom.pdk||"");
  }else{
    const o=state.overrides[c.g.id]||{};
    setInput("gasM",o.M!=null&&o.M!==""?o.M:String(c.baseM).replace(".",","));
    setInput("gasLel",o.lel!=null&&o.lel!==""?o.lel:(c.g.lel!=null?String(c.g.lel).replace(".",","):""));
    setInput("gasPdk",o.pdk!=null&&o.pdk!==""?o.pdk:(c.g.pdk!=null?String(c.g.pdk).replace(".",","):""));
  }
  $("gasReset").disabled=!c.edited;
}
function renderUnits(c){
  root.querySelectorAll(".gasUnitBtn").forEach(b=>{
    const u=b.dataset.unit,on=u===state.unit,avail=unitAvailable(u,c);
    b.classList.toggle("active",on);
    b.setAttribute("aria-checked",String(on));
    b.classList.toggle("gasOff",!avail);
    b.title=avail?TX(unitById.get(u).title):unitBlockReason(u,c);
  });
  $("gasValueUnit").textContent=uLabel(state.unit);
}
function renderConditions(c){
  setInput("gasT",state.t);
  setInput("gasP",state.p);
  $("gasPUnit").value=state.pUnit;
  const cond=c.cond;
  $("gasVm").textContent=cond.ok?`Vm ${fmt(cond.Vm,5)} ${TX("л/моль")}`:TX("проверь T и P");
  $("gasVm").classList.toggle("gasBad",!cond.ok);
  root.querySelectorAll(".gasPresetBtn").forEach(b=>{
    const p=PRESETS.find(x=>x.id===b.dataset.preset);
    const on=cond.ok&&Math.abs(cond.t-p.t)<1e-9&&Math.abs(cond.pk-p.p)<1e-6;
    b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));
  });
  $("gasResultCond").textContent=cond.ok?`${fmt(cond.t,4)} °C · ${fmt(cond.pRaw,6)} ${pLabel(state.pUnit)}`:"";
}
function currentFraction(c){
  const v=parseNum(state.value);
  if(!Number.isFinite(v))return {v,x:NaN};
  return {v,x:toFraction(v,state.unit,c)};
}
function maScale(){
  const lo=parseNum(state.ma.lo),hi=parseNum(state.ma.hi);
  return {lo,hi,ok:Number.isFinite(lo)&&Number.isFinite(hi)&&hi!==lo};
}
function mAFor(value,s){return 4+16*(value-s.lo)/(s.hi-s.lo);}
function namur(mA){
  if(!Number.isFinite(mA))return {cls:"",text:""};
  if(mA<=3.6)return {cls:"gasBad",text:TX("Сигнал отказа: ≤ 3,6 мА (NAMUR NE 43)")};
  if(mA<3.8)return {cls:"gasBad",text:TX("Ниже диапазона измерения (< 3,8 мА)")};
  if(mA<4)return {cls:"gasWarnText",text:TX("Ниже нуля шкалы — в пределах 3,8–4 мА")};
  if(mA<=20)return {cls:"gasOk",text:TX("В диапазоне шкалы 4–20 мА")};
  if(mA<=20.5)return {cls:"gasWarnText",text:TX("Выше шкалы — в пределах 20–20,5 мА")};
  if(mA<21)return {cls:"gasBad",text:TX("Выше диапазона измерения (> 20,5 мА)")};
  return {cls:"gasBad",text:TX("Сигнал отказа: ≥ 21 мА (NAMUR NE 43)")};
}
function renderResults(c){
  const {v,x}=currentFraction(c);
  const warn=[];
  let html="",danger=false;
  if(!Number.isFinite(v)){
    html=`<div class="gasEmpty">${TX("Введи значение концентрации")}</div>`;
  }else if(!Number.isFinite(x)){
    html=`<div class="gasEmpty">${esc(unitBlockReason(state.unit,c))}</div>`;
  }else{
    if(x<0)warn.push(TX("Отрицательная концентрация — проверь значение."));
    if(x>1)warn.push(TX("Больше 100 % об. — проверь единицы измерения."));
    const rows=UNITS.filter(u=>unitAvailable(u.id,c)).map(u=>{
      const val=fromFraction(x,u.id,c);
      const avail=Number.isFinite(val);
      const src=u.id===state.unit;
      let extra="";
      if(u.id==="lel"&&avail){
        const pct=Math.max(0,Math.min(100,val));
        extra=`<span class="progressTrack gasBar" aria-hidden="true"><span class="progressFill${val>=100?" gasFillBad":""}" style="width:${pct}%"></span></span>`;
        if(val>=100){warn.push(TX("Концентрация на уровне НКПР и выше — взрывоопасная среда."));danger=true;}
      }
      return `<button type="button" class="gasRow${src?" gasSrc":""}${avail?"":" gasOff"}" data-copy-unit="${u.id}" ${avail?"":"disabled"} title="${avail?TX("Нажми, чтобы скопировать"):esc(unitBlockReason(u.id,c))}">
        <span class="gasRowLabel">${esc(TX(u.label))}${src?`<i>${TX("исходное")}</i>`:""}</span>
        <span class="gasRowValue">${avail?fmt(val):"—"}</span>${extra}</button>`;
    });
    if(c.pdk>0&&c.M>0&&c.Vm>0){
      const mg=fromFraction(x,"mg",c),k=mg/c.pdk;
      rows.push(`<button type="button" class="gasRow gasExtra${k>=1?" gasRowBad":""}" data-copy-text="${esc(`${fmt(k,4)} ${TX("ПДК")}`)}" title="${TX("Нажми, чтобы скопировать")}">
        <span class="gasRowLabel">${TX("Доля ПДК р.з.")}<i>${fmt(c.pdk,4)} ${TX("мг/м³")}</i></span><span class="gasRowValue">${fmt(k,4)} ×</span></button>`);
      if(k>=1){warn.push(TX("Превышение ПДК рабочей зоны."));danger=true;}
    }
    // v137: допустимая погрешность — строкой в результате, разбор — в карточке ниже.
    const e=errorFor(c,x);
    if(e.ok){
      const val=`±${errNum(e.total)} ${uLabel(e.m.unit)}`;
      rows.push(`<button type="button" class="gasRow gasExtra gasErrRow" data-copy-text="${esc(`${val} (${rangeText(e,state.unit,c)})`)}" title="${TX("Нажми, чтобы скопировать")}">
        <span class="gasRowLabel">${TX("Погрешность")}<i>${esc(sensorLabel(e.m.sensor))} · ${esc(rangeText(e,state.unit,c))}</i></span><span class="gasRowValue">${esc(val)}</span></button>`);
    }
    const s=maScale();
    if(s.ok&&unitAvailable(state.ma.unit,c)){
      const sv=fromFraction(x,state.ma.unit,c);
      const mA=mAFor(sv,s);
      if(Number.isFinite(mA)){
        rows.push(`<button type="button" class="gasRow gasExtra" data-copy-text="${esc(`${fmtFixed(mA,2)} ${TX("мА")}`)}" title="${TX("Шкала {0}",esc(`${fmt(s.lo)}–${fmt(s.hi)} ${uLabel(state.ma.unit)}`))}">
          <span class="gasRowLabel">${TX("Ток 4–20 мА")}<i>${TX("шкала {0}",esc(`${fmt(s.lo)}–${fmt(s.hi)} ${uLabel(state.ma.unit)}`))}</i></span><span class="gasRowValue">${fmtFixed(mA,2)} ${TX("мА")}</span></button>`);
      }
    }
    html=rows.join("");
  }
  $("gasResults").innerHTML=html;
  const w=$("gasWarn");
  w.hidden=!warn.length;
  w.textContent=warn.join(" ");
  w.classList.toggle("gasWarnDanger",danger);
}
// v137: карточка «Допустимая погрешность».
function renderError(c){
  const id=c.g.id,sensor=activeSensor(id),own=sensor==="own";
  root.querySelectorAll(".gasSensorBtn").forEach(b=>{
    const on=b.dataset.sensor===sensor,fits=sensorFits(b.dataset.sensor,id);
    b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));
    b.classList.toggle("gasOff",!fits);
    b.title=fits?TX(SENSORS.find(x=>x.id===b.dataset.sensor).title):sensorReason(b.dataset.sensor,id);
  });
  $("gasErrOwn").hidden=!own;
  $("gasErrGas").textContent=$("gasValueGas").textContent;
  // В списке — только сенсоры и модели, у которых есть данные по выбранному газу.
  const sel=$("gasErrModel");
  if(sel.dataset.gas!==id){
    sel.innerHTML=SENSORS.filter(x=>sensorFits(x.id,id)).map(x=>`<optgroup label="${esc(TX(x.title))}">${
      x.id==="own"?`<option value="own">${esc(TX("Свой паспорт"))}</option>`:[...new Set(sensorModels(x.id,id).map(m=>m.dev))].map(d=>`<option value="${x.id}:${d}">${esc(TX(DEVICES[d].name))}</option>`).join("")}</optgroup>`).join("");
    sel.dataset.gas=id;
  }
  const e=errorFor(c,currentFraction(c).x);
  if(own){
    const o=state.err.own;
    setInput("gasOwnD",o.d);setInput("gasOwnT",o.kT);setInput("gasOwnP",o.kP);$("gasOwnUnit").value=o.unit;
  }
  sel.value=own?"own":`${sensor}:${e.m.dev}`;
  const vars=own?[]:e.m.variants,vs=$("gasErrVar"),key=vars.map(m=>m.id).join();
  $("gasErrVarField").hidden=vars.length<2;
  if(vs.dataset.key!==key){
    vs.innerHTML=vars.map(m=>`<option value="${m.id}">${esc(TX(m.v))}</option>`).join("");
    vs.dataset.key=key;
  }
  if(!own)vs.value=e.m.id;
  setInput("gasErrT",state.err.t);setInput("gasErrP",state.err.p);$("gasErrPUnit").value=state.pUnit;
  const box=$("gasErrOut");
  if(!e.ok){box.innerHTML=`<div class="gasEmpty">${esc(e.why)}</div>`;return;}
  const u=uLabel(e.m.unit);
  const add=v=>v==null?"?":(v===0?TX("норма"):`+${errNum(v)}`);
  const units=[...new Set([e.m.unit,state.unit])].map(k=>rangeText(e,k,c)).concat(rangeMa(e,c)).filter(Boolean);
  const notes=e.warn;
  box.innerHTML=`<div class="gasErrParts">
    <span><i>${TX("Основная")}</i><b>±${errNum(e.base)}</b></span>
    <span><i>${TX("Температура")}</i><b>${add(e.addT)}</b></span>
    <span><i>${TX("Давление")}</i><b>${add(e.addP)}</b></span>
    <span class="gasErrSum"><i>${TX("Итого")}</i><b>±${errNum(e.total)} ${esc(u)}</b></span>
  </div>
  <div class="gasErrRange"><i>${TX("Прибор вправе показать")}</i><b>${esc(units[0])}</b>${units.length>1?`<span>${units.slice(1).map(esc).join(" · ")}</span>`:""}</div>
  ${notes.length?`<div class="mini gasErrNote">${notes.map(esc).join(" ")}</div>`:""}`;
}
function renderMa(c){
  const ma=state.ma,s=maScale(),unitLabel=uLabel(ma.unit);
  setInput("gasLo",ma.lo);setInput("gasHi",ma.hi);
  root.querySelectorAll(".gasScaleBtn").forEach(b=>{
    const on=b.dataset.scale===ma.unit,avail=unitAvailable(b.dataset.scale,c);
    b.classList.toggle("active",on);b.setAttribute("aria-checked",String(on));
    b.classList.toggle("gasOff",!avail);
    b.title=avail?"":unitBlockReason(b.dataset.scale,c);
  });
  $("gasMaValLabel").textContent=TX("Значение, {0}",unitLabel);
  let mA=parseNum(ma.mA),val=parseNum(ma.val);
  if(s.ok){
    if(ma.last==="val"){mA=Number.isFinite(val)?mAFor(val,s):NaN;setInput("gasMa",Number.isFinite(mA)?fmtPlain(mA,4):"");}
    else{val=Number.isFinite(mA)?s.lo+(mA-4)/16*(s.hi-s.lo):NaN;setInput("gasMaVal",Number.isFinite(val)?fmtPlain(val,5):"");}
  }
  const st=$("gasMaStatus");
  if(!s.ok){st.className="gasMaStatus gasBad";st.textContent=TX("Начало и конец шкалы должны различаться");return;}
  const n=namur(mA);
  let text=n.text;
  if(!unitAvailable(ma.unit,c))text=(text?text+" · ":"")+unitBlockReason(ma.unit,c);
  st.className=`gasMaStatus ${n.cls}`;
  st.textContent=text;
  $("gasToMain").disabled=!Number.isFinite(val);
}
// Число для подстановки в поле ввода: без пробелов-разделителей, с запятой.
function fmtPlain(x,sig){
  if(!Number.isFinite(x))return "";
  const r=Number(x.toPrecision(sig));
  return String(Math.abs(r)<1e-6&&r!==0?r.toExponential():r).replace(".",DEC());
}
function render(){
  if(!root)return;
  const c=context();
  renderGas(c);renderUnits(c);renderConditions(c);renderResults(c);renderError(c);renderMa(c);
}

// ---------------------------------------------------------------- действия
function toast(t){try{window.showToast?.(t);}catch(_){}}
async function copyText(text,label){
  try{
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
    else{
      const ta=document.createElement("textarea");ta.value=text;ta.setAttribute("readonly","");ta.style.position="fixed";ta.style.opacity="0";
      document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();
    }
    toast(label||TX("Скопировано"));
  }catch(_){toast(TX("Не удалось скопировать"));}
}
function summaryText(forTask=false){
  const c=context(),{v,x}=currentFraction(c);
  if(!Number.isFinite(x))return "";
  const head=`${c.name}${c.formula?` (${c.formula})`:""}`;
  const order=[state.unit,...UNITS.map(u=>u.id).filter(id=>id!==state.unit&&id!=="ppb"&&id!=="g")];
  const vals=order.map(id=>{const val=fromFraction(x,id,c);return Number.isFinite(val)?`${plain(fmt(val))} ${uLabel(id)}`:null;}).filter(Boolean);
  const lines=[`${TX("Газоанализ")}${forTask?", ":" — "}${head}`,vals.join(" = ")];
  const extra=[];
  if(c.pdk>0&&c.M>0&&c.Vm>0)extra.push(`${plain(fmt(fromFraction(x,"mg",c)/c.pdk,4))} ${TX("ПДК р.з.")} (${plain(fmt(c.pdk,4))} ${TX("мг/м³")})`);
  const s=maScale();
  if(s.ok&&unitAvailable(state.ma.unit,c)){
    const mA=mAFor(fromFraction(x,state.ma.unit,c),s);
    if(Number.isFinite(mA))extra.push(`${plain(fmtFixed(mA,2))} ${TX("мА")} (${TX("шкала {0}",`${plain(fmt(s.lo))}–${plain(fmt(s.hi))} ${uLabel(state.ma.unit)}`)})`);
  }
  if(extra.length)lines.push(extra.join("; "));
  const e=errorFor(c,x);   // v137
  if(e.ok)lines.push(plain(`${TX("Допустимая погрешность")}: ±${errNum(e.total)} ${uLabel(e.m.unit)} (${rangeText(e,state.unit,c)}) — ${sensorLabel(e.m.sensor)}, ${e.m.name}; ${TX("на месте {0} °C, {1} кПа",fmt(e.t,4),fmt(e.pk,5))}${e.partial?`; ${TX("без поправки на условия")}`:""}`));
  const cond=c.cond;
  const cParts=[`${plain(fmt(cond.t,4))} °C`,`${plain(fmt(cond.pRaw,6))} ${pLabel(state.pUnit)}`,`Vm ${plain(fmt(cond.Vm,5))} ${TX("л/моль")}`];
  if(c.lel>0)cParts.push(`${TX("НКПР")} ${plain(fmtLel(c.lel))} ${TX("% об.")}`);
  if(Number.isFinite(c.M))cParts.push(`M ${plain(fmt(c.M,6))} ${TX("г/моль")}`);
  lines.push(TX("Условия: {0}",cParts.join(", ")));
  return lines.join("\n");
}
// v97: подсказки тегов под полем (общий компонент из app.js) вместо <datalist>.
let tagPicker=null;
function refreshTagList(){
  const input=root&&root.querySelector("#gasTag");if(!input)return;
  const app=window.TagListApp;
  if(!tagPicker&&app?.attachTagPicker)tagPicker=app.attachTagPicker(input);
  tagPicker?.refresh();
}
function saveToTask(){
  const tag=String($("gasTag").value||"").trim();
  if(!tag){toast(TX("Укажите тэг — результат запишется в его задание"));$("gasTag").focus();return;}
  const text=summaryText(true);
  if(!text){toast(TX("Нет результата для записи"));return;}
  const app=window.TagListApp;
  if(!app?.addResultToTag){toast(TX("Список тэгов недоступен"));return;}
  const r=app.addResultToTag(tag,text);
  if(!r.ok){toast(r.message||TX("Не удалось записать"));return;}
  toast(r.created?TX("Создан тэг {0} на странице «{1}», результат — в задании",r.tag,r.page):TX("Записано в задание {0}",r.tag));
  refreshTagList();
}
async function shareSummary(){
  const text=summaryText();
  if(!text){toast(TX("Нет результата для отправки"));return;}
  try{
    if(typeof navigator.share==="function"){await navigator.share({title:TX("Газоанализ"),text});toast(TX("Результат передан"));return;}
  }catch(e){if(e?.name==="AbortError")return;}
  await copyText(text,TX("Результат скопирован"));
}
function selectGas(id){
  if(!gasById.has(id))return;
  state.gas=id;
  const c=context();
  // Если выбранная единица недоступна для нового газа — переходим на ppm.
  if(!unitAvailable(state.unit,c))state.unit="ppm";
  persist();render();
}
function setOverride(field,value){
  const c=gasParams();
  if(c.g.id==="custom"){state.custom[field]=value;}
  else{
    const o={...(state.overrides[c.g.id]||{})};
    const base=field==="M"?c.baseM:(field==="lel"?c.g.lel:c.g.pdk);
    const num=parseNum(value);
    if(value.trim()===""&&base==null)delete o[field];
    else if(Number.isFinite(num)&&base!=null&&Math.abs(num-base)<1e-9)delete o[field];
    else o[field]=value;
    if(Object.keys(o).length)state.overrides[c.g.id]=o;else delete state.overrides[c.g.id];
  }
  persist();
}

// v134: строка «Тэг — вещество» — выпадает по касанию, сворачивается повторным касанием
// или прокруткой вниз. Если таблица не помещается на экран (крупный шрифт, альбомный вид),
// прокрутка сначала даёт дочитать её до конца и только потом сворачивает.
const TAGS_SCROLL_PX=24;
let tagsScrollBase=0;
function setTagsOpen(on){
  const box=root&&root.querySelector("#gasTags");
  if(!box)return;
  box.classList.toggle("open",on);
  $("gasTagsToggle").setAttribute("aria-expanded",String(on));
  window.removeEventListener("scroll",onTagsScroll);
  if(on){tagsScrollBase=window.scrollY;window.addEventListener("scroll",onTagsScroll,{passive:true});}
}
function onTagsScroll(){
  const y=window.scrollY;
  if(y<tagsScrollBase){tagsScrollBase=Math.max(0,y);return;}
  if(y-tagsScrollBase<TAGS_SCROLL_PX)return;
  if($("gasTags").getBoundingClientRect().bottom>window.innerHeight)return;
  setTagsOpen(false);
}

// На iPhone в цифровой клавиатуре нет минуса — знак меняется кнопкой.
function flipSign(v){
  const t=String(v||"").trim();
  return t.startsWith("-")||t.startsWith("−")?t.replace(/^[-−]\s*/,""):`-${t||"0"}`;
}
function bind(){
  root.addEventListener("click",e=>{
    const t=e.target.closest("button");
    if(!t||!root.contains(t)||t.disabled)return;
    if(t.dataset.gas){selectGas(t.dataset.gas);return;}
    if(t.dataset.unit){
      const c=context();
      if(!unitAvailable(t.dataset.unit,c)){toast(unitBlockReason(t.dataset.unit,c));return;}
      state.unit=t.dataset.unit;persist();render();return;
    }
    if(t.dataset.preset){
      const p=PRESETS.find(x=>x.id===t.dataset.preset);
      state.t=String(p.t);
      state.p=fmtPlain(p.p/P_UNITS[state.pUnit].k,6);
      persist();render();return;
    }
    if(t.dataset.sensor){
      if(!sensorFits(t.dataset.sensor,state.gas)){toast(sensorReason(t.dataset.sensor,state.gas));return;}
      state.err.sensor=t.dataset.sensor;persist();render();return;
    }
    if(t.dataset.scale){
      const c=context(),u=t.dataset.scale;
      if(!unitAvailable(u,c)){toast(unitBlockReason(u,c));return;}
      state.ma.unit=u;
      if(u==="lel"){state.ma.lo="0";state.ma.hi="100";}
      persist();render();return;
    }
    if(t.dataset.copyUnit){
      const c=context(),{x}=currentFraction(c);
      const val=fromFraction(x,t.dataset.copyUnit,c);
      if(Number.isFinite(val)){const s=`${plain(fmt(val))} ${uLabel(t.dataset.copyUnit)}`;copyText(s,TX("Скопировано: {0}",s));}
      return;
    }
    if(t.dataset.copyText){copyText(plain(t.dataset.copyText),TX("Скопировано: {0}",plain(t.dataset.copyText)));return;}
    switch(t.id){
      case "gasTagsToggle":setTagsOpen(!$("gasTags").classList.contains("open"));break;
      case "gasParamsToggle":state.params=!state.params;persist();render();
        if(state.params)setTimeout(()=>$("gasLel")?.focus({preventScroll:false}),30);break;
      case "gasReset":delete state.overrides[state.gas];persist();
        ["gasM","gasLel","gasPdk"].forEach(id=>{$(id).value="";});render();toast(TX("Восстановлены справочные значения"));break;
      case "gasTSign":state.t=flipSign(state.t);$("gasT").value=IN(state.t);persist();render();break;
      case "gasErrTSign":state.err.t=flipSign(state.err.t);$("gasErrT").value=IN(state.err.t);persist();render();break;
      case "gasClear":state.value="";$("gasValue").value="";persist();render();$("gasValue").focus();break;
      case "gasCopy":{const s=summaryText();if(s)copyText(s,TX("Результат скопирован"));else toast(TX("Нет результата для копирования"));break;}
      case "gasShare":shareSummary();break;
      case "gasTask":saveToTask();break;
      case "gasErrInfo":window.TagListApp?.openInfo?.(TX("Откуда эта погрешность"),errorInfoHtml());break;
      case "gasSources":window.TagListApp?.openInfo?.(TX("Источники и формулы"),isEn()?SOURCES_HTML_EN:SOURCES_HTML);break;
      case "gasFromMain":{
        const c=context(),{x}=currentFraction(c);
        const val=fromFraction(x,state.ma.unit,c);
        if(!Number.isFinite(val)){toast(TX("В расчёте нет значения для этой шкалы"));break;}
        state.ma.val=fmtPlain(val,5);state.ma.last="val";$("gasMaVal").value=state.ma.val;persist();render();break;
      }
      case "gasToMain":{
        const val=parseNum($("gasMaVal").value);
        if(!Number.isFinite(val))break;
        state.unit=state.ma.unit;state.value=fmtPlain(val,5);$("gasValue").value=state.value;persist();render();
        const card=root.querySelector(".gasInputCard");
        try{card.scrollIntoView({block:"center",behavior:"smooth"});}catch(_){}
        card.classList.remove("gasFlash");void card.offsetWidth;card.classList.add("gasFlash");
        break;
      }
    }
  });
  root.addEventListener("input",e=>{
    const t=e.target,v=t.value;
    switch(t.id){
      case "gasValue":state.value=v;break;
      case "gasT":state.t=v;break;
      case "gasP":state.p=v;break;
      case "gasErrT":state.err.t=v;break;
      case "gasErrP":state.err.p=v;break;
      case "gasOwnD":state.err.own.d=v;break;
      case "gasOwnT":state.err.own.kT=v;break;
      case "gasOwnP":state.err.own.kP=v;break;
      case "gasCustomName":state.custom.name=v;break;
      case "gasM":setOverride("M",v);break;
      case "gasLel":setOverride("lel",v);break;
      case "gasPdk":setOverride("pdk",v);break;
      case "gasLo":state.ma.lo=v;break;
      case "gasHi":state.ma.hi=v;break;
      case "gasMa":state.ma.mA=v;state.ma.last="mA";break;
      case "gasMaVal":state.ma.val=v;state.ma.last="val";break;
      case "gasTag":state.tag=v;persist();return;
      default:return;
    }
    persist();render();
  });
  root.addEventListener("change",e=>{
    const t=e.target;
    if(t.id==="gasSelect"){selectGas(t.value);t.blur();}
    else if(t.id==="gasErrModel"){
      const [s,dev]=t.value.split(":");
      if(dev){
        // Вариант («Т» или без) при смене прибора сохраняем, если он у нового прибора есть.
        const v=errModel(state.gas).v,list=sensorModels(s,state.gas).filter(x=>x.dev===dev);
        state.err.model[s]=(list.find(x=>x.v===v)||list[0]).id;
      }
      state.err.sensor=s;
      persist();render();t.blur();
    }
    else if(t.id==="gasErrVar"){state.err.model[activeSensor(state.gas)]=t.value;persist();render();t.blur();}
    else if(t.id==="gasOwnUnit"){state.err.own.unit=t.value;persist();render();}
    else if(t.id==="gasPUnit"||t.id==="gasErrPUnit"){
      // Давление пересчитывается в новую единицу — физическое значение сохраняется.
      // v137: единица общая для «Условий пересчёта» и «На месте».
      const k0=P_UNITS[state.pUnit].k,k1=P_UNITS[t.value].k;
      const conv=v=>{const n=parseNum(v);return Number.isFinite(n)?fmtPlain(n*k0/k1,6):v;};
      state.p=conv(state.p);state.err.p=conv(state.err.p);
      state.pUnit=t.value;
      persist();render();
    }
  });
  // Enter в любом поле прячет клавиатуру — результат уже посчитан.
  root.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("input")){e.preventDefault();e.target.blur();}});
}

let boundRoot=null;
function mount(container,opts={}){
  if(typeof opts.getTags==="function")getTags=opts.getTags;
  // v100: раздел уже размечен — обновление делает onShow() сразу после mount().
  if(root&&root===container&&root.firstElementChild)return;
  root=container;build();
}
function build(){
  setTagsOpen(false);
  els={};tagPicker=null;
  root.innerHTML=template();
  if(boundRoot!==root){bind();boundRoot=root;}
  setInput("gasTag",state.tag||"");refreshTagList();
  setInput("gasValue",state.value);
  if(state.ma.last==="val")setInput("gasMaVal",state.ma.val);else setInput("gasMa",state.ma.mA);
  render();
}

// v107: смена языка — раздел размечается заново на новом языке (состояние и ввод сохраняются).
window.addEventListener("tl-langchange",()=>{if(root&&root.firstElementChild){flush();build();}});

// v100: приложение свернули сразу после ввода — значение не теряется.
window.addEventListener("pagehide",flush);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flush();});

window.TagListGas={
  version:"100",
  mount,
  onShow(){refreshTagList();render();},
  onHide(){flush();setTagsOpen(false);},
  // Для тестов и отладки.
  _api:{molarMass,parseNum,fmt,toFraction,fromFraction,namur,errorFor,context,GASES,summaryText,get state(){return state;}}
};
})();
