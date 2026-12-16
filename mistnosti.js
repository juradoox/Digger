// Pozvánky patří do šifrovaného profilu. Server zprostředkuje pouze spojení.
window.TerenRooms=(()=>{
  "use strict";
  function normalize(value){
    const code=typeof value==="string"?value.toUpperCase().replace(/[\s-]/g,""):"";
    return /^[A-HJ-NP-Z2-9]{12}$/.test(code)?code:"";
  }
  function randomCode(){
    const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>alphabet[n&31]).join("");
  }

  // Během výpadku signalizace zůstávají existující WebRTC kanály otevřené.
  function listen(room,onSignal,onError,notify){
    const id=room.host?room.hostId:"teren-g-"+randomCode();
    const token=randomCode();
    let closed=false,retry,heartbeat,timeout,delay=1500;
    function stopTimers(){
      clearTimeout(retry);clearTimeout(timeout);clearInterval(heartbeat);
    }
    room.stopSignal=()=>{
      closed=true;stopTimers();room.ws?.close();
    };
    function offline(){
      stopTimers();
      if(closed)return;
      if(!room.ready){
        onError("Služba pro propojení hráčů není dostupná. Zkus to znovu.");
        return;
      }
      if(!room.host)return;
      if(!room.reconnecting)notify("Obnovuji připojení pro nové hráče…",true);
      room.reconnecting=true;
      retry=setTimeout(connect,delay);
      delay=Math.min(delay*2,30000);
    }
    function connect(){
      if(closed)return;
      let ws;
      try{
        ws=new WebSocket("wss://0.peerjs.com/peerjs?key=peerjs&id="+id+"&token="+token+"&version=1.5.5");
      }catch{offline();return;}
      room.ws=ws;
      timeout=setTimeout(()=>ws.close(),15000);
      ws.onclose=offline;
      ws.onmessage=e=>{
        if(closed||room.ws!==ws)return;
        let msg;
        try{msg=JSON.parse(e.data);}catch{return;}
        if(msg.type==="OPEN"){
          clearTimeout(timeout);
          heartbeat=setInterval(()=>{
            if(ws.readyState===1)ws.send(JSON.stringify({type:"HEARTBEAT"}));
          },4800);
          delay=1500;
          if(room.reconnecting){
            room.reconnecting=false;
            notify("Připojení je obnovené. Kód místnosti zůstává stejný.");
            return;
          }
        }
        if(room.reconnecting&&["ID-TAKEN","ERROR","INVALID-KEY"].includes(msg.type)){
          ws.close();return;
        }
        onSignal(room,msg).catch(()=>{
          if(!closed&&!room.ready)onError("Připojení se nezdařilo.");
        });
      };
    }
    connect();
  }
  return {normalize,randomCode,listen};
})();
