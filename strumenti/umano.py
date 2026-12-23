"""Costruisce il corpo umano di Ferrocorpo dalla base anatomica MakeHuman (CC0) nella posa di riposo del motore."""
from mh import *
MIX.update({'torso/torso-vshape-incr':.35,'torso/torso-muscle-pectoral-incr':.35,'torso/torso-muscle-dorsi-incr':.5,'stomach/stomach-tone-incr':.6})
for s in 'lr':MIX.update({f'armslegs/{s}-upperarm-muscle-incr':.3,f'armslegs/{s}-upperarm-shoulder-muscle-incr':.3,f'armslegs/{s}-lowerarm-muscle-incr':.35,f'armslegs/{s}-upperleg-muscle-incr':.3,f'armslegs/{s}-lowerleg-muscle-incr':.3})
SIDE=['cl','dh','dl','ua','el','fa','fd','wr','ha','gh','hp','th','kn','sh','ft','to']
BONES=['pelvis','abd','chest','nek','head']+[b+'l' for b in SIDE]+[b+'r' for b in SIDE];BI={b:i for i,b in enumerate(BONES)}
nz=lambda v:v/np.linalg.norm(v)
def base(pos,down,front):
    y=-nz(down);z=nz(front-y*np.dot(front,y));M=np.eye(4);M[:3,0]=np.cross(y,z);M[:3,1]=y;M[:3,2]=z;M[:3,3]=pos;return M
def tr(p):M=np.eye(4);M[:3,3]=p;return M
def inserisci(S,E,W,lu,lf): # polo del gomito/ginocchio
    a=nz(W-S);v=(E-S)-a*np.dot(E-S,a);return nz(v)
AFF=lambda p:np.asarray(p)*.1+np.array([0,.8734,.004])
def ossa(B): # sistemi di riferimento MH (metri) e di riposo del motore
    j=lambda n,i=0:AFF(B[n][i])
    M={};R={}
    for b,p in(('pelvis',(0,1,0)),('abd',(0,1.1,0)),('chest',(0,1.2,0)),('nek',(0,1.545,0)),('head',(0,1.645,.03))):M[b]=R[b]=tr(p)
    S,E,W=j('upperarm01.L'),j('lowerarm01.L'),j('wrist.L');H,K,A=j('upperleg01.L'),j('lowerleg01.L'),j('foot.L')
    k=j('finger3-1.L');i,m=j('finger2-1.L'),j('finger5-1.L');dn=nz(k-W);palm=nz(np.cross(i-m,dn));
    # verso del palmo: le dita si piegano verso il palmo
    tip=j('finger3-3.L',1);palm=palm*np.sign(np.dot(palm,(tip-k)-dn*np.dot(tip-k,dn)))
    ep=-inserisci(S,E,W,1,1);kp=inserisci(H,K,A,1,1);print('polo gomito',(-ep).round(2),'ginocchio',kp.round(2),'palmo',palm.round(2),'dita',dn.round(2))
    if kp[2]<.7:kp=np.array([.1,0,1.])
    toe=j('toe2-3.L',1);fz=nz((toe-A)*np.array([1,0,1]));ball=j('toe2-1.L')
    s=np.array([.185,1.44,0]);e=s+.29*nz(E-S);w=e+.27*nz(W-E);h=np.array([.095,1,0]);kk=h+.43*nz(K-H);a=kk+.43*nz(A-K)
    for n,mp,rp,d,f in(('ua',S,s,E-S,ep),('fa',E,e,W-E,ep),('ha',W,w,dn,palm),('th',H,h,K-H,kp),('sh',K,kk,A-K,kp)):M[n+'l']=base(mp,d,f);R[n+'l']=base(rp,d,f)
    M['ftl']=base(A,np.array([0,-1.,0]),fz);R['ftl']=base(a,np.array([0,-1.,0]),fz)
    q=np.linalg.inv(M['ftl'])@np.r_[ball,1];sc={'ual':.29/np.linalg.norm(E-S),'fal':.27/np.linalg.norm(W-E),'thl':.43/np.linalg.norm(K-H),'shl':.43/np.linalg.norm(A-K)}
    sole=A[1]-(-8.181*.1+.8734);sc['ftl']=.08/sole
    T={b:np.eye(4) for b in BONES[:5]}
    for n in('ual','fal','hal','thl','shl','ftl'):
        l=sc.get(n,1.);w_=1.04 if n in('ual','fal') else .95 if n=='hal' else 1.;D=np.diag([w_,l if n!='hal' else .95,w_,1]);T[n]=R[n]@D@np.linalg.inv(M[n])
    T['cll']=tr(s-S);T['dhl']=(T['cll']+T['ual'])/2;T['dll']=T['ual'];T['ell']=(T['ual']+T['fal'])/2;T['fdl']=T['fal'];T['wrl']=(T['fal']+T['hal'])/2;T['ghl']=(np.eye(4)+T['thl'])/2;T['hpl']=T['thl'];T['knl']=(T['thl']+T['shl'])/2;T['tol']=T['ftl']
    q[:3]*=np.array([1,sc['ftl'],1]);bp=(R['ftl']@np.r_[q[0],-.062,q[2],1])[:3]
    # riposo degli ausiliari
    def at(n,p):X=R[n].copy();X[:3,3]=p;return X
    R['cll']=tr((.025,1.455,.03));R['dhl']=R['dll']=R['ual'];R['ell']=R['fal'];R['fdl']=at('fal',w);R['wrl']=R['hal'];R['ghl']=R['hpl']=R['thl'];R['knl']=R['shl'];R['tol']=at('ftl',bp)
    X=np.diag([-1.,1,1,1])
    for b in SIDE:R[b+'r']=X@R[b+'l']@X;T[b+'r']=X@T[b+'l']@X
    print('scale',{k:round(v,3) for k,v in sc.items()},'avampiede',q.round(3))
    return R,T
