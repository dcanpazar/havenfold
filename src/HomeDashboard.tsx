import {useEffect,useState,type FormEvent} from 'react';
import {Home,Plus,ArrowRight} from 'lucide-react';
import {errorMessage,useFurniture} from './FurnitureContext';
import {claimPendingPlan,hasPendingPlan,joinHome,signIn,signOut,signUp} from './sharedHome';
import './dashboard.css';
import {Logo} from './Logo';

export function HomeDashboard({onCreate}:{onCreate:()=>void}){
  const {configured,authReady,session,homes,homesLoading,setHomeId,refreshHomes,error,setError}=useFurniture();
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [invite,setInvite]=useState('');
  const [pending,setPending]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    if(!session){setPending(false);return}
    let active=true;
    void hasPendingPlan().then(value=>{if(active)setPending(value)}).catch(e=>{if(active)setError(errorMessage(e))});
    return ()=>{active=false};
  },[session?.user.id,setError]);
  const run=async(action:()=>Promise<void>)=>{
    setBusy(true);setError('');setNotice('');
    try{await action()}catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  };
  const authenticate=(create:boolean)=>void run(async()=>{
    if(create){
      const session=await signUp(email.trim(),password);
      if(!session)setNotice('Check your email to confirm your account, then sign in.');
    }else await signIn(email.trim(),password);
    setPassword('');
  });
  const submit=(event:FormEvent)=>{event.preventDefault();authenticate(false)};
  return <div className="dashboard">
    <div className="dashboard-brand"><Logo/><strong>Havenfold</strong>{session&&<button disabled={busy} onClick={()=>void run(signOut)}>Sign out</button>}</div>
    {!authReady?<div className="dashboard-loading">Loading…</div>:!session?<main className="login-card">
      <h1>Welcome home.</h1>
      {!configured?<p>Configure Supabase before signing in. See the project setup instructions.</p>:<form onSubmit={submit}>
        <label>Email<input type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
        <label>Password<input type="password" autoComplete="current-password" minLength={6} value={password} onChange={event=>setPassword(event.target.value)} required/></label>
        {error&&<p className="dashboard-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
        <button className="primary" disabled={busy}>Sign in</button>
        <button type="button" className="secondary-button" disabled={busy||!email.trim()||password.length<6} onClick={()=>authenticate(true)}>Create account</button>
      </form>}
    </main>:<main className="homes-dashboard">
      <div className="homes-heading"><h1>Your homes</h1><button className="primary" onClick={onCreate}><Plus size={17}/> Draw a home</button></div>
      {error&&<p className="dashboard-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
      {pending&&<div className="pending-home"><div><strong>Your apartment is ready</strong><p>Save your existing plan to this account.</p></div><button className="primary" disabled={busy} onClick={()=>void run(async()=>{const home=await claimPendingPlan();setPending(false);await refreshHomes();setHomeId(home.id)})}>Save apartment</button></div>}
      {homesLoading?<p>Loading homes…</p>:homes.length?<div className="home-cards">{homes.map(home=><button key={home.id} className="home-card" onClick={()=>{setError('');setHomeId(home.id)}}><span className="home-card-icon"><Home size={22}/></span><strong>{home.name}</strong><ArrowRight size={17}/></button>)}</div>:<div className="homes-empty"><Home size={26}/><strong>No homes yet</strong><span>Draw a home or join one with an invitation.</span></div>}
      <details className="join-home"><summary>Join with an invitation</summary><div className="join-controls"><label>Invitation code<input value={invite} onChange={event=>setInvite(event.target.value)} placeholder="Paste invitation code"/></label><button className="secondary-button" disabled={busy||!invite.trim()} onClick={()=>void run(async()=>{const home=await joinHome(invite.trim());await refreshHomes();setHomeId(home.id);setInvite('')})}>Join</button></div></details>
    </main>}
  </div>;
}
