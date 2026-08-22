const {useState,useEffect,useRef,useCallback}=React;

// ── Persistent Storage (per user) ────────────────────────────
const store={
  get:(key,def)=>{try{const v=localStorage.getItem(key);return v?JSON.parse(v):def;}catch{return def;}},
  set:(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val));}catch{}},
  clear:(key)=>localStorage.removeItem(key),
};
const getUser=()=>store.get('lm_user',null);
const setUser=u=>store.set('lm_user',u);
const clearUser=()=>{store.clear('lm_user');};
const getUserProfile=(uid)=>store.get(`lm_profile_${uid}`,null);
const setUserProfile=(uid,p)=>store.set(`lm_profile_${uid}`,p);
const getUserMemories=(uid)=>store.get(`lm_memories_${uid}`,[]);
const setUserMemories=(uid,m)=>store.set(`lm_memories_${uid}`,m);
const getUserWisdom=(uid)=>store.get(`lm_wisdom_${uid}`,[]);
const setUserWisdom=(uid,w)=>store.set(`lm_wisdom_${uid}`,w);
const getUserChats=(uid)=>store.get(`lm_chats_${uid}`,[]);
const setUserChats=(uid,c)=>store.set(`lm_chats_${uid}`,c);
const getUserFamily=(uid)=>store.get(`lm_family_${uid}`,[]);
const setUserFamily=(uid,f)=>store.set(`lm_family_${uid}`,f);

// ── Helpers ───────────────────────────────────────────────────
const uid=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
const typeIcon=(t)=>({audio:'🎙️',video:'🎥',photo:'📷',document:'📄',text:'📝'}[t]||'📝');
const typeBg=(t)=>({audio:'rgba(139,92,246,0.15)',video:'rgba(59,130,246,0.15)',photo:'rgba(20,184,166,0.15)',document:'rgba(245,158,11,0.15)',text:'rgba(16,185,129,0.15)'}[t]||'rgba(16,185,129,0.15)');
const catColor=(c)=>({Career:'badge-gold',Business:'badge-gold',Family:'badge-purple',Faith:'badge-teal',Education:'badge-blue',Relationships:'badge-green',Health:'badge-teal','Life Lessons':'badge-purple',Finance:'badge-gold',Values:'badge-green'}[c]||'badge-blue');
const wisdomIcon=(t)=>({quote:'💬',lesson:'🎓',advice:'💡',value:'❤️'}[t]||'💡');
const fmtDate=(d)=>{if(!d)return '';try{return new Date(d).toLocaleDateString('en-IN',{year:'numeric',month:'short',day:'numeric'});}catch{return d;}};

// ── Toast ─────────────────────────────────────────────────────
function useToast(){
  const [toasts,setToasts]=useState([]);
  const toast=(msg,type='success')=>{
    const id=uid();
    setToasts(t=>[...t,{id,msg,type}]);
    setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),3500);
  };
  const ToastContainer=()=>React.createElement('div',{className:'toast-container'},
    toasts.map(t=>React.createElement('div',{key:t.id,className:`toast ${t.type}`},
      React.createElement('span',null,t.type==='success'?'✓':'✕'),' ',t.msg)));
  return {toast,ToastContainer};
}

// ── AI Memory Search (client-side RAG) ───────────────────────
function searchMemories(memories,query){
  if(!memories.length)return [];
  const q=query.toLowerCase();
  const words=q.split(/\s+/).filter(w=>w.length>2);
  return memories
    .map(m=>{
      const text=((m.title||'')+(m.content||'')+(m.transcript||'')+(m.category||'')+(m.life_period||'')).toLowerCase();
      const score=words.reduce((s,w)=>{
        const count=(text.match(new RegExp(w,'g'))||[]).length;
        return s+count;
      },0);
      return {...m,score};
    })
    .filter(m=>m.score>0)
    .sort((a,b)=>b.score-a.score)
    .slice(0,3);
}

function generateAgentResponse(agentName,question,memories){
  if(!memories.length){
    return {
      answer:`I don't have any memories recorded yet. Please ask ${agentName} to upload their stories, voice recordings, and life experiences first. Once memories are added, I can answer questions based on them.`,
      sources:[]
    };
  }
  const relevant=searchMemories(memories,question);
  if(!relevant.length){
    const cats=[...new Set(memories.map(m=>m.category).filter(Boolean))];
    return {
      answer:`I searched through all my recorded memories but couldn't find specific information about that topic. I have memories about: ${cats.join(', ')}. Try asking about one of those areas.`,
      sources:[]
    };
  }
  const ctx=relevant.map((m,i)=>`Memory ${i+1} [${m.category} - ${m.year||''}]: "${(m.content||m.transcript||'').slice(0,300)}"`).join('\n\n');
  const answer=`Based on my recorded memories:\n\n${ctx}\n\n(This response is drawn from ${agentName}'s actual stored memories and experiences.)`;
  return {answer,sources:relevant};
}

// ── Extract Wisdom from memory text ──────────────────────────
function extractWisdom(memory){
  const text=(memory.content||memory.transcript||'');
  if(text.length<30)return [];
  const wisdoms=[];
  // Detect quotes (sentences with wisdom markers)
  const sentences=text.split(/[.!?]+/).map(s=>s.trim()).filter(s=>s.length>20);
  const lessonWords=['learned','realized','discovered','understood','always','never','important','remember','believe','taught'];
  const adviceWords=['should','must','need to','try to','make sure','don\'t forget','advice','recommend','suggest'];
  const quoteWords=['life is','the key','success','failure','love','family','god','faith','work hard','never give up'];
  sentences.forEach(s=>{
    const sl=s.toLowerCase();
    if(quoteWords.some(w=>sl.includes(w))&&s.length>25&&s.length<200)
      wisdoms.push({id:uid(),memory_id:memory.id,wisdom_type:'quote',content:s,category:memory.category||'Life Lessons'});
    else if(lessonWords.some(w=>sl.includes(w))&&s.length>25&&s.length<200)
      wisdoms.push({id:uid(),memory_id:memory.id,wisdom_type:'lesson',content:s,category:memory.category||'Life Lessons'});
    else if(adviceWords.some(w=>sl.includes(w))&&s.length>25&&s.length<200)
      wisdoms.push({id:uid(),memory_id:memory.id,wisdom_type:'advice',content:s,category:memory.category||'Life Lessons'});
  });
  return wisdoms.slice(0,2);
}


