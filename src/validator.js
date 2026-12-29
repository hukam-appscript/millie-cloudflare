const avatarFaces=[["india-bob","India","Sleek Bob","Kiara"],["india-waves","India","Soft Waves","Mira"],["japan-bob","Japan","Wispy Bob","Yumi"],["china-long","China","Long Straight","Mei"],["europe-auburn","Europe","Auburn","Lily"],["europe-waves","Europe","Brunette Waves","Bella"],["usa-classic","USA","Classic Millie","Millie"],["usa-curls","USA","Natural Curls","Zoey"],["usa-long","USA","Long Brunette","Mia"],["usa-blonde","USA","Blonde Waves","Ellie"],["brazil-waves","Brazil","Chocolate Waves","Nina"],["russia-ash","Russia","Ash Blonde Bob","Shasha"],["turkey-waves","Turkey","Dark Long Waves","Ela"],["europe-pixie","Europe","Long Waves","Eva"],["korea-chestnut","South Korea","Chestnut Layers","Sora"],["russia-copper","Russia","Copper Curls","Mila"],["brazil-puff","Brazil","Long Curls","Luna"],["india-straight","India","Long Straight","Tara"],["venezuela-pony","Venezuela","Honey Ponytail","Sofia"],["colombia-lob","Colombia","Sleek Lob","Lia"]];
const avatarLooks=[["ivory","Ivory Classic"],["rose","Rose Blazer"],["charcoal","Charcoal Suit"],["white","White Casual"],["sage","Sage Tech"],["burgundy","Burgundy Formal"]];
const validAvatarFace=f=>avatarFaces.some(a=>a[0]===f);
const validAgentName=n=>typeof n==='string'&&n.trim().length>0&&n.trim().length<=36;
const validAvatarLook=l=>avatarLooks.some(a=>a[0]===l);
const defaultPayments=['UPI','PhonePe','Google Pay','Paytm','Cash','Debit card','Credit card','Card','Bank','Other'];
const currencies={INR:{name:'Indian Rupee',symbol:'₹',digits:2,locale:'en-IN'},USD:{name:'US Dollar',symbol:'$',digits:2,locale:'en-US'},EUR:{name:'Euro',symbol:'€',digits:2,locale:'en-US'},GBP:{name:'British Pound',symbol:'£',digits:2,locale:'en-GB'},JPY:{name:'Japanese Yen',symbol:'¥',digits:0,locale:'en-US'}};
const currencyValid=c=>typeof c==='string'&&Object.prototype.hasOwnProperty.call(currencies,c);
const validEntryDate=x=>validDate(x)&&x>='1900-01-01'&&x<='2200-12-31';
function validDate(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x}
const validPhoto=x=>typeof x==='string'&&(x===''||(x.length<=450000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x)));
const validMonth=m=>typeof m==='string'&&/^\d{4}-\d{2}$/.test(m)&&+m.slice(0,4)>=1900&&+m.slice(0,4)<=2200&&+m.slice(5)>=1&&+m.slice(5)<=12;
function backupValidationError(s){
 const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const str=(x,max=Infinity)=>typeof x==='string'&&x.length<=max;
 const name=(x,max=Infinity)=>str(x,max)&&!!x.trim();
 const id=x=>name(x,200);
 const names=x=>Array.isArray(x)&&x.every(v=>name(v,55))&&new Set(x.map(v=>v.trim().toLowerCase())).size===x.length;
 const categoryName=x=>name(x,55)&&!['__proto__','prototype','constructor'].includes(x.trim().toLowerCase());
 const option=(o,k,test)=>!has(o,k)||test(o[k]);
 const bool=x=>typeof x==='boolean';
 const date=x=>typeof x==='string'&&validDate(x);
 const entryDate=x=>typeof x==='string'&&validEntryDate(x);
 if(!record(s)||![1,2].includes(s.version))return 'File is not a supported Millie backup.';
 if((s.version===2&&!currencyValid(s.currency))||(s.version===1&&!option(s,'currency',v=>v==='INR')))return 'Invalid base currency.';
 if(!name(s.name,60)||!bool(s.demo)||!option(s,'agentName',v=>str(v,36)&&!!v.trim())||
    !option(s,'accent',v=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v))||
    !option(s,'agentPhoto',validPhoto)||!option(s,'profilePhoto',validPhoto)||
    !option(s,'avatarFace',v=>typeof v==='string'&&validAvatarFace(v))||
    !option(s,'avatarLook',v=>typeof v==='string'&&validAvatarLook(v))||
    !option(s,'avatarNames',v=>record(v)&&Object.entries(v).every(([k,n])=>validAvatarFace(k)&&validAgentName(n)))||
    !option(s,'welcomeEnabled',bool)||!option(s,'glassFrost',v=>Number.isInteger(v)&&v>=0&&v<=100)||!option(s,'reduceMotion',bool)||!option(s,'sidebarDocked',bool))return 'Invalid workspace preferences.';
 if(!record(s.categories)||!['expense','income'].every(k=>names(s.categories[k])&&s.categories[k].length>0&&s.categories[k].every(categoryName)))return 'Invalid or empty category lists.';
 const cats=s.categories;
 if(!cats.income.includes('Salary'))return 'The core Salary category is missing.';
 const archived=s.archivedCategories;
 if(has(s,'archivedCategories')&&(!record(archived)||!['expense','income'].every(k=>names(archived[k])&&archived[k].every(c=>cats[k].includes(c)&&c!=='Salary')&&cats[k].some(c=>!archived[k].includes(c)))))return 'Invalid archived categories.';
 if(!option(s,'paymentMethods',v=>names(v)&&v.length>0)||!option(s,'archivedPayments',names))return 'Invalid payment methods.';
 if(!Array.isArray(s.transactions)||!Array.isArray(s.bills)||!record(s.budgets)||!option(s,'savings',Array.isArray)||!option(s,'goals',Array.isArray))return 'Transactions, savings, bills, goals or budgets have the wrong data type.';
 const wholeYen=s.currency==='JPY';
 const amount=(x,zero=false)=>Number.isSafeInteger(x)&&x>=(zero?0:1)&&x<=100000000000&&(!wholeYen||x%100===0);
 const sample=o=>option(o,'sample',bool);
 const goalIds=new Set();
 for(const g of s.goals||[]){
  if(!record(g)||!id(g.id)||goalIds.has(g.id)||!name(g.title,80)||!amount(g.target)||
     !option(g,'deadline',v=>v===''||date(v))||!option(g,'createdAt',date)||!sample(g))return 'Invalid or duplicate savings goal.';
  goalIds.add(g.id)
 }
 const savingIds=new Set();
 for(const r of s.savings||[]){
  if(!record(r)||!id(r.id)||savingIds.has(r.id)||!entryDate(r.date)||!amount(r.amount)||
     !option(r,'goalId',v=>v===''||id(v)&&goalIds.has(v))||!sample(r))return 'Invalid savings entry or missing savings goal.';
  savingIds.add(r.id)
 }
 const billFields=b=>record(b)&&name(b.title,80)&&cats.expense.includes(b.category)&&amount(b.amount)&&
    Number.isInteger(b.day)&&b.day>=1&&b.day<=31&&name(b.payment,55);
 const billPlan=b=>billFields(b)&&validMonth(b.startMonth);
 const billIds=new Map(),payments=new Set(s.paymentMethods||defaultPayments);
 for(const b of s.bills){
  if(!billFields(b)||!id(b.id)||billIds.has(b.id)||!option(b,'startMonth',validMonth)||
     !option(b,'archivedFrom',validMonth)||!sample(b))return 'Invalid or duplicate recurring bill.';
  if(has(b,'revisions')){
   if(!Array.isArray(b.revisions)||!validMonth(b.startMonth))return 'Invalid recurring bill history.';
   let previous=b.startMonth;
   for(const r of b.revisions){
    if(!billPlan(r)||r.startMonth<=previous)return 'Invalid or out-of-order recurring bill revisions.';
    previous=r.startMonth;payments.add(r.payment)
   }
  }
  billIds.set(b.id,b);payments.add(b.payment)
 }
 const txIds=new Set(),paidMonths=new Set();
 for(const t of s.transactions){
  if(!record(t)||!id(t.id)||txIds.has(t.id)||!entryDate(t.date)||!['income','expense'].includes(t.type)||
     !cats[t.type].includes(t.category)||!amount(t.amount)||!name(t.description,100)||!name(t.payment,55)||
     !option(t,'platform',v=>str(v,80))||!option(t,'note',v=>str(v,300))||!sample(t))return 'Invalid or duplicate transaction.';
  if(has(t,'billId')||has(t,'billMonth')||has(t,'billPlan')){
   // An older deleted recurring bill can leave a valid paid transaction behind.
   // That expense is still legitimate and must never be dropped.
   if(t.type!=='expense'||!id(t.billId)||!validMonth(t.billMonth)||t.date.slice(0,7)!==t.billMonth)return 'Invalid recurring bill payment link or month.';
   const paidKey=JSON.stringify([t.billId,t.billMonth]),b=billIds.get(t.billId);
   if(paidMonths.has(paidKey))return 'Multiple payments recorded for the same recurring bill and month.';
   if(b?.startMonth&&b.startMonth>t.billMonth)return 'A bill payment occurs before its schedule starts.';
   if(has(t,'billPlan')){
    if(!billPlan(t.billPlan)||t.billPlan.startMonth>t.billMonth)return 'Invalid historical bill payment plan.';
    payments.add(t.billPlan.payment)
   }
   paidMonths.add(paidKey)
  }
  payments.add(t.payment);txIds.add(t.id)
 }
 if(s.archivedPayments&&(!s.archivedPayments.every(p=>payments.has(p))||![...payments].some(p=>!s.archivedPayments.includes(p))))return 'Invalid archived payment methods.';
 for(const [m,b] of Object.entries(s.budgets)){
  if(!validMonth(m))return 'Invalid budget month: '+m+'.';
  if(!record(b)||!amount(b.total,true)||!record(b.categories)||
     !Object.entries(b.categories).every(([c,v])=>cats.expense.includes(c)&&amount(v,true)))return 'Invalid budget for '+m+'.';
 }
 return ''
}
function validate(s){try{return backupValidationError(s)===''}catch{return false}}

export { validate, backupValidationError };
