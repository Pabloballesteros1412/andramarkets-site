// prints JSON: {file: [strings with  for holes]}
const acorn=require('acorn'),walk=require('acorn-walk'),fs=require('fs'),path=require('path');
const files=process.argv.slice(2),out={};
const H='';
function flat(n){ // string value of a + chain / template / literal, with holes
  if(!n) return null;
  if(n.type==='Literal'&&typeof n.value==='string') return n.value;
  if(n.type==='TemplateLiteral'){let s='';n.quasis.forEach((q,i)=>{s+=q.value.cooked??q.value.raw;if(i<n.expressions.length){const e=flat(n.expressions[i]);s+=(e!=null&&!e.includes(H)&&e.length<200)?e:H}});return s}
  if(n.type==='BinaryExpression'&&n.operator==='+'){const a=flat(n.left),b=flat(n.right);if(a==null&&b==null)return null;return (a==null?H:a)+(b==null?H:b)}
  return null;
}
for(const f of files){
  const src=fs.readFileSync(f,'utf8');let ast;
  try{ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'script',allowHashBang:true})}catch(e){try{ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'module'})}catch(e2){console.error('PARSE',f,e2.message);continue}}
  const seen=new Set(),res=[];
  const skip=new WeakSet();
  walk.fullAncestor(ast,(n,anc)=>{
    if(skip.has(n))return;
    if(!(n.type==='Literal'&&typeof n.value==='string'||n.type==='TemplateLiteral'||n.type==='BinaryExpression'&&n.operator==='+'))return;
    // only the outermost + chain
    const p=anc[anc.length-2];
    if(p&&(p.type==='BinaryExpression'&&p.operator==='+'||p.type==='TemplateLiteral'))return;
    const v=flat(n); if(v==null)return;
    // context filters: comparisons, keys, selectors
    if(p){ if(p.type==='BinaryExpression'&&/^(===|!==|==|!=|in)$/.test(p.operator))return;
      if(p.type==='Property'&&p.key===n)return; if(p.type==='MemberExpression'&&p.property===n)return;
      if(p.type==='SwitchCase')return; if(p.type==='ImportDeclaration')return;
      if(p.type==='CallExpression'&&p.callee.type==='MemberExpression'&&/^(querySelector|querySelectorAll|getElementById|getAttribute|setAttribute|removeAttribute|hasAttribute|addEventListener|removeEventListener|closest|matches|createElement|getItem|setItem|removeItem|toggle|add|remove|contains|split|join|indexOf|startsWith|endsWith|replace|test|match|getPropertyValue|setProperty|fetch|postMessage)$/.test(p.callee.property.name)&&p.arguments[0]===n)return; }
    if(!seen.has(v)){seen.add(v);res.push(v)}
  });
  out[path.relative(path.resolve(__dirname,'../../assets'),path.resolve(f)).replace(/\//g,'_')]=res;
}
process.stdout.write(JSON.stringify(out));