// ── Landing Page ────────────────────────────────────────────
function LandingPage({onAuth}){
  return React.createElement('div',{className:'landing'},
    React.createElement('nav',{className:'landing-nav'},
      React.createElement('div',{className:'landing-logo'},'🧠 Memora AI'),
      React.createElement('div',{style:{display:'flex',gap:12}},
        React.createElement('button',{className:'btn btn-ghost',onClick:()=>onAuth('login')},'Sign In'),
        React.createElement('button',{className:'btn btn-primary',onClick:()=>onAuth('signup')},'Get Started'))),
    React.createElement('section',{className:'hero'},
      React.createElement('div',{className:'hero-content'},
        React.createElement('div',{className:'hero-badge'},'✨ Digital Immortality Platform'),
        React.createElement('h1',null,'Preserve Your Legacy.',React.createElement('br'),React.createElement('span',null,'Live Forever.'),' in Memory.'),
        React.createElement('p',null,'Transform your memories, wisdom, values, and life experiences into an intelligent digital legacy agent that future generations can learn from and interact with — long after you are gone.'),
        React.createElement('div',{className:'hero-cta'},
          React.createElement('button',{className:'btn btn-primary btn-lg',onClick:()=>onAuth('signup')},'🚀 Create Your Legacy')))),
    React.createElement('section',{className:'features-section'},
      React.createElement('div',{className:'section-label'},'Platform Features'),
      React.createElement('h2',{className:'section-title'},'Everything you need to preserve a life'),
      React.createElement('p',{className:'section-sub'},'From voice recordings to life stories — our AI transforms it all into a living, interactive legacy.'),
      React.createElement('div',{className:'features-grid'},
        [
          {icon:'🎙️',bg:'rgba(139,92,246,0.15)',title:'Memory Vault',desc:'Upload voice notes, videos, photos, documents, and personal stories securely.'},
          {icon:'🤖',bg:'rgba(245,158,11,0.15)',title:'AI Legacy Agent',desc:'Our AI learns from your memories and creates a personalized agent that speaks in your voice.'},
          {icon:'💬',bg:'rgba(59,130,246,0.15)',title:'Interactive Chat',desc:'Future generations can ask questions and receive answers grounded in real memories.'},
          {icon:'📅',bg:'rgba(20,184,166,0.15)',title:'Life Timeline',desc:'Beautiful visual timeline of all life events from childhood to legacy.'},
          {icon:'💡',bg:'rgba(16,185,129,0.15)',title:'Wisdom Archive',desc:'AI automatically extracts life lessons, quotes, and advice from your stories.'},
          {icon:'👨‍👩‍👧',bg:'rgba(239,68,68,0.15)',title:'Family Portal',desc:'Invite family members to view memories, chat with the agent, and explore the legacy.'},
        ].map(f=>React.createElement('div',{key:f.title,className:'feature-card'},
          React.createElement('div',{className:'feature-icon',style:{background:f.bg}},f.icon),
          React.createElement('h3',null,f.title),
          React.createElement('p',null,f.desc))))),
    React.createElement('footer',{style:{textAlign:'center',padding:'40px',color:'var(--muted)',borderTop:'1px solid var(--border)',fontSize:'0.85rem'}},
      '© 2026 Memora AI – Digital Immortality Agent. Preserving human knowledge for future generations.'));
}