def mappa(n): # osso MH -> [(osso mio, quota)]
    s=n[-1].lower() if n[-2:] in('.L','.R') else '';b=n[:-2] if s else n
    if b in('root','pelvis'):return[('pelvis',1)]
    if b=='spine05':return[('pelvis',.55),('abd',.45)]
    if b=='spine04':return[('abd',1)]
    if b=='spine03':return[('abd',.4),('chest',.6)]
    if b in('spine02','spine01','breast'):return[('chest',1)]
    if b=='neck01':return[('chest',.55),('nek',.45)]
    if b=='neck02':return[('nek',1)]
    if b=='neck03':return[('nek',.6),('head',.4)]
    if b=='clavicle':return[('chest',.45),('cl'+s,.55)]
    if b=='shoulder01':return[('cl'+s,1)]
    if b=='upperarm01':return[('dl'+s,1)]
    if b=='upperarm02':return[('ua'+s,1)]
    if b=='lowerarm01':return[('fa'+s,1)]
    if b=='lowerarm02':return[('fd'+s,1)]
    if b=='wrist' or b.startswith('finger') or b.startswith('metacarpal'):return[('ha'+s,1)]
    if b=='upperleg01':return[('hp'+s,1)]
    if b=='upperleg02':return[('th'+s,1)]
    if b.startswith('lowerleg'):return[('sh'+s,1)]
    if b=='foot':return[('ft'+s,1)]
    if b.startswith('toe'):return[('to'+s,1)]
    return[('head',1)]
def pesi16(n):
    W=np.zeros((n,len(BONES)))
    for b,L in pesi().items():
        for v,w in L:
            for c,k in mappa(b):W[int(v),BI[c]]+=w*k
    return W/np.maximum(W.sum(1,keepdims=True),1e-9)
def mezzi(W): # articolazioni: osso intermedio a metà piega
    W=W.copy()
    for s in 'lr':
        for A,c,m in((['chest','cl'+s],['dl'+s,'ua'+s],'dh'+s),(['dl'+s,'ua'+s],['fa'+s,'fd'+s],'el'+s),(['fa'+s,'fd'+s],['ha'+s],'wr'+s),(['pelvis','abd'],['hp'+s,'th'+s],'gh'+s),(['hp'+s,'th'+s],['sh'+s],'kn'+s)):
            ia=[BI[x] for x in A];ic=[BI[x] for x in c];wa=W[:,ia].sum(1);wc=W[:,ic].sum(1);t=wc/np.maximum(wa+wc,1e-9);ka=np.clip(1-2*t,0,1)/np.maximum(1-t,1e-6);kc=np.clip(2*t-1,0,1)/np.maximum(t,1e-6);ok=(wa>1e-4)&(wc>1e-4)
            tot=wa+wc;na=W[:,ia]*ka[:,None];nc=W[:,ic]*kc[:,None];W[np.ix_(ok,ia)]=na[ok];W[np.ix_(ok,ic)]=nc[ok];W[ok,BI[m]]+=(tot-na.sum(1)-nc.sum(1))[ok]
    return W
def suddividi(V,F,A): # Catmull-Clark su quadrilateri, attributi lineari
    n=len(V);fc=V[F].mean(1);fa=A[F].mean(1);E=np.sort(np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2),1);u,ix=np.unique(E,axis=0,return_inverse=True);ix=ix.reshape(-1,4);m=len(u);fidx=np.repeat(np.arange(len(F)),4)
    cnt=np.bincount(ix.ravel(),minlength=m);fs=np.zeros((m,3));np.add.at(fs,ix.ravel(),fc[fidx]);mid=V[u].mean(1);bd=cnt!=2;ep=np.where(bd[:,None],mid,(mid*2+fs)/4);ea=A[u].mean(1)
    val=np.bincount(F.ravel(),minlength=n);Q=np.zeros((n,3));np.add.at(Q,F.ravel(),fc[fidx]);ne=np.bincount(u.ravel(),minlength=n);Rm=np.zeros((n,3));np.add.at(Rm,u[:,0],mid);np.add.at(Rm,u[:,1],mid)
    k=np.maximum(val,1)[:,None];Vn=(Q/k+2*Rm/np.maximum(ne,1)[:,None]+(k-3)*V)/k
    bv=np.zeros(n,bool);bv[u[bd].ravel()]=1;S=np.zeros((n,3));c=np.zeros(n);
    for a,b in((0,1),(1,0)):np.add.at(S,u[bd][:,a],V[u[bd][:,b]]);np.add.at(c,u[bd][:,a],1)
    Vn[bv]=(V[bv]*6+S[bv]*2/np.maximum(c[bv],1)[:,None])/8
    fi=n+m+np.arange(len(F));ei=n+ix;q=np.stack([np.stack([F[:,i],ei[:,i],fi,ei[:,i-1]],1) for i in range(4)],1).reshape(-1,4)
    return np.concatenate([Vn,ep,fc]),q,np.concatenate([A,ea,fa])
