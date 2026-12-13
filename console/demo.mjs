const group_id={type:'integer',description:'Group ID from get_groups. Omit to include all groups.'}
const expense_id={type:'integer',description:'Expense ID returned by get_expenses.'}
const description={type:'string',minLength:1,maxLength:100}
const cost={type:'string',pattern:'^[0-9]{1,7}([.][0-9]{1,2})?$',description:'Positive amount, up to two decimal places.'}
const currency_code={type:'string',enum:['USD','INR','EUR','GBP'],default:'USD'}
const tools=[]
function define(name,group,icon,detail,sample,props={},required=[],write=false){
  tools.push({name,group,icon,description:detail,sample,inputSchema:{type:'object',properties:props,required,additionalProperties:false},annotations:{readOnlyHint:!write,destructiveHint:name==='delete_expense'}})
}
define('get_expenses','Expenses','receipt','List expenses for a group with optional pagination.',{group_id:4201,limit:3,offset:0},{group_id,limit:{type:'integer',minimum:1,maximum:50,default:10},offset:{type:'integer',minimum:0,default:0}})
define('get_expense','Expenses','file','Look up a single expense by its ID.',{expense_id:1001},{expense_id},['expense_id'])
define('create_expense','Expenses','plus','Add an expense to a group in this demo session.',{group_id:4201,description:'Airport taxi',cost:'34.00',currency_code:'USD'},{group_id,description,cost,currency_code},['group_id','description','cost'],true)
define('update_expense','Expenses','pencil','Change the description or cost of a demo expense.',{expense_id:1001,cost:'84.00'},{expense_id,description,cost},['expense_id'],true)
define('delete_expense','Expenses','trash','Remove one expense from this demo session.',{expense_id:1003},{expense_id},['expense_id'],true)
define('get_groups','Groups','users','List your groups and their member IDs.',{})
define('get_group','Groups','group','Get a group and its member details by ID.',{group_id:4201},{group_id:{type:'integer'}},['group_id'])
define('get_friends','People','users','List friends in your demo account.',{})
define('get_current_user','People','user','Get the profile of the signed-in demo user.',{})
export const demoTools=tools
const people=['Avi','Maya','Kai','Priya'].map((name,i)=>({id:201+i,name}))
const groups=[{id:4201,name:'Weekend trip',members:[201,202,203]},{id:4202,name:'Apartment',members:[201,204]}]
const seed=[
  [1001,'Dinner at Olive','86.50','Avi','2026-12-10',4201],
  [1002,'Uber to hotel','24.00','Maya','2026-12-09',4201],
  [1003,'Coffee & bagels','18.75','Kai','2026-12-09',4201],
  [1004,'Museum tickets','42.00','Avi','2026-12-08',4201],
  [1005,'Groceries','72.80','Priya','2026-12-08',4202],
  [1006,'Internet bill','50.00','Avi','2026-12-07',4202]
].map(([id,description,cost,paid_by,date,group_id])=>({id,description,cost,currency_code:'USD',paid_by,date,group_id}))
function fail(message){throw new Error(message)}
function validate(tool,args){
  const {required,properties}=tool.inputSchema
  for(const field of required)if(!Object.hasOwn(args,field))fail('Missing required field "'+field+'". Check the input schema.')
  for(const [key,value] of Object.entries(args)){
    if(!Object.hasOwn(properties,key))fail('Unknown field "'+key+'". See Schema for accepted arguments.')
    const def=properties[key]
    if(def.type==='integer'&&(!Number.isSafeInteger(value)||value<def.minimum||value>def.maximum))
      fail(key+' must be an integer'+(def.minimum!=null?' from '+def.minimum+(def.maximum?' to '+def.maximum:' or greater'):'')+'.')
    if(def.type==='string'&&(typeof value!=='string'||!value.trim()||value.length>def.maxLength))fail(key+' must be a nonempty string'+(def.maxLength?' of at most '+def.maxLength+' characters':'')+'.')
    if(def.enum&&!def.enum.includes(value))fail(key+' must be one of '+def.enum.join(', ')+'.')
    if(key==='cost'&&(!new RegExp(cost.pattern).test(value)||+value<=0))fail('Use a positive amount string with up to two decimal places.')
  }
}
export function demoClient(){
  let expenses=structuredClone(seed), next=1007
  function run(name,a){
    const tool=tools.find(t=>t.name===name)
    if(!tool)fail('No such tool.')
    validate(tool,a)
    const g=groups.find(g=>g.id===a.group_id)
    const item=expenses.find(e=>e.id===a.expense_id)
    if(a.group_id!==undefined&&!g)fail('Group '+a.group_id+' was not found. Use get_groups to find a valid group ID.')
    if(a.expense_id!==undefined&&!item)fail('Expense '+a.expense_id+' was not found. Use get_expenses to find a valid expense ID.')
    switch(name){
      case 'get_expenses': {
        const filtered=expenses.filter(e=>!g||g.id===e.group_id), start=a.offset??0
        return {expenses:filtered.slice(start,start+(a.limit??10)),total:filtered.length}
      }
      case 'get_expense':return {expense:item}
      case 'create_expense':{
        const expense={id:next++,description:a.description,cost:Number(a.cost).toFixed(2),currency_code:a.currency_code??'USD',paid_by:people[0].name,date:new Date().toISOString().slice(0,10),group_id:g.id}
        expenses.unshift(expense)
        return {created:true,expense}
      }
      case 'update_expense':
        if(!a.description&&!a.cost)fail('Supply a description or cost to update.')
        if(a.description)item.description=a.description
        if(a.cost)item.cost=Number(a.cost).toFixed(2)
        return {updated:true,expense:item}
      case 'delete_expense':expenses=expenses.filter(e=>e!==item);return {deleted:true,expense_id:item.id}
      case 'get_groups':return {groups}
      case 'get_group':return {group:{...g,members:people.filter(p=>g.members.includes(p.id))}}
      case 'get_current_user':return {user:people[0]}
      case 'get_friends':return {friends:people.slice(1)}
    }
  }
  return {demo:true,endpoint:'demo://splitwise',name:'Demo server',protocol:'2025-11-25',info:{name:'splitwise-demo',version:'1.0.0'},capabilities:{tools:{}},
    async list(){return tools},
    async ping(){return {}},
    async call(packet){
      await new Promise(resolve=>setTimeout(resolve,56))
      let result
      try{
        let value=structuredClone(run(packet.params.name,packet.params.arguments))
        result={content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value,isError:false}
      }catch(e){result={content:[{type:'text',text:e.message}],isError:true}}
      return {jsonrpc:'2.0',id:packet.id,result}
    },close(){}}
}