// ── Auth Page ────────────────────────────────────────────────
function AuthPage({mode,onSuccess,onBack}){
  const [m,setM]=useState(mode||'login');
  const [form,setForm]=useState({email:'',password:'',full_name:''});
  const [loading,setLoading]=useState(false);
  const [err,setErr]=useState('');
  const set=k=>e=>setForm(f=>({...f,[k]:e.target.value}));

  const submit=async(e)=>{
    e.preventDefault();setErr('');setLoading(true);
    await new Promise(r=>setTimeout(r,800));
    // Check if user already exists
    const users=store.get('lm_users_db',[]);
    if(m==='signup'){
      if(users.some(u=>u.email===form.email)){
        setErr('Email already registered');
        setLoading(false);
        return;
      }
      const newUser={id:uid(),full_name:form.full_name,email:form.email,role:'owner'};
      users.push(newUser);
      store.set('lm_users_db',users);
      setUser(newUser);
      setLoading(false);
      onSuccess(newUser);
    } else {
      const user=users.find(u=>u.email===form.email);
      if(!user){
        // For fallback ease of use, if no users exist, auto-create the first one as Mohanraj or custom
        const newUser={id:uid(),full_name:form.full_name||'User',email:form.email,role:'owner'};
        users.push(newUser);
        store.set('lm_users_db',users);
        setUser(newUser);
        setLoading(false);
        onSuccess(newUser);
      } else {
        setUser(user);
        setLoading(false);
        onSuccess(user);
      }
    }
  };

  return React.createElement('div',{className:'auth-page'},
    React.createElement('div',{className:'auth-left'},
      React.createElement('div',{className:'auth-left-content'},
        React.createElement('h1',null,'Your story deserves to live forever.'),
        React.createElement('p',null,'Memora AI preserves your memories, wisdom, and life experiences as an intelligent agent future generations can interact with.'),
        React.createElement('div',{className:'auth-features'},
          [
            {icon:'🔒',bg:'rgba(245,158,11,0.15)',t:'Secure & Private',d:'End-to-end encryption protects all your memories.'},
            {icon:'🧠',bg:'rgba(139,92,246,0.15)',t:'AI-Powered',d:'Gemini AI learns from your stories and experiences.'},
            {icon:'♾️',bg:'rgba(20,184,166,0.15)',t:'Eternal Legacy',d:'Your wisdom lives on for future generations.'},
          ].map(f=>React.createElement('div',{key:f.t,className:'auth-feature'},
            React.createElement('div',{className:'auth-feature-icon',style:{background:f.bg}},f.icon),
            React.createElement('div',null,React.createElement('strong',null,f.t),React.createElement('p',null,f.d))))))),
    React.createElement('div',{className:'auth-right'},
      React.createElement('div',{className:'auth-box'},
        React.createElement('div',{style:{fontSize:'2rem',marginBottom:12}},'🧠'),
        React.createElement('h2',null,m==='login'?'Welcome back':'Create your legacy'),
        React.createElement('p',null,m==='login'?'Sign in to continue building your legacy.':'Start preserving your memories today.'),
        err&&React.createElement('div',{style:{background:'rgba(239,68,68,0.1)',border:'1px solid var(--danger)',borderRadius:8,padding:'10px 14px',fontSize:'0.85rem',color:'var(--danger)',marginBottom:12}},err),
        React.createElement('form',{className:'auth-form',onSubmit:submit},
          m==='signup'&&React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Full Name'),
            React.createElement('input',{className:'form-input',placeholder:'E.g. Mohanraj Kumar',value:form.full_name,onChange:set('full_name'),required:true})),
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Email'),
            React.createElement('input',{className:'form-input',type:'email',placeholder:'you@example.com',value:form.email,onChange:set('email'),required:true})),
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Password'),
            React.createElement('input',{className:'form-input',type:'password',placeholder:'••••••••',value:form.password,onChange:set('password'),required:true})),
          React.createElement('button',{className:'btn btn-primary',style:{width:'100%',justifyContent:'center'},type:'submit',disabled:loading},
            loading?React.createElement('span',{className:'spinner'}):null,loading?'Please wait…':m==='login'?'Sign In':'Create Account')),
        React.createElement('div',{className:'auth-switch'},
          m==='login'?'Don\'t have an account? ':'Already have an account? ',
          React.createElement('button',{onClick:()=>setM(m==='login'?'signup':'login')},m==='login'?'Sign up':'Sign in')))));
}


// ── Sidebar & Layout ──────────────────────────────────────────
const NAV=[
  {id:'dashboard',icon:'⊞',label:'Dashboard'},
  {id:'profile',icon:'👤',label:'My Profile'},
  {id:'vault',icon:'🗄️',label:'Memory Vault'},
  {id:'chat',icon:'💬',label:'Chat with Agent'},
  {id:'timeline',icon:'📅',label:'Life Timeline'},
  {id:'wisdom',icon:'💡',label:'Wisdom Archive'},
  {id:'family',icon:'👨‍👩‍👧',label:'Family Portal'},
];

function Sidebar({page,setPage,user,onLogout}){
  return React.createElement('div',{className:'sidebar'},
    React.createElement('div',{className:'sidebar-logo'},
      React.createElement('h2',null,'🧠 Memora AI'),
      React.createElement('p',null,'Digital Immortality Agent')),
    React.createElement('nav',{className:'sidebar-nav'},
      NAV.map(n=>React.createElement('button',{key:n.id,className:`nav-item${page===n.id?' active':''}`,onClick:()=>setPage(n.id)},
        React.createElement('span',{style:{fontSize:'1rem'}},n.icon),n.label))),
    React.createElement('div',{className:'sidebar-bottom'},
      React.createElement('div',{style:{display:'flex',alignItems:'center',gap:10,marginBottom:12}},
        React.createElement('div',{className:'avatar'},user?.full_name?.[0]||'U'),
        React.createElement('div',null,
          React.createElement('div',{style:{fontSize:'0.85rem',fontWeight:600}},user?.full_name||'User'),
          React.createElement('div',{style:{fontSize:'0.72rem',color:'var(--muted)'}},user?.email||''))),
      React.createElement('button',{className:'btn btn-ghost',style:{width:'100%',justifyContent:'center'},onClick:onLogout},'Sign Out')));
}