def tri(F):return np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]])
def normali(V,F):
    f=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V)
    for i in range(3):np.add.at(N,F[:,i],f)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def deforma(V,W,T):
    M=np.einsum('vb,bij->vij',W,np.stack([T[b] for b in BONES]));return np.einsum('vij,vj->vi',M,np.c_[V,np.ones(len(V))])[:,:3]
def dita(v,u,B,R,T,mano): # posa delle dita: direzione voluta di ogni falange nel sistema della mano
    PW=pesi();v=v.copy();H=R['hal'];Hi=np.linalg.inv(H);loc=lambda p:(Hi@T['hal']@np.r_[AFF(p),1])[:3];pos={int(k):i for i,k in enumerate(u)};c=lambda a,x:nz(np.array([x,-np.cos(np.radians(a)),np.sin(np.radians(a))]))
    def rot(a,b):
        a,b=nz(a),nz(b);k=np.cross(a,b);C=np.dot(a,b);K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+K+K@K/(1+C)
    xs={2:.10,3:.0,4:-.07,5:-.14}
    tgt={i:([c(57+3*(i==5),xs[i]),c(124+6*(i==5),xs[i]*.2),c(200+8*(i==5),0)] if mano=='pugno' else [c(3,xs[i]*1.3),c(8,xs[i]*1.3),c(13,xs[i]*1.3)]) for i in(2,3,4,5)}
    tgt[1]=[nz(np.array([.42,-.62,.66])),nz(np.array([-.35,-.5,.78])),nz(np.array([-.9,-.42,.05]))] if mano=='pugno' else [nz(np.array([.72,-.6,.36])),nz(np.array([.5,-.86,.12])),nz(np.array([.38,-.92,.05]))]
    L=np.c_[v,np.ones(len(v))]@Hi.T;L=L[:,:3];W=np.zeros(len(v));N=np.zeros_like(L)
    for i in range(1,6):
        Rk=np.eye(3);p0=loc(B[f'finger{i}-1.L'][0]);q=p0.copy()
        for j in range(1,4):
            a,b=loc(B[f'finger{i}-{j}.L'][0]),loc(B[f'finger{i}-{j}.L'][1]);Rk=rot(Rk@(b-a),tgt[i][j-1])@Rk
            for vi,w in PW[f'finger{i}-{j}.L']:
                k=pos.get(int(vi));
                if k is not None:N[k]+=w*(Rk@(L[k]-a)+q);W[k]+=w
            q=q+Rk@(b-a)
    L=N+L*(1-W)[:,None];r=v.copy();s=W>1e-6;r[s]=(np.c_[L[s],np.ones(s.sum())]@H.T)[:,:3];return r
def corpo(giri=1,mano=None):
    V,UV,G=carica(MIX);B=giunti(V);R,T=ossa(B);W=pesi16(len(V))
    F=np.array([[c[0]-1 for c in f] for f in G['body']]);u,ix=np.unique(F,return_inverse=True);F=ix.reshape(-1,4)
    occhi={s:(AFF(V[np.unique([c[0]-1 for f in G[f'helper-{s}-eye'] for c in f])])) for s in 'lr'}
    v=AFF(V[u]);w=W[u];v=deforma(v,w,T)
    if mano:v=dita(v,u,B,R,T,mano)
    for _ in range(giri):v,F,w=suddividi(v,F,w)
    return v,F,w,R,T,occhi,V,G
if __name__=='__main__':
    v,F,w,R,T,oc,V,G=corpo(1);print(v.shape,F.shape,v.min(0),v.max(0));print({k:(x.mean(0).round(4),np.ptp(x,0).round(4)) for k,x in oc.items()})
    x=v[:,0];from scipy.spatial import cKDTree;d,_=cKDTree(v*[-1,1,1]).query(v);print('simmetria',d.max(),(abs(x)<1e-6).sum(),'pesi',(mezzi(w)>.01).sum(1).max())
    np.savez('/tmp/c.npz',v=v,F=tri(F));print({k:R[k][:3,3].round(3).tolist() for k in R if k[-1]!='r'})
