const express=require("express"),http=require("http"),{Server}=require("socket.io"),crypto=require("crypto");
const app=express(),server=http.createServer(app),io=new Server(server);
app.use(express.static("public"));app.get("/health",(_,res)=>res.json({ok:true,service:"cagla-okey-101"}));
const rooms=new Map(),COLORS=["red","blue","black","yellow"];
const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function deck(){let a=[],id=1;for(let k=0;k<2;k++)for(let c of COLORS)for(let n=1;n<=13;n++)a.push({id:id++,color:c,n});a.push({id:id++,color:"joker",n:0},{id:id++,color:"joker",n:0});return shuffle(a)}
const code=()=>crypto.randomBytes(3).toString("hex").toUpperCase();
const roomOf=id=>[...rooms.values()].find(r=>r.players.some(p=>p.id===id));
const who=(r,id)=>r.players.find(p=>p.id===id);
function points(t){return t.n||0}
function meldValue(ts){return ts.reduce((s,t)=>s+(t.n||0),0)}
function validMeld(ts){
 if(ts.length<3||ts.length>13)return false;
 const real=ts.filter(t=>t.color!=="joker"),j=ts.length-real.length;if(!real.length)return false;
 if(real.every(t=>t.n===real[0].n)&&new Set(real.map(t=>t.color)).size===real.length&&ts.length<=4)return true;
 if(real.every(t=>t.color===real[0].color)&&new Set(real.map(t=>t.n)).size===real.length){
   for(let start=1;start<=14-ts.length;start++){let seq=Array.from({length:ts.length},(_,i)=>start+i);if(real.every(t=>seq.includes(t.n))&&seq.length-real.length===j)return true}
 }
 return false;
}
function pub(r){return {code:r.code,host:r.host,started:r.started,turn:r.turn,stock:r.deck.length,discard:r.discard.at(-1)||null,
 players:r.players.map(p=>({id:p.id,name:p.name,bot:p.bot,online:p.online,opened:p.opened,double:p.double,handCount:p.hand.length,melds:p.melds})),
 message:r.message,round:r.round,finished:r.finished,indicator:r.indicator}}
function emit(r){io.to(r.code).emit("state",pub(r));for(let p of r.players)if(!p.bot&&p.online)io.to(p.id).emit("hand",p.hand)}
function create(s,name,bots){let c=code();while(rooms.has(c))c=code();let r={code:c,host:s.id,players:[{id:s.id,name:name||"Oyuncu",hand:[],opened:false,double:false,melds:[],bot:false,online:true}],allowBots:!!bots,started:false,turn:0,deck:[],discard:[],message:"Masa hazır. Arkadaşlarını davet et.",round:1,finished:null,indicator:null};rooms.set(c,r);s.join(c);s.emit("joined",{code:c,playerId:s.id});emit(r)}
function deal(r){r.deck=deck();r.discard=[];r.indicator=r.deck.pop();r.players.forEach((p,i)=>{p.hand=r.deck.splice(0,i===0?22:21);p.opened=false;p.double=false;p.melds=[];p.drew=i===0});r.turn=0;r.started=true;r.finished=null;r.message="Dağıtım tamamlandı. İlk oyuncu 22 taşıyla başlayabilir; taş çekmeden bir taş atsın."}
function botPlay(r){let guard=0;while(r.started&&r.players[r.turn]?.bot&&guard++<4){let p=r.players[r.turn];let take=r.discard.length&&Math.random()<.35?r.discard.pop():r.deck.pop();if(take)p.hand.push(take);p.drew=true;
 // simple bot groups: search triples and runs, open if total reaches 101
 let groups=[],used=new Set(),tiles=p.hand;
 for(let c of COLORS)for(let n=1;n<=11;n++){let g=[1,2,3].map(x=>tiles.find(t=>t.color===c&&t.n===n+x-1&&!used.has(t.id)));if(g.every(Boolean)){g.forEach(t=>used.add(t.id));groups.push(g)}}
 for(let n=1;n<=13;n++){let g=COLORS.map(c=>tiles.find(t=>t.color===c&&t.n===n&&!used.has(t.id))).filter(Boolean);if(g.length>=3){g=g.slice(0,4);g.forEach(t=>used.add(t.id));groups.push(g)}}
 let total=groups.reduce((s,g)=>s+meldValue(g),0);if(!p.opened&&total>=101){p.opened=true;p.melds.push(...groups);p.hand=p.hand.filter(t=>!used.has(t.id))}
 else if(p.opened&&groups.length){p.melds.push(...groups);p.hand=p.hand.filter(t=>!used.has(t.id))}
 if(p.hand.length){let ix=p.hand.findIndex(t=>t.id===p.hand.reduce((a,b)=>(b.n||0)<(a.n||0)?b:a).id);r.discard.push(p.hand.splice(ix,1)[0])}
 if(!p.hand.length){r.started=false;r.finished={winner:p.name};r.message=p.name+" eli bitirdi!";break}p.drew=false;r.turn=(r.turn+1)%4;
 }}