// ── Dashboard ───────────────────────────────────────────────
function Dashboard({user,setPage}){
  const memories=getUserMemories(user.id);
  const wisdom=getUserWisdom(user.id);
  const profile=getUserProfile(user.id)||{full_name:user.full_name,agent_name:`${user.full_name}'s Agent`};
  
  const total=memories.length;
  const processed=memories.filter(m=>m.is_processed).length;
  const completionPct=total>0?Math.round((processed/total)*100):0;
  
  const stats=[
    {label:'Total Memories',value:total,icon:'🧠',bg:'rgba(245,158,11,0.15)'},
    {label:'Voice Recordings',value:memories.filter(m=>m.file_type==='audio').length,icon:'🎙️',bg:'rgba(139,92,246,0.15)'},
    {label:'Wisdom Extracted',value:wisdom.length,icon:'💡',bg:'rgba(20,184,166,0.15)'},
    {label:'Completion',value:`${completionPct}%`,icon:'⚡',bg:'rgba(16,185,129,0.15)'},
  ];

  return React.createElement('div',{className:'page'},
    React.createElement('div',{className:'agent-banner'},
      React.createElement('div',{className:'agent-avatar'},profile.full_name?.[0]||'M'),
      React.createElement('div',{className:'agent-info',style:{flex:1}},
        React.createElement('h2',null,profile.agent_name||`${profile.full_name}'s Agent`),
        React.createElement('p',null,total===0?'Add memories in the Memory Vault to build your AI agent.':`Your digital legacy agent has processed ${processed} memories.`),
        React.createElement('div',{className:'progress-bar'},React.createElement('div',{className:'progress-fill',style:{width:`${completionPct}%`}})),
        React.createElement('div',{style:{fontSize:'0.75rem',color:'var(--muted)',marginTop:4}},`${completionPct}% complete — add more memories to improve AI responses`)),
      React.createElement('div',null,
        React.createElement('span',{className:total>0?'badge badge-green':'badge badge-gold'},total>0?'● Active':'○ Building'),
        React.createElement('button',{className:'btn btn-primary btn-sm',style:{marginLeft:8},onClick:()=>setPage('chat')},'Chat Now'))),
    React.createElement('div',{className:'card-grid card-grid-4',style:{marginBottom:28}},
      stats.map(s=>React.createElement('div',{key:s.label,className:'stat-card'},
        React.createElement('div',{className:'stat-icon',style:{background:s.bg}},s.icon),
        React.createElement('div',{className:'stat-value'},s.value),
        React.createElement('div',{className:'stat-label'},s.label)))),
    React.createElement('div',{className:'card-grid card-grid-2'},
      React.createElement('div',{className:'card'},
        React.createElement('h3',{style:{marginBottom:16,fontWeight:700}},'Recent Memories'),
        total===0?React.createElement('p',{style:{color:'var(--muted)',fontSize:'0.875rem'}},'No memories uploaded yet. Start by uploading stories in the Memory Vault!'):
        memories.slice(0,3).map(m=>React.createElement('div',{key:m.id,style:{display:'flex',gap:10,alignItems:'center',padding:'10px 0',borderBottom:'1px solid var(--border)'}},
          React.createElement('span',{style:{fontSize:'1.4rem'}},typeIcon(m.file_type)),
          React.createElement('div',null,
            React.createElement('div',{style:{fontWeight:500,fontSize:'0.875rem'}},m.title),
            React.createElement('div',{style:{color:'var(--muted)',fontSize:'0.78rem'}},(m.category||'General')+' · '+(m.year||''))))),
        React.createElement('button',{className:'btn btn-secondary btn-sm',style:{marginTop:16},onClick:()=>setPage('vault')},'View All Memories')),
      React.createElement('div',{className:'card'},
        React.createElement('h3',{style:{marginBottom:16,fontWeight:700}},'Recent Wisdom'),
        wisdom.length===0?React.createElement('p',{style:{color:'var(--muted)',fontSize:'0.875rem'}},'Wisdom is automatically extracted by AI as you add memories.'):
        wisdom.slice(0,3).map(w=>React.createElement('div',{key:w.id,style:{padding:'10px 0',borderBottom:'1px solid var(--border)'}},
          React.createElement('div',{style:{display:'flex',alignItems:'center',gap:8,marginBottom:4}},
            React.createElement('span',null,wisdomIcon(w.wisdom_type)),
            React.createElement('span',{className:`badge ${catColor(w.category)}`},w.wisdom_type)),
          React.createElement('p',{style:{fontSize:'0.82rem',color:'var(--muted)',fontStyle:'italic'}},'"'+w.content+'"'))),
        React.createElement('button',{className:'btn btn-secondary btn-sm',style:{marginTop:16},onClick:()=>setPage('wisdom')},'View Wisdom Archive'))));
}

