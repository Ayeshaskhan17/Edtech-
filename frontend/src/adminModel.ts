import { colleges, conditions, future, today, type Student, type Tenant, type Rule } from './placement'

export function snapshot(rule:Rule,students:Student[]) {
  return {rule:structuredClone(rule),date:today(),decisions:students.map(s=>({student:s.id,inputs:conditions(s,rule)}))}
}
export function logEvent(t:Tenant,actor:string,text:string,proposal=crypto.randomUUID() as string){
  t.audit.push({id:crypto.randomUUID(),proposal,text,date:today(),actor})
}
export function prepareAdmin(t:Tenant,college:string,students:Student[]){
  if(t.driveId)return
  const campus=college===colleges[0]?'north':'lake'
  t.driveId=campus+'-cobalt-campus'
  t.grants={[t.driveId]:t.access}
  t.versions=[snapshot(t.rule,students)]
  t.calendar.forEach((event,i)=>{
    event.id=campus+'-event-'+i
    event.companyId=event.title.includes('Lumen')?'lumen':'cobalt'
    event.driveId=campus+'-'+event.companyId+'-campus'
  })
  for(const [index,stage] of ['Shortlist','Interview','Offer'].entries()){
    t.calendar.push({id:campus+'-stage-'+index,companyId:'cobalt',driveId:t.driveId,title:'Cobalt '+stage,slot:future(21+index*3+(campus==='lake'?2:0))+'T10:00'})
  }
  for(const q of t.queue){
    q.companyId=q.kind==='Schedule'?'lumen':'cobalt'
    q.driveId=campus+'-'+q.companyId+'-campus'
    if(['Schedule','Support flag','Fairness alert'].includes(q.kind))logEvent(t,'Demo agent',q.title+' · '+q.detail,q.id)
  }
}
export const postings=[
  {company:'Cobalt Systems',role:'Backend Developer',skills:['sql','python','docker']},
  {company:'Lumen Analytics',role:'Data Analyst',skills:['sql','python']},
  {company:'Cobalt Systems',role:'Platform Engineer',skills:['docker','git']},
  {company:'Lumen Analytics',role:'Analytics Engineer',skills:['sql','git']},
  {company:'Cobalt Systems',role:'Software Engineer',skills:['algorithms','python']}
]
