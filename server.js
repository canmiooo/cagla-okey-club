const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static("public"));
app.get("/health", (_,res)=>res.json({ok:true, service:"cagla-okey-club"}));

const rooms = new Map();
const COLORS = ["red","blue","black","yellow"];
const makeDeck = () => {
  const d=[]; let id=0;
  for(let copy=0;copy<2;copy++) for(const color of COLORS) for(let n=1;n<=13;n++) d.push({id:id++,color,n});
  d.push({id:id++,color:"joker",n:0},{id:id++,color:"joker",n:0});
  for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]];}
  return d;
};
const code = () => crypto.randomBytes(3).toString("hex").toUpperCase();
function publicRoom(r){
  return {code:r.code,players:r.players.map(p=>({id:p.id,name:p.name,bot:p.bot,online:p.online})),
    started:r.started,turn:r.turn,stock:r.deck.length,discard:r.discard.slice(-1)[0]||null,
    hands:r.players.map((p,i)=>({id:p.id,count:p.hand.length,opened:p.opened})),
    melds:r.players.map(p=>p.melds),message:r.message,host:r.host};
}
function emit(r){io.to(r.code).emit("state",publicRoom(r));for(const p of r.players)if(!p.bot&&p.online)io.to(p.id).emit("hand",p.hand);}
function player(r,id){return r.players.find(p=>p.id===id);}
function current(r,id){return r.players[r.turn]?.id===id;}
function createRoom(socket,name,allowBots){
  let c=code();while(rooms.has(c))c=code();
  const r={code:c,host:socket.id,players:[{id:socket.id,name:name||"Oyuncu",hand:[],opened:false,melds:[],bot:false,online:true}],
    allowBots:!!allowBots,started:false,turn:0,deck:[],discard:[],message:"Oda oluşturuldu. Arkadaşlarını davet et."};
  rooms.set(c,r);socket.join(c);socket.emit("joined",{code:c,playerId:socket.id});emit(r);return r;
}
function deal(r){
  r.deck=makeDeck();r.discard=[];r.players.forEach((p,i)=>{p.hand=r.deck.splice(0,i===0?22:21);p.opened=false;p.melds=[];});
  r.turn=0;r.started=true;r.message="Oyun başladı. İlk oyuncu taş çekebilir.";
}
function validMeld(ts){
  if(ts.length<3||ts.length>13)return false;
  const real=ts.filter(t=>t.n),j=ts.length-real.length;
  if(real.length&&real.every(t=>t.n===real[0].n)&&new Set(real.map(t=>t.color)).size===real.length&&ts.length<=4)return true;
  if(real.length&&real.every(t=>t.color===real[0].color)&&new Set(real.map(t=>t.n)).size===real.length){
    const nums=real.map(t=>t.n).sort((a,b)=>a-b);
    for(let start=1;start<=14-ts.length;start++){const seq=Array.from({length:ts.length},(_,i)=>start+i);if(nums.every(n=>seq.includes(n))&&seq.length-nums.length===j)return true;}
  }
  return false;
}
function botTurn(r){
  let guard=0;
  while(r.started&&r.players[r.turn]?.bot&&guard++<4){
    const p=r.players[r.turn];
    if(r.deck.length)p.hand.push(r.deck.pop());
    // Basic bot behaviour: seek an obvious 3-tile run or same-number group.
    let meld=null;
    for(const color of COLORS){for(let n=1;n<=11;n++){const a=[1,2,3].map(x=>p.hand.find(t=>t.color===color&&t.n===n+x-1));if(a.every(Boolean)){meld=a;break;}}if(meld)break;}
    if(!meld)for(let n=1;n<=13;n++){const a=COLORS.map(c=>p.hand.find(t=>t.color===c&&t.n===n)).filter(Boolean);if(a.length>=3){meld=a.slice(0,4);break;}}
    if(meld&&(!p.opened||meld.reduce((s,t)=>s+t.n,0)>=101)){p.opened=true;const ids=new Set(meld.map(t=>t.id));p.melds.push(meld);p.hand=p.hand.filter(t=>!ids.has(t.id));}
    if(p.hand.length){let ix=p.hand.reduce((best,t,i)=>((t.n||0)<(p.hand[best].n||0)?i:best),0);r.discard.push(p.hand.splice(ix,1)[0]);}
    r.turn=(r.turn+1)%4;
  }
}
function advance(r){r.turn=(r.turn+1)%r.players.length;botTurn(r);emit(r);}
io.on("connection",socket=>{
  socket.on("createRoom",({name,allowBots})=>createRoom(socket,name,allowBots));
  socket.on("joinRoom",({code:raw,name})=>{
    const r=rooms.get(String(raw||"").toUpperCase());if(!r)return socket.emit("errorMsg","Bu oda kodu bulunamadı.");
    if(r.started)return socket.emit("errorMsg","Oyun başlamış; yeni oyuncu alınmıyor.");
    if(r.players.length>=4)return socket.emit("errorMsg","Oda dolu.");
    r.players.push({id:socket.id,name:name||"Oyuncu",hand:[],opened:false,melds:[],bot:false,online:true});socket.join(r.code);
    socket.emit("joined",{code:r.code,playerId:socket.id});r.message=(name||"Bir oyuncu")+" odaya katıldı.";emit(r);
  });
  socket.on("addBots",()=>{
    const r=[...rooms.values()].find(x=>x.host===socket.id);if(!r||r.started||!r.allowBots)return;
    while(r.players.length<4)r.players.push({id:"bot-"+crypto.randomUUID(),name:["Mert Bot","Ece Bot","Deniz Bot"][r.players.length-1]||"Bot",hand:[],opened:false,melds:[],bot:true,online:true});
    r.message="Botlar masaya katıldı.";emit(r);
  });
  socket.on("startGame",()=>{
    const r=[...rooms.values()].find(x=>x.host===socket.id);if(!r)return;
    if(r.players.length<4){r.message="Başlamak için dört koltuk dolmalı. Botlara izin verdiysen bot ekleyebilirsin.";emit(r);return;}
    deal(r);emit(r);
  });
  socket.on("draw",({from})=>{
    const r=[...rooms.values()].find(x=>x.players.some(p=>p.id===socket.id));if(!r||!r.started||!current(r,socket.id))return;
    const p=player(r,socket.id);if(p.drew)return;
    const t=from==="discard"?r.discard.pop():r.deck.pop();if(!t)return;
    p.hand.push(t);p.drew=true;r.message=p.name+" taş çekti.";emit(r);
  });
  socket.on("openMeld",({ids})=>{
    const r=[...rooms.values()].find(x=>x.players.some(p=>p.id===socket.id));if(!r||!r.started||!current(r,socket.id))return;
    const p=player(r,socket.id);if(!p.drew)return;
    const set=new Set(ids||[]),ts=p.hand.filter(t=>set.has(t.id));if(ts.length!==set.size||!validMeld(ts))return socket.emit("errorMsg","Seçilen taşlar geçerli bir per değil.");
    const score=ts.reduce((s,t)=>s+t.n,0);if(!p.opened&&score<101)return socket.emit("errorMsg","İlk açılış için seçilen per en az 101 olmalı.");
    p.opened=true;p.melds.push(ts);p.hand=p.hand.filter(t=>!set.has(t.id));r.message=p.name+" per açtı ("+score+").";emit(r);
  });
  socket.on("discard",({id})=>{
    const r=[...rooms.values()].find(x=>x.players.some(p=>p.id===socket.id));if(!r||!r.started||!current(r,socket.id))return;
    const p=player(r,socket.id);if(!p.drew)return;
    const ix=p.hand.findIndex(t=>t.id===id);if(ix<0)return;
    r.discard.push(p.hand.splice(ix,1)[0]);p.drew=false;p.drew= false;p.drew=undefined;r.message=p.name+" taş attı.";
    if(p.hand.length===0){r.message=p.name+" eli bitirdi!";r.started=false;emit(r);return;}
    advance(r);
  });
  socket.on("disconnect",()=>{
    for(const r of rooms.values()){const p=player(r,socket.id);if(p){p.online=false;r.message=p.name+" bağlantıyı kaybetti.";emit(r);}}
  });
});
const PORT=process.env.PORT||3000;server.listen(PORT,()=>console.log("Çağla Okey Club listening on "+PORT));
