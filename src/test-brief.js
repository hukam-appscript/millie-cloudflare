// Read-only analytics. Values in integer minor units, matching Millie V3.7.
export const indiaDay=(date=new Date())=>new Date(date.getTime()+5.5*3600000).toISOString().slice(0,10);
export const shiftMonth=(m,delta)=>{const [y,n]=m.split('-').map(Number);return new Date(Date.UTC(y,n-1+delta,1)).toISOString().slice(0,7)};
export function computeBrief(s,today=indiaDay()){
 const m=today.slice(0,7),previous=shiftMonth(m,-1),next=shiftMonth(m,1),tx=s.transactions||[],saving=s.savings||[];
 const sum=(rows)=>rows.reduce((n,x)=>n+x.amount,0),expenses=tx.filter(x=>x.type==='expense'&&x.date.startsWith(m)),income=sum(tx.filter(x=>x.type==='income'&&x.date.startsWith(m))),spent=sum(expenses),actualSavings=sum(saving.filter(x=>x.date.startsWith(m)));
 const budget=s.budgets?.[m]||{total:0,categories:{}};
 const used=Object.create(null);for(const x of expenses)used[x.category]=(used[x.category]||0)+x.amount;
 const budgetUsedPct=budget.total>0?Math.round(spent/budget.total*1000)/10:null;
 let categoryAlerts=0;for(const [name,limit] of Object.entries(budget.categories||{}))if(limit>0&&(used[name]||0)>=limit*.8)categoryAlerts++;
 let overdueBills=0,upcomingBills=0;
 const horizon=new Date(Date.parse(today+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);
 for(const bill of s.bills||[])for(const month of [m,next]){
  if((bill.startMonth||'1900-01')>month||(bill.archivedFrom&&month>=bill.archivedFrom)||tx.some(t=>t.type==='expense'&&t.billId===bill.id&&t.billMonth===month))continue;
  let plan=bill;for(const rev of bill.revisions||[])if(rev.startMonth<=month)plan=rev;else break;
  const [y,n]=month.split('-').map(Number),day=Math.min(plan.day,new Date(Date.UTC(y,n,0)).getUTCDate()),due=month+'-'+String(day).padStart(2,'0');
  if(due<today)overdueBills++;else if(due<=horizon)upcomingBills++;
 }
 const salary=(month)=>sum(tx.filter(x=>x.type==='income'&&x.category==='Salary'&&x.date.startsWith(month))),currentSalary=salary(m),priorSalary=salary(previous);
 const elapsed=+today.slice(-2),lastSpend=sum(tx.filter(x=>x.type==='expense'&&x.date.startsWith(previous)&&+x.date.slice(-2)<=elapsed)),currentSpend=sum(expenses.filter(x=>+x.date.slice(-2)<=elapsed));
 const goals=(s.goals||[]).map(g=>({target:g.target,saved:sum(saving.filter(x=>x.goalId===g.id))}));
 return {month:m,incomeMinor:income,expenseMinor:spent,actualSavingsMinor:actualSavings,availableMinor:income-spent-actualSavings,budgetMinor:budget.total||0,budgetUsedPct,categoryAlerts,overdueBills,upcomingBills,salaryMinor:currentSalary,salaryChangePct:priorSalary>0&&currentSalary>0?Math.round((currentSalary-priorSalary)/priorSalary*1000)/10:null,spendingChangePct:lastSpend>0?Math.round((currentSpend-lastSpend)/lastSpend*1000)/10:null,openGoals:goals.filter(g=>g.saved<g.target).length};
}
export async function runDailyBrief(db,readSnapshot,day=indiaDay()){
 const snap=await readSnapshot(db,-1);if(!snap.raw)return {status:'empty'};
 const summary=computeBrief(JSON.parse(snap.raw),day);
 await db.prepare('INSERT INTO millie_test_daily_briefs(brief_day,revision,summary_json,generated_at) VALUES(?,?,?,?) ON CONFLICT(brief_day) DO UPDATE SET revision=excluded.revision,summary_json=excluded.summary_json,generated_at=excluded.generated_at WHERE excluded.revision>=millie_test_daily_briefs.revision').bind(day,snap.revision,JSON.stringify(summary),new Date().toISOString()).run();
 return {status:'ok',day,revision:snap.revision}
}