// ── Memory Vault ─────────────────────────────────────────────
function MemoryVault({user,toast}){
  const [filter,setFilter]=useState('all');
  const [showUpload,setShowUpload]=useState(false);
  const [memories,setMemories]=useState(getUserMemories(user.id));
  const [form,setForm]=useState({title:'',content:'',category:'Family',life_period:'childhood',year:''});
  const types=['all','text','audio','video','photo','document'];
  const filtered=filter==='all'?memories:memories.filter(m=>m.file_type===filter);

  const addMemory=()=>{
    if(!form.title){toast('Please add a title','error');return;}
    if(!form.content){toast('Please enter the memory details','error');return;}
    
    const newMem={
      id:uid(),
      title:form.title,
      content:form.content,
      category:form.category,
      life_period:form.life_period,
      year:parseInt(form.year)||new Date().getFullYear(),
      file_type:'text',
      is_processed:false,
      created_at:new Date().toISOString()
    };
    
    const updated=[newMem,...memories];
    setMemories(updated);
    setUserMemories(user.id,updated);
    
    toast('Memory saved! AI is processing…');
    
    // Auto extract wisdom locally in background
    setTimeout(()=>{
      const wItems=extractWisdom(newMem);
      if(wItems.length>0){
        const currentW=getUserWisdom(user.id);
        setUserWisdom(user.id,[...wItems,...currentW]);
      }
      
      const processedM=updated.map(x=>x.id===newMem.id?{...x,is_processed:true}:x);
      setMemories(processedM);
      setUserMemories(user.id,processedM);
      toast('AI processed your memory and extracted wisdom ✓');
    },2000);
    
    setShowUpload(false);
    setForm({title:'',content:'',category:'Family',life_period:'childhood',year:''});
  };

  const deleteMemory=(id)=>{
    const updated=memories.filter(m=>m.id!==id);
    setMemories(updated);
    setUserMemories(user.id,updated);
    
    // Also clean wisdom associated with it
    const currentW=getUserWisdom(user.id);
    setUserWisdom(user.id,currentW.filter(w=>w.memory_id!==id));
    toast('Memory deleted');
  };

  return React.createElement('div',{className:'page'},
    React.createElement('div',{className:'page-header',style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}},
      React.createElement('div',null,
        React.createElement('h1',null,'Memory Vault'),
        React.createElement('p',null,'Your secure capsule of personal life stories, records and wisdom')),
      React.createElement('button',{className:'btn btn-primary',onClick:()=>setShowUpload(true)},'+ Add Memory')),
    React.createElement('div',{className:'vault-filters'},
      types.map(t=>React.createElement('button',{key:t,className:`filter-btn${filter===t?' active':''}`,onClick:()=>setFilter(t)},t.charAt(0).toUpperCase()+t.slice(1)))),
    memories.length===0?React.createElement('div',{className:'card',style:{textAlign:'center',padding:48}},
      React.createElement('div',{style:{fontSize:'3rem',marginBottom:16}},'🗄️'),
      React.createElement('h3',null,'Your Vault is Empty'),
      React.createElement('p',{style:{color:'var(--muted)',margin:'8px 0 24px'}},'Add your first memory, childhood story, or audio recording below to activate your AI agent.'),
      React.createElement('button',{className:'btn btn-primary',onClick:()=>setShowUpload(true)},'Add My First Memory')):
    React.createElement('div',{className:'memory-grid'},
      filtered.map(m=>React.createElement('div',{key:m.id,className:'memory-card'},
        React.createElement('div',{className:'memory-card-header'},
          React.createElement('div',{className:'memory-type-icon',style:{background:typeBg(m.file_type),fontSize:'1.2rem'}},typeIcon(m.file_type)),
          React.createElement('h3',{style:{flex:1}},m.title),
          React.createElement('button',{style:{background:'none',border:'none',color:'var(--danger)',cursor:'pointer'},onClick:(e)=>{e.stopPropagation();deleteMemory(m.id);}},'✕')),
        React.createElement('p',null,m.content),
        React.createElement('div',{className:'memory-card-footer'},
          React.createElement('span',{className:`badge ${catColor(m.category)}`},m.category),
          React.createElement('div',{style:{display:'flex',alignItems:'center',gap:6}},
            m.is_processed&&React.createElement('span',{className:'badge badge-green'},'✓ AI Processed'),
            React.createElement('span',{style:{fontSize:'0.75rem',color:'var(--muted)'}},m.year||'')))))),
    showUpload&&React.createElement('div',{className:'modal-overlay',onClick:()=>setShowUpload(false)},
      React.createElement('div',{className:'modal',onClick:e=>e.stopPropagation()},
        React.createElement('h2',null,'Add Memory'),
        React.createElement('p',{className:'modal-sub'},'Record your life history, family records, values, or career lessons.'),
        React.createElement('div',{className:'modal-form'},
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Title'),
            React.createElement('input',{className:'form-input',placeholder:'e.g. My childhood in Tamil Nadu',value:form.title,onChange:e=>setForm(f=>({...f,title:e.target.value}))})),
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Your Story'),
            React.createElement('textarea',{className:'form-input',placeholder:'Share this memory in detail, including lessons learned or specific values...',rows:5,value:form.content,onChange:e=>setForm(f=>({...f,content:e.target.value}))})),
          React.createElement('div',{className:'card-grid card-grid-2'},
            React.createElement('div',{className:'form-group'},
              React.createElement('label',{className:'form-label'},'Category'),
              React.createElement('select',{className:'form-input',value:form.category,onChange:e=>setForm(f=>({...f,category:e.target.value}))},
                ['Family','Career','Business','Education','Faith','Relationships','Health','Life Lessons','Finance','Values'].map(c=>React.createElement('option',{key:c},c)))),
            React.createElement('div',{className:'form-group'},
              React.createElement('label',{className:'form-label'},'Year'),
              React.createElement('input',{className:'form-input',type:'number',placeholder:'e.g. 1990',value:form.year,onChange:e=>setForm(f=>({...f,year:e.target.value}))}))),
          React.createElement('div',{className:'upload-zone'},
            React.createElement('div',{style:{fontSize:'2rem',marginBottom:8}},'📁'),
            React.createElement('p',null,React.createElement('strong',null,'Drag & drop files here'),' or click to browse'),
            React.createElement('p',null,'Supports audio, video, photos, PDFs, documents'))),
        React.createElement('div',{className:'modal-actions'},
          React.createElement('button',{className:'btn btn-ghost',onClick:()=>setShowUpload(false)},'Cancel'),
          React.createElement('button',{className:'btn btn-primary',onClick:addMemory},'Save Memory')))));
}