function advance(r){r.turn=(r.turn+1)%4;botPlay(r);emit(r)}
io.on("connection",s=>{
 s.on("createRoom",x=>create(s,x?.name,x?.allowBots));
 s.on("joinRoom",x=>{let r=rooms.get(String(x?.code||"").toUpperCase());if(!r)return s.emit("errorMsg","Bu oda kodu bulunamadı.");if(r.started||r.players.length>=4)return s.emit("errorMsg","Oda dolu veya oyun başlamış.");r.players.push({id:s.id,name:x.name||"Oyuncu",hand:[],opened:false,double:false,melds:[],bot:false,online:true});s.join(r.code);s.emit("joined",{code:r.code,playerId:s.id});r.message=(x.name||"Oyuncu")+" masaya katıldı.";emit(r)});
 s.on("addBots",()=>{let r=roomOf(s.id);if(!r||r.host!==s.id||r.started||!r.allowBots)return;while(r.players.length<4)r.players.push({id:"bot-"+crypto.randomUUID(),name:["Ece","Mert","Deniz"][r.players.length-1]||"Bot",hand:[],opened:false,double:false,melds:[],bot:true,online:true});r.message="Botlar yerlerini aldı.";emit(r)});
 s.on("startGame",()=>{let r=roomOf(s.id);if(!r||r.host!==s.id)return;if(r.players.length!==4){r.message="Başlamak için dört koltuk dolmalı.";emit(r);return}deal(r);emit(r)});
 s.on("draw",x=>{let r=roomOf(s.id);if(!r||!r.started||r.players[r.turn].id!==s.id)return s.emit("errorMsg","Şu an sıra sende değil.");let p=who(r,s.id);if(p.drew)return s.emit("errorMsg","Bu tur zaten taş çektin.");let t=x?.from==="discard"?r.discard.pop():r.deck.pop();if(!t)return s.emit("errorMsg","Çekilecek taş kalmadı.");p.hand.push(t);p.drew=true;r.message=p.name+(x.from==="discard"?" yerdeki taşı aldı.":" kapalı desteden taş çekti.");emit(r)});
 s.on("openMeld",x=>{let r=roomOf(s.id);if(!r||!r.started||r.players[r.turn].id!==s.id)return;let p=who(r,s.id);if(!p.drew)return s.emit("errorMsg","Önce taş çekmelisin.");let groups=(x.groups||[x.ids||[]]).map(ids=>{let set=new Set(ids);return p.hand.filter(t=>set.has(t.id))});if(groups.some(g=>!validMeld(g)))return s.emit("errorMsg","Geçersiz per seçtin.");let total=groups.reduce((a,g)=>a+meldValue(g),0);if(!p.opened&&total<101)return s.emit("errorMsg","Açmak için perlerinin toplamı en az 101 olmalı.");let all=new Set(groups.flat().map(t=>t.id));if(all.size!==groups.flat().length)return s.emit("errorMsg","Bir taşı iki kere kullanamazsın.");p.opened=true;p.melds.push(...groups);p.hand=p.hand.filter(t=>!all.has(t.id));r.message=p.name+" "+total+" puanla açtı.";emit(r)});
 s.on("openDouble",()=>{let r=roomOf(s.id);if(!r||!r.started||r.players[r.turn].id!==s.id)return;let p=who(r,s.id);if(!p.drew)return s.emit("errorMsg","Önce taş çekmelisin.");let pairs=[];let a=[...p.hand];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(a[i].color===a[j].color&&a[i].n===a[j].n){pairs.push([a[i],a[j]]);a.splice(j,1);break}if(pairs.length<5)return s.emit("errorMsg","Çift açmak için en az 5 çift gerekir.");let used=new Set(pairs.flat().map(t=>t.id));p.double=true;p.opened=true;p.hand=p.hand.filter(t=>!used.has(t.id));r.message=p.name+" çift açtı.";emit(r)});
 s.on("discard",x=>{let r=roomOf(s.id);if(!r||!r.started||r.players[r.turn].id!==s.id)return;let p=who(r,s.id);if(!p.drew)return s.emit("errorMsg","Önce taş çekmelisin.");let i=p.hand.findIndex(t=>t.id===x.id);if(i<0)return;let t=p.hand.splice(i,1)[0];r.discard.push(t);p.drew=false;if(!p.hand.length){r.started=false;r.finished={winner:p.name};r.message=p.name+" eli bitirdi! Tebrikler!";emit(r);return}r.message=p.name+" taş attı.";advance(r)});
 s.on("disconnect",()=>{let r=roomOf(s.id);if(r){let p=who(r,s.id);p.online=false;r.message=p.name+" bağlantıyı kaybetti.";emit(r)}});
});
const PORT=process.env.PORT||3000;server.listen(PORT,()=>console.log("Çağla Okey Club 101 listening on "+PORT));
