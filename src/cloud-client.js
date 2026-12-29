let scheduledBrief=null;
async function requestPrivate(path,options={}){
 const response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options});
 if(!response.ok||!response.headers.get('Content-Type')?.includes('application/json'))throw Error(response.status===401||response.status===403?'Owner access required. Sign in again.':'Private cloud connection unavailable');
 return await response.json()
}
const cloudRpc=async(name,...args)=>{
 if(name==='getMillieSnapshot')return requestPrivate('/api/snapshot?known='+encodeURIComponent(args[0]));
 if(name==='saveMillieSnapshot')return requestPrivate('/api/snapshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expected:args[0],raw:args[1],req:args[2]})});
 throw Error('Unsupported cloud call')
};
async function refreshScheduledBrief(){
 if(!cloudReady||document.hidden)return;
 try{scheduledBrief=await requestPrivate('/api/daily-brief');updateScheduledBriefLabel()}catch{}
}
function updateScheduledBriefLabel(){
 const e=$('#millieScheduledBrief');if(!e)return;
 if(!scheduledBrief){e.textContent='Daily server review runs at 8:00 AM India time after you save records.';return}
 const b=scheduledBrief.summary||{};
 let message='Server Review: '+dateLabel(scheduledBrief.day);
 if(scheduledBrief.revision!==cloudRevision)message+=' · new changes are reflected in live insights';
 if(b.budgetUsedPct>=100)message+=' · budget limit reached';else if(b.budgetUsedPct>=80)message+=' · budget warning';
 if(b.overdueBills)message+=' · '+b.overdueBills+' overdue bills';
 if(b.upcomingBills)message+=' · '+b.upcomingBills+' due in 7 days';
 e.textContent=message
}
function accessSignOut(){
 if(saving||cloudPending){toast('Save or download pending changes before signing out.');return}
 $('#shell').inert=true;$('#shell').style.visibility='hidden';
 if($('#welcomeDialog').open)closeWelcome();if($('#dialog').open)$('#dialog').close();
 state=normalize(newState(false));savedRaw=null;cloudRevision=0;cloudReady=false;storageOK=false;scheduledBrief=null;
 location.assign('/cdn-cgi/access/logout')
}