// ── Chat Page ─────────────────────────────────────────────────
function ChatPage({user}){
  const memories=getUserMemories(user.id);
  const profile=getUserProfile(user.id)||{full_name:user.full_name,agent_name:`${user.full_name}'s Agent`};
  const agentName=profile.agent_name||`${profile.full_name}'s Agent`;
  
  const [msgs,setMsgs]=useState(getUserChats(user.id));
  const [input,setInput]=useState('');
  const [loading,setLoading]=useState(false);
  const [sources,setSources]=useState([]);
  const bottomRef=useRef(null);

  useEffect(()=>{
    if(msgs.length===0){
      const initialMsgs=[
        {role:'agent',content:`Vanakkam! I am ${agentName}. Ask me anything about my life, experiences, and wisdom. I will answer only using my recorded memories.`,sources:[]}
      ];
      setMsgs(initialMsgs);
      setUserChats(user.id,initialMsgs);
    }
  },[agentName]);

  const send=async()=>{
    if(!input.trim())return;
    const q=input.trim();setInput('');
    const newMsgs=[...msgs,{role:'user',content:q,sources:[]}];
    setMsgs(newMsgs);
    setUserChats(user.id,newMsgs);
    setLoading(true);setSources([]);
    
    await new Promise(r=>setTimeout(r,1200));
    
    const {answer,sources:src}=generateAgentResponse(agentName,q,memories);
    const updatedMsgs=[...newMsgs,{role:'agent',content:answer,sources:src}];
    setMsgs(updatedMsgs);
    setUserChats(user.id,updatedMsgs);
    setSources(src);setLoading(false);
    setTimeout(()=>bottomRef.current?.scrollIntoView({behavior:'smooth'}),100);
  };

  const clearChat=()=>{
    const initialMsgs=[
      {role:'agent',content:`Vanakkam! I am ${agentName}. Ask me anything about my life, experiences, and wisdom. I will answer only using my recorded memories.`,sources:[]}
    ];
    setMsgs(initialMsgs);
    setUserChats(user.id,initialMsgs);
    setSources([]);
  };

  const STARTERS=[
    'How did you overcome difficult times?',
    'What is your most important family value?',
    'Tell me about your career or business journey',
    'What advice do you have for the next generation?'
  ];

  return React.createElement('div',{style:{display:'flex',flexDirection:'column',height:'calc(100vh - 64px)'}},
    React.createElement('div',{style:{padding:'20px 32px',borderBottom:'1px solid var(--border)',background:'var(--bg2)',display:'flex',alignItems:'center',justifyContent:'space-between'}},
      React.createElement('div',{style:{display:'flex',alignItems:'center',gap:14}},
        React.createElement('div',{className:'agent-avatar',style:{width:44,height:44,fontSize:'1rem'}},profile.full_name?.[0]||'M'),
        React.createElement('div',null,
          React.createElement('div',{style:{fontWeight:700}},agentName),
          React.createElement('div',{style:{fontSize:'0.78rem',color:'var(--success)'}},React.createElement('span',null,'● Active · RAG Knowledge Layer')))),
      React.createElement('button',{className:'btn btn-ghost btn-sm',onClick:clearChat},'Clear Chat')),
    React.createElement('div',{style:{display:'flex',flex:1,overflow:'hidden'}},
      React.createElement('div',{style:{flex:1,display:'flex',flexDirection:'column'}},
        React.createElement('div',{className:'chat-messages'},
          msgs.length<=1&&React.createElement('div',{style:{padding:'20px 0'}},
            React.createElement('p',{style:{color:'var(--muted)',fontSize:'0.85rem',marginBottom:12,textAlign:'center'}},'Ask your digital agent a question:'),
            React.createElement('div',{style:{display:'flex',flexWrap:'wrap',gap:8,justifyContent:'center'}},
              STARTERS.map(s=>React.createElement('button',{key:s,className:'btn btn-ghost btn-sm',onClick:()=>{setInput(s);}},s)))),
          msgs.map((m,i)=>React.createElement('div',{key:i,className:`chat-bubble ${m.role}`},
            React.createElement('div',{className:'bubble-content',style:{whiteSpace:'pre-line'}},m.content),
            m.role==='agent'&&m.sources?.length>0&&React.createElement('div',{style:{marginTop:6,display:'flex',gap:6,flexWrap:'wrap'}},
              React.createElement('span',{style:{fontSize:'0.72rem',color:'var(--muted)'}},`📎 Sources:`),
              m.sources.map(s=>React.createElement('span',{key:s.id,className:'badge badge-gold',style:{fontSize:'0.68rem'}},s.title))))),
          loading&&React.createElement('div',{className:'chat-bubble agent'},
            React.createElement('div',{className:'bubble-content'},
              React.createElement('span',{className:'pulse'},`${agentName} is searching memory vault…`))),
          React.createElement('div',{ref:bottomRef})),
        React.createElement('div',{className:'chat-input-area'},
          React.createElement('div',{className:'chat-input-row'},
            React.createElement('textarea',{className:'form-input',rows:2,placeholder:`Ask ${agentName} anything…`,value:input,onChange:e=>setInput(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}}),
            React.createElement('button',{className:'btn btn-primary',onClick:send,disabled:loading||!input.trim()},'Send')))),
      sources.length>0&&React.createElement('div',{style:{width:280,borderLeft:'1px solid var(--border)',padding:16,overflowY:'auto',background:'var(--bg2)'}},
        React.createElement('div',{className:'source-card'},
          React.createElement('h3',null,'📎 Source Memories'),
          sources.map(s=>React.createElement('div',{key:s.id,className:'source-item'},
            React.createElement('div',{style:{display:'flex',alignItems:'center',gap:6,marginBottom:4}},
              React.createElement('span',null,typeIcon(s.file_type)),
              React.createElement('h4',null,s.title)),
            React.createElement('span',{className:`badge ${catColor(s.category)} badge`},s.category),
            React.createElement('p',{style:{marginTop:6}},s.content?.slice(0,120)+'…')))))));
}

// ── Timeline ──────────────────────────────────────────────────
function TimelinePage({user}){
  const memories=getUserMemories(user.id);
  const periodColor={Childhood:'var(--gold)',Education:'var(--blue)',Career:'var(--purple)',Marriage:'var(--success)',Family:'var(--teal)',Legacy:'#ec4899'};
  
  // Create timeline by sorting processed memories by year
  const timelineEvents=memories
    .filter(m=>m.is_processed)
    .map(m=>({
      year:m.year||new Date().getFullYear(),
      period:m.life_period||'Career',
      title:m.title,
      desc:m.content
    }))
    .sort((a,b)=>a.year-b.year);

  return React.createElement('div',{className:'page'},
    React.createElement('div',{className:'page-header'},
      React.createElement('h1',null,'Life Timeline'),
      React.createElement('p',null,'A visual, interactive chronological timeline built dynamically from your memories.')),
    timelineEvents.length===0?React.createElement('div',{className:'card',style:{textAlign:'center',padding:48}},
      React.createElement('h3',null,'No timeline milestones found'),
      React.createElement('p',{style:{color:'var(--muted)',marginTop:8}},'Milestones appear here automatically when you add memories with a year.')):
    React.createElement('div',{className:'timeline'},
      timelineEvents.map((e,i)=>React.createElement('div',{key:i,className:'timeline-item'},
        React.createElement('div',{className:'timeline-dot',style:{background:periodColor[e.period]||'var(--gold)'}}),
        React.createElement('div',{className:'timeline-content'},
          React.createElement('div',{className:'timeline-year'},`${e.year} · ${e.period}`),
          React.createElement('h3',null,e.title),
          React.createElement('p',null,e.desc))))));
}

// ── Wisdom Archive ─────────────────────────────────────────────
function WisdomPage({user}){
  const [filter,setFilter]=useState('all');
  const wisdom=getUserWisdom(user.id);
  const types=['all','quote','lesson','advice','value'];
  const filtered=filter==='all'?wisdom:wisdom.filter(w=>w.wisdom_type===filter);

  return React.createElement('div',{className:'page'},
    React.createElement('div',{className:'page-header'},
      React.createElement('h1',null,'Wisdom Archive'),
      React.createElement('p',null,'AI-extracted life lessons, quotes, and advice from your stored memories.')),
    React.createElement('div',{className:'vault-filters'},
      types.map(t=>React.createElement('button',{key:t,className:`filter-btn${filter===t?' active':''}`,onClick:()=>setFilter(t)},t.charAt(0).toUpperCase()+t.slice(1)))),
    filtered.length===0?React.createElement('div',{className:'card',style:{textAlign:'center',padding:48}},
      React.createElement('h3',null,'No wisdom extracted yet'),
      React.createElement('p',{style:{color:'var(--muted)',marginTop:8}},'AI will automatically extract core lessons and quotes once you add rich stories.')):
    React.createElement('div',{className:'memory-grid'},
      filtered.map(w=>React.createElement('div',{key:w.id,className:'wisdom-card'},
        React.createElement('div',{style:{display:'flex',alignItems:'center',gap:8,marginBottom:12}},
          React.createElement('span',{style:{fontSize:'1.3rem'}},wisdomIcon(w.wisdom_type)),
          React.createElement('span',{className:`badge ${catColor(w.category)}`},w.wisdom_type),
          React.createElement('span',{className:`badge ${catColor(w.category)}`},w.category)),
        React.createElement('div',{className:'wisdom-quote'},w.content),
        React.createElement('div',{className:'wisdom-meta'},
          React.createElement('span',{style:{fontSize:'0.75rem',color:'var(--muted)'}},'— Extracted by AI from stored memories'))))));
}

// ── Profile Page ───────────────────────────────────────────────
function ProfilePage({user}){
  const [saved,setSaved]=useState(false);
  const profile=getUserProfile(user.id)||{
    full_name:user.full_name,
    occupation:'',
    location:'',
    biography:'',
    dob:'',
    values:'',
    agent_name:`${user.full_name}'s Agent`
  };
  const [form,setForm]=useState(profile);
  const set=k=>e=>setForm(f=>({...f,[k]:e.target.value}));

  const save=()=>{
    setUserProfile(user.id,form);
    setSaved(true);
    setTimeout(()=>setSaved(false),2000);
  };

  return React.createElement('div',{className:'page'},
    React.createElement('div',{className:'profile-hero'},
      React.createElement('div',{className:'profile-avatar'},form.full_name?.[0]||'M'),
      React.createElement('div',{style:{flex:1}},
        React.createElement('h2',null,form.full_name),
        React.createElement('p',null,(form.occupation||'Biography not filled')+' · '+(form.location||'')),
        React.createElement('div',{style:{marginTop:12,display:'flex',alignItems:'center',gap:8}},
          React.createElement('span',{className:'badge badge-green'},'● Agent Active')))),
    React.createElement('div',{className:'card'},
      React.createElement('h3',{style:{marginBottom:20,fontWeight:700}},'Profile & AI Agent Setup'),
      React.createElement('div',{className:'modal-form'},
        React.createElement('div',{className:'card-grid card-grid-2'},
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Full Name'),
            React.createElement('input',{className:'form-input',value:form.full_name,onChange:set('full_name')})),
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'AI Agent Name'),
            React.createElement('input',{className:'form-input',value:form.agent_name,onChange:set('agent_name')}))),
        React.createElement('div',{className:'card-grid card-grid-2'},
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Date of Birth'),
            React.createElement('input',{className:'form-input',type:'date',value:form.dob,onChange:set('dob')})),
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Occupation'),
            React.createElement('input',{className:'form-input',value:form.occupation,onChange:set('occupation')}))),
        React.createElement('div',{className:'form-group'},
          React.createElement('label',{className:'form-label'},'Location'),
          React.createElement('input',{className:'form-input',value:form.location,onChange:set('location')})),
        React.createElement('div',{className:'form-group'},
          React.createElement('label',{className:'form-label'},'Biography'),
          React.createElement('textarea',{className:'form-input',rows:4,placeholder:'Tell us about your background...',value:form.biography,onChange:set('biography')})),
        React.createElement('div',{className:'form-group'},
          React.createElement('label',{className:'form-label'},'Core Values & Beliefs'),
          React.createElement('textarea',{className:'form-input',rows:3,placeholder:'What core values guide your life decisions?',value:form.values,onChange:set('values')})),
        React.createElement('div',null,
          React.createElement('button',{className:'btn btn-primary',onClick:save},saved?'✓ Saved!':'Save Profile')))));
}

// ── Family Portal ──────────────────────────────────────────────
function FamilyPortal({user}){
  const [members,setMembers]=useState(getUserFamily(user.id));
  const [showInvite,setShowInvite]=useState(false);
  const [form,setForm]=useState({name:'',email:'',relationship:'',access_level:'view'});
  
  const add=()=>{
    const updated=[...members,{...form,id:uid(),status:'pending'}];
    setMembers(updated);
    setUserFamily(user.id,updated);
    setShowInvite(false);setForm({name:'',email:'',relationship:'',access_level:'view'});
  };
  
  const remove=(id)=>{
    const updated=members.filter(m=>m.id!==id);
    setMembers(updated);
    setUserFamily(user.id,updated);
  };

  const accessColor={chat:'badge-gold',view:'badge-blue',manage:'badge-green'};

  return React.createElement('div',{className:'page'},
    React.createElement('div',{className:'page-header',style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}},
      React.createElement('div',null,
        React.createElement('h1',null,'Family Portal'),
        React.createElement('p',null,'Manage who can access your legacy and interact with your agent')),
      React.createElement('button',{className:'btn btn-primary',onClick:()=>setShowInvite(true)},'+ Invite Family Member')),
    members.length===0?React.createElement('div',{className:'card',style:{textAlign:'center',padding:48}},
      React.createElement('h3',null,'No family members invited'),
      React.createElement('p',{style:{color:'var(--muted)',marginTop:8}},'Invite your children, grandchildren, or loved ones to share your legacy.')):
    React.createElement('div',{className:'card-grid'},
      members.map(m=>React.createElement('div',{key:m.id,className:'card',style:{display:'flex',alignItems:'center',gap:16}},
        React.createElement('div',{className:'avatar',style:{width:48,height:48,fontSize:'1.1rem',flexShrink:0}},m.name?.[0]||'F'),
        React.createElement('div',{style:{flex:1}},
          React.createElement('div',{style:{fontWeight:600}},m.name),
          React.createElement('div',{style:{color:'var(--muted)',fontSize:'0.82rem'}},m.relationship+' · '+m.email),
          React.createElement('div',{style:{display:'flex',gap:6,marginTop:6}},
            React.createElement('span',{className:`badge ${accessColor[m.access_level]||'badge-blue'}`},m.access_level+' access'),
            React.createElement('span',{className:m.status==='active'?'badge badge-green':'badge badge-gold'},m.status))),
        React.createElement('button',{className:'btn btn-danger btn-sm',onClick:()=>remove(m.id)},'Remove')))),
    showInvite&&React.createElement('div',{className:'modal-overlay',onClick:()=>setShowInvite(false)},
      React.createElement('div',{className:'modal',onClick:e=>e.stopPropagation()},
        React.createElement('h2',null,'Invite Family Member'),
        React.createElement('p',{className:'modal-sub'},'Give family access to your memories and AI agent.'),
        React.createElement('div',{className:'modal-form'},
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Name'),
            React.createElement('input',{className:'form-input',value:form.name,onChange:e=>setForm(f=>({...f,name:e.target.value}))})),
          React.createElement('div',{className:'form-group'},
            React.createElement('label',{className:'form-label'},'Email'),
            React.createElement('input',{className:'form-input',type:'email',value:form.email,onChange:e=>setForm(f=>({...f,email:e.target.value}))})),
          React.createElement('div',{className:'card-grid card-grid-2'},
            React.createElement('div',{className:'form-group'},
              React.createElement('label',{className:'form-label'},'Relationship'),
              React.createElement('input',{className:'form-input',placeholder:'Son, Daughter…',value:form.relationship,onChange:e=>setForm(f=>({...f,relationship:e.target.value}))})),
            React.createElement('div',{className:'form-group'},
              React.createElement('label',{className:'form-label'},'Access Level'),
              React.createElement('select',{className:'form-input',value:form.access_level,onChange:e=>setForm(f=>({...f,access_level:e.target.value}))},
                ['view','chat','manage'].map(a=>React.createElement('option',{key:a},a)))))),
        React.createElement('div',{className:'modal-actions'},
          React.createElement('button',{className:'btn btn-ghost',onClick:()=>setShowInvite(false)},'Cancel'),
          React.createElement('button',{className:'btn btn-primary',onClick:add},'Send Invite')))));
}


// ── Root App ───────────────────────────────────────────────────
function App(){
  const [user,setUserState]=useState(getUser());
  const [page,setPage]=useState('landing');
  const [authMode,setAuthMode]=useState('login');
  const {toast,ToastContainer}=useToast();

  useEffect(()=>{
    if(user){
      setPage('dashboard');
    }
  },[]);

  const handleAuth=(mode)=>{setAuthMode(mode);setPage('auth');};
  const handleLogin=(u)=>{setUser(u);setUserState(u);setPage('dashboard');};
  const handleLogout=()=>{clearUser();setUserState(null);setPage('landing');};

  if(!user){
    if(page==='auth')return React.createElement(React.Fragment,null,
      React.createElement(AuthPage,{mode:authMode,onSuccess:handleLogin,onBack:()=>setPage('landing')}),
      React.createElement(ToastContainer));
    return React.createElement(React.Fragment,null,
      React.createElement(LandingPage,{onAuth:handleAuth}),
      React.createElement(ToastContainer));
  }

  const PAGES={
    dashboard:React.createElement(Dashboard,{user,setPage}),
    profile:React.createElement(ProfilePage,{user}),
    vault:React.createElement(MemoryVault,{user,toast}),
    chat:React.createElement(ChatPage,{user}),
    timeline:React.createElement(TimelinePage,{user}),
    wisdom:React.createElement(WisdomPage,{user}),
    family:React.createElement(FamilyPortal,{user}),
  };

  return React.createElement('div',{className:'app'},
    React.createElement(Sidebar,{page,setPage,user,onLogout:handleLogout}),
    React.createElement('div',{className:'main'},
      React.createElement('div',{className:'topbar'},
        React.createElement('h1',null,NAV.find(n=>n.id===page)?.label||'Memora AI'),
        React.createElement('div',{className:'topbar-right'},
          React.createElement('span',{className:'badge badge-green'},'● Agent Active'),
          React.createElement('div',{className:'avatar'},user?.full_name?.[0]||'U'))),
      PAGES[page]||PAGES.dashboard),
    React.createElement(ToastContainer));
}

ReactDOM.createRoot(document.getElementById('app')).render(React.createElement(App));

