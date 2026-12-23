"""Prepara i dati del modello per l'app: metà sinistra di pelle, mani, pantaloncini e muscoli (l'app specchia la destra)."""
import pickle,base64,sys
from umano import *
from muscoli_u import lisci
from scipy.spatial import cKDTree
import trimesh,fast_simplification as fs
from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
rng=np.random.default_rng(3);sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
out,_v,F,_w,R,oc,g=pickle.load(open('/tmp/m2.pkl','rb'));MUS=['petto','dorsali','trapezio','spalle','bicipiti','tricipiti','avambracci','addome','obliqui','lombari','glutei','quadricipiti','femorali','polpacci','adduttori'];GI={m:i for i,m in enumerate(MUS)};GI.update(altro=15,tendine=16,osso=17)
vo,F,w,R,T,oc,Vm,G=corpo(1,'aperta');vp=corpo(1,'pugno')[0];Tr=tri(F);w/=w.sum(1,keepdims=True);nv=len(vo);n0=normali(vo,Tr);X1=np.array([-1.,1,1])
_s=set();out=[x for x in out if not x[1].startswith('right') and 'hippoc' not in x[1] and not (x[1] in _s or _s.add(x[1]))]
# --- definizione muscolare sulla pelle
SP=[];SG=[]
for gg,nm,p,f,W in out:
    if gg=='osso' and not any(k in nm for k in('stern','clav','patella','tibia')):continue
    a=np.linalg.norm(np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]),axis=1)/2;k=max(50,int(a.sum()/4e-6));i=rng.choice(len(f),k,p=a/a.sum());u=rng.random((k,2));fl=u.sum(1)>1;u[fl]=1-u[fl];SP.append(p[f[i,0]]+(p[f[i,1]]-p[f[i,0]])*u[:,:1]+(p[f[i,2]]-p[f[i,0]])*u[:,1:]);SG.append(np.full(k,GI[gg]))
SP=np.concatenate(SP);SG=np.concatenate(SG);tS=cKDTree(SP)
ex=w[:,[BI[b] for b in('head','hal','ftl','tol','wrl')]].sum(1);su=np.where((vo[:,0]>-1e-6)&(ex<.5))[0];g=np.full(nv,np.nan);mi=np.full(nv,-1);l=su.copy()
for q in np.arange(.05,-.07,-.0015):
    d,j=tS.query(vo[l]+n0[l]*q,distance_upper_bound=.003);h=np.isfinite(d);g[l[h]]=q;mi[l[h]]=SG[j[h]];l=l[~h]
ok=np.isfinite(g);gm=np.where(ok,np.clip(g,-.03,.03),0.);M=lisci(np.c_[gm,ok+1e-6],Tr,nv,40);G0=M[:,0]/M[:,1];h=np.where(ok,g-G0,0);h=np.clip(h,-.007,.008);h=lisci(h,Tr,nv,3)
rilievo=.72*h*(1-sm(.1,.5,ex))
Bm=giunti(Vm);nip=AFF(Bm['breast.L'][1]);rilievo*=sm(.012,.05,np.sqrt((vo[:,0]-nip[0])**2+(vo[:,1]-nip[1])**2))+(vo[:,2]<.03)*1.;rilievo=np.clip(rilievo,-.0063,.0072)
# specchia il rilievo a destra
t=cKDTree(vo);_,mr=t.query(vo*X1);r=np.where(vo[:,0]>=-1e-6,rilievo,rilievo[mr])
def pelle(v):return v+n0*r[:,None]
va,vb=pelle(vo),pelle(vp);na,nb=normali(va,Tr),normali(vb,Tr)
# --- muscoli sotto la pelle: abbassa quel che sporge
tv=cKDTree(va)
for x in out:
    for _ in range(3):
        d,j=tv.query(x[2],k=6);q=1/(d+.003)**2;q/=q.sum(1,keepdims=True);s=np.sum(np.sum((x[2][:,None]-va[j])*na[j],-1)*q,1);nn=(na[j]*q[...,None]).sum(1);over=np.clip(s+(.0055 if x[0]=='osso' else .0024),0,.03);over=lisci(over,x[3],len(over),3);x[2]=x[2]-nn*over[:,None]
# --- maschere dei gruppi sulla pelle
GW=np.zeros((nv,18));k=mi>=0;GW[np.where(k)[0],mi[k]]=1;dd,jj=tv.query(va[(mi<0)&(vo[:,0]>=-1e-6)&(ex<.5)],k=1)
GW=lisci(GW,Tr,nv,5);GW=np.where((vo[:,0]>=-1e-6)[:,None],GW,GW[mr]);mus=GW[:,:15]
_b=sm(.062,.045,np.abs(vo[:,0]))*sm(.955,.99,vo[:,1])*sm(1.36,1.3,vo[:,1])*(vo[:,2]<.0)*(ex<.5);mus[:,9]=np.maximum(mus[:,9],_b);mus[:,2]*=1-_b*(vo[:,1]<1.24) # gli erettori stanno sotto la fascia dorsale
# --- colore
x,y,z=np.abs(va[:,0]),va[:,1],va[:,2];C=np.ones((nv,3));mix=lambda c,k:C*(1-k[:,None])+np.array(c)*k[:,None]
hd=w[:,BI['head']]+w[:,BI['nek']]
noise=lambda f,s:np.sin(va[:,0]*f+s)*np.sin(va[:,1]*f*1.13+s*2)*np.sin(va[:,2]*f*.91+s*3)
C=mix((1.07,.9,.86),.6*sm(.6,1,w[:,BI['hal']]));
for b,rad in(('fal',.055),('shl',.06)):
    p=R[b][:3,3]+(np.array([0,0,-.04]) if b=='fal' else np.array([0,-.0,.05]));C=mix((1.08,.86,.8),.55*np.exp(-(((va*np.array([1,1,1])-p)**2).sum(1)/rad**2))+.55*np.exp(-(((va*X1-p)**2).sum(1)/rad**2)))
face=hd>.5
C=mix((1.1,.84,.78),.55*np.exp(-(((x-.045)/.018)**2+((y-1.655)/.016)**2+((z-.13)/.05)**2))*face+.5*np.exp(-((x/.014)**2+((y-1.662)/.012)**2+((z-.175)/.03)**2))*face)
lip=np.exp(-((x/.021)**4+((y-1.6345)/.0068)**4))*sm(.145,.15,z)*face;
beard=sm(1.655,1.635,y)*sm(1.566,1.588,y+.0*z)*sm(.052,.09,z+.45*(1.64-y))*face*(1-np.clip(lip*1.3,0,1));
# capelli corti: attaccatura, basette sfumate, volume
hl=np.interp(z,[-.12,-.04,.02,.05,.075,.11,.135],[1.60,1.62,1.685,1.70,1.745,1.768,1.772])+.004*noise(160,1);hl+=np.where((z>.02)&(x<.045)&(z<.11),0,0)
orec=np.exp(-(((x-.082)/.016)**2+((y-1.683)/.036)**2+((z-.045)/.028)**2))
cap=sm(-.004,.006,y-hl)*face*(1-sm(.35,.6,orec));lung=cap*(.0015+.0085*sm(1.735,1.79,y)+.0035*sm(.05,.12,z)*sm(1.75,1.78,y))*(1+.1*noise(150,.5));C=mix((.13,.085,.06),cap*(.72+.28*sm(1.70,1.75,y)))
# sopracciglia e ciglia
by=1.7125+.0045*np.sin(np.clip((x-.014)/.04,0,1)*np.pi*.8)-.0*x;br=sm(.0042,.0022,np.abs(y-by))*sm(.011,.015,x)*sm(.054,.047,x)*sm(.13,.14,z+.35*np.maximum(x-.03,0)*1.)*face;
eo=np.array(oc['l'].mean(0));re=np.sqrt(((x-eo[0])/1.0)**2+((y-eo[1])/.62)**2);lash=sm(.0165,.0145,re)*sm(.0105,.0125,re)*face*(z>eo[2]);
va=va+na*lung[:,None];vb=vb+na*lung[:,None]
# capezzoli, unghie
pe=np.where((vo[:,0]>0)&(y>1.25)&(y<1.4)&(x>.06)&(x<.14))[0]
E0=None
ti=B_=None
Bm=giunti(Vm);nip=AFF(Bm['breast.L'][1]) if 'breast.L' in Bm else None;print('capezzolo',nip)
nl=va[np.argmin(((va-nip)**2).sum(1))];C=mix((.78,.5,.44),.8*sm(.0125,.009,np.sqrt((x-nl[0])**2+(y-nl[1])**2))*(z>.05))
# --- occlusione ambientale
dirs=rng.normal(size=(96,3));dirs/=np.linalg.norm(dirs,axis=1,keepdims=True)
def ao(P,N,mesh,dist=.35):
    ri=RI(mesh);o=np.zeros(len(P));tot=np.zeros(len(P))
    for d in dirs:
        c=N@d;i=np.where(c>.05)[0];ix=ri.intersects_first(P[i]+N[i]*.0012,np.tile(d,(len(i),1)));o[i]+=c[i]*(ix<0);tot[i]+=c[i]
    return o/np.maximum(tot,1e-6)
A=ao(va,na,trimesh.Trimesh(va,Tr,process=False));A=lisci(A,Tr,nv,1)
def taglia(V,Fc,At,s): # tiene la parte con s>=0
    k=s[Fc]>=0;c=k.sum(1);fo=[Fc[c==3]];V=list(V);At=list(At);cache={}
    def cut(a,b):
        q=(min(a,b),max(a,b))
        if q not in cache:t=s[a]/(s[a]-s[b]);V.append(V[a]+(V[b]-V[a])*t);At.append(At[a]+(At[b]-At[a])*t);cache[q]=len(V)-1
        return cache[q]
    nw=[]
    for f in Fc[(c==1)|(c==2)]:
        kk=s[f]>=0;i=int(np.argmax(kk)) if kk.sum()==1 else int(np.argmin(kk));a,b,d=f[i],f[(i+1)%3],f[(i+2)%3]
        if kk.sum()==1:nw.append((a,cut(a,b),cut(a,d)))
        else:p,q=cut(a,b),cut(a,d);nw+=[(p,b,d),(p,d,q)]
    return compatta(np.array(V),np.concatenate([fo[0]]+([np.array(nw)] if nw else [])),np.array(At))
def compatta(V,Fc,At):u,ix=np.unique(Fc,return_inverse=True);return V[u],ix.reshape(-1,3),At[u]
def stagna(V):return np.where(np.abs(V[:,:1])<2e-5,np.c_[np.zeros(len(V)),V[:,1:]],V)
dati={}
def pack(nm,V,N,Fc,W,U,C4):
    lo=V.min(0);s=float((V.max(0)-lo).max());b=lambda a:base64.b64encode(a.tobytes()).decode()
    W=W/W.sum(1,keepdims=True);o=np.argsort(-W,1)[:,:4];q=np.take_along_axis(W,o,1);q/=q.sum(1,keepdims=True);q8=np.round(q*255).astype(int);q8[:,0]+=255-q8.sum(1);N=np.where(np.abs(V[:,:1])<1e-7,np.c_[np.zeros(len(N)),N[:,1:]],N);N=N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    # ordina i vertici per compressione e cache
    dati[nm]=dict(n=len(V),t=len(Fc),lo=[round(float(a),6) for a in lo],s=round(s,6),p=b(np.round((V-lo)/s*65535).astype('<u2')),m=b(np.round(N*127).astype('i1')),i=b(Fc.astype('<u2').ravel()),w=b(np.c_[o,q8].astype('u1')),u=b(np.clip(np.round(U),0,255).astype('u1')),c=b(np.clip(np.round(C4),0,255).astype('u1')));assert len(V)<65536;print(nm,len(V),'vertici',len(Fc),'triangoli')
Wm=mezzi(w)
def due(m,keep): # due gruppi principali + bit "resta in vista anatomica"
    o=np.argsort(-m,1)[:,:2];q=np.take_along_axis(m,o,1);return np.c_[o[:,0]+32*(keep>.5),o[:,1],np.clip(q*255,0,255)]
half=lambda V,Fc:Fc[(V[Fc][:,:,0].mean(1)>1e-7)]
FL=R['fdl'][:3,3];af=nz(FL-R['fal'][:3,3])
fa_y=(va-FL)@af # >0 oltre il polso
# --- pantaloncini
pel=(va-R['pelvis'][:3,3])[:,1]
def coscia(P):Mt=R['thl'];q=(P*np.array([1,1,1])-Mt[:3,3])@Mt[:3,:3];return -q[:,1]
cs=coscia(np.c_[x,y,z]);WA,OR=.062,.205;in_=np.minimum(WA-pel,OR-cs);reg=(ex<.9)&(y>.6)&(y<1.2)&(np.abs(va[:,0])<.26)
arm=w[:,[BI[b+s] for b in('ua','fa','fd','ha','dl') for s in'lr']].sum(1)>.05;in_=np.where(arm,-1,in_)
sL=va.copy();it=26
fs_=half(va,Tr);
Sm=lisci(va,Tr,nv,it);buco=np.clip(np.sum((Sm-va)*na,1),0,.03);S=va+na*(buco*.9)[:,None];S=lisci(S,Tr,nv,3);Ns=normali(S,Tr)
pieg=.0011*np.sin(va[:,1]*90+va[:,0]*60+3*np.sin(va[:,2]*30))*sm(0,.1,cs)
S=S+Ns*(.0062+.0075*sm(.08,.21,cs)+pieg)[:,None];Ns=normali(S,Tr)
band=sm(.021,.0225,WA-pel+.0) # 0=fascia elastica
AoS=ao(S,Ns,trimesh.Trimesh(S,Tr,process=False));
bri=np.minimum(.03-pel,np.minimum(.045-cs-.35*np.clip(x-.05,0,1)*0,.075-x+.9*np.clip(pel,-.02,.05)))
At=np.c_[Wm,mus,(bri>0).astype(float),band,AoS,Ns]
fh=fs_[reg[fs_].all(1)];V2,F2,A2=taglia(S,fh,At,in_)
nb_=len(BONES);
# orlo rientrante
def bordo(Fc):
    e=np.concatenate([Fc[:,[0,1]],Fc[:,[1,2]],Fc[:,[2,0]]]);k=e[:,0]*10**6+e[:,1];r_=e[:,1]*10**6+e[:,0];return e[~np.isin(k,r_)]
e=bordo(F2);e=e[~((np.abs(V2[e[:,0],0])<1e-4)&(np.abs(V2[e[:,1],0])<1e-4))];ub,ix=np.unique(e,return_inverse=True);ix=ix.reshape(-1,2)+len(V2);inn=V2[ub]-A2[ub][:,-3:]*.012+np.where(V2[ub][:,1:2]>1,-.004,.006)*np.array([0,1,0]);V2=np.r_[V2,inn];A2=np.r_[A2,A2[ub]];A2[-len(ub):,-4]*=.35
F2=np.r_[F2,np.c_[e[:,1],e[:,0],ix[:,0]],np.c_[e[:,1],ix[:,0],ix[:,1]]]
V2=stagna(V2);col=np.where(A2[:,nb_+16:nb_+17]>.5,np.array([[1.,1,1]]),np.array([[8.,1.9,.9]]))
pack('panta',V2,A2[:,-3:],F2,A2[:,:nb_],due(A2[:,nb_:nb_+15],A2[:,nb_+15]),np.c_[np.clip(col*28,0,255),A2[:,-4]*255])
# --- pelle: corpo (senza mani e senza parti coperte), mano aperta, pugno
keep=((hd>.5)&(y>1.575-.35*np.clip(z-.05,0,.2)*0+.0)|(ex>.5)&(va[:,1]<1.4)).astype(float)
kh=np.where(y>1.4,sm(-.004,.004,y-(1.612-.22*np.clip(z-.02,-.1,.14))),np.where(x>.3,(fa_y*0+((np.c_[x,y,z]-FL)@af)>-.012),y<.165));keep=kh
cop=(in_>.03)&reg
U=due(mus,keep);C4=np.c_[np.clip(C*200,0,255),A*255]
H=half(va,Tr);isH=(fa_y[H]>-.035).all(1)&(va[H][:,:,1].max(1)<1.35)&(w[H].sum(2)>0).all(1)&(va[H][:,:,0].min(1)>.3)
Hc=H[~isH&~cop[H].all(1)]
for nm,V,N,f in(('corpo',va,na,Hc),('aperta',va,na,H[isH]),('pugno',vb,nb,H[isH])):
    P,f_,a=compatta(V,f,np.c_[N,Wm,U,C4]);pack(nm,stagna(P),a[:,:3],f_,a[:,3:3+nb_],a[:,3+nb_:7+nb_],a[:,7+nb_:])
# versione leggera per le miniature: maglia di base senza suddivisione
def leggero():
    vl,Fl,wl,*_=corpo(0,'aperta');vq=corpo(0,'pugno')[0];d,j=cKDTree(vo).query(vl);d2,j2=cKDTree(vp).query(vq);tl=tri(Fl);P=va[j];Pq=vb[j2];hh=half(P,tl);ih=(fa_y[j][hh]>-.03).all(1)&(P[hh][:,:,1].max(1)<1.35)&(P[hh][:,:,0].min(1)>.3)
    for nm,V,N,jj,f in(('corpoS',P,na,j,hh[~ih&~cop[j][hh].all(1)]),('apertaS',P,na,j,hh[ih]),('pugnoS',Pq,nb,j2,hh[ih])):
        p_,f_,a=compatta(V,f,np.c_[N[jj],Wm[jj],U[jj],C4[jj]]);pack(nm,stagna(p_),a[:,:3],f_,a[:,3:3+nb_],a[:,3+nb_:7+nb_],a[:,7+nb_:])
leggero()
# --- muscoli: via le parti mai visibili, coordinata delle fibre, tendini
Cq=[];kk=0;big=[];bf=[];k2=0;b2=[];f2=[]
for x_ in out:
    gg,nm,p,f,W=x_;s=np.minimum(p[:,0],1e-0)
    W=np.asarray(W);kp=np.where(p[:,1]<.5,p[:,1]>.135,np.where((p[:,0]>.3),((p-FL)@af)<.012,p[:,1]<1.66)).astype(bool);f=f[kp[f].all(1)]
    if len(f)==0:x_[3]=f;continue
    if p[f][:,:,0].min()<0:p,f,W=taglia(p,f,W,p[:,0]+0)
    else:p,f,W=compatta(p,f,W)
    x_[2],x_[3],x_[4]=p,f,W;big+=[p,p*X1];bf+=[f+kk,f[:,::-1]+kk+len(p)];kk+=2*len(p)
    if gg not in('dorsali','trapezio'):b2+=[p,p*X1];f2+=[f+k2,f[:,::-1]+k2+len(p)];k2+=2*len(p)
skin_f=Tr[(kh>.5)[Tr].all(1)];big.append(va-na*.001);bf.append(skin_f+kk);tut=trimesh.Trimesh(np.concatenate(big),np.concatenate(bf),process=False);ri=RI(tut);ri2=RI(trimesh.Trimesh(np.concatenate(b2),np.concatenate(f2),process=False));print('scena',len(tut.faces))
P_=[];N_=[];F_=[];W_=[];U_=[];kk=0;DIRF={'left external oblique':(-.55,-.8,.25),'left gluteus maximus':(.62,-.75,.1),'left gluteus medius':(.25,-.97,0),'left serratus anterior':(.3,.25,-.9),'left rectus abdominis':(0,1,0)}
UA=R['ual'];ins=(UA@np.r_[.0,-.055,.018,1])[:3];tub=(UA@np.r_[.014,-.135,.004,1])[:3];acr=np.array([.165,1.475,-.01])
FAN={'pectoralis major':ins,'latissimus':(UA@np.r_[-.01,-.04,.0,1])[:3],'trapezius':acr,'deltoid':tub}
TG=48000;tot=sum(len(x_[3]) for x_ in out if len(x_[3]))
for gg,nm,p,f,W in out:
    if len(f)<20:continue
    N=normali(p,f);a=np.zeros(len(p));rr=ri2 if gg in('lombari','osso') else ri
    for d in dirs:
        i=np.where(N@d>.05)[0];a[i]+=(N[i]@d)*(rr.intersects_first(p[i]+N[i]*.0006,np.tile(d,(len(i),1)))<0)
    a/=np.maximum((np.clip(N@dirs.T,0,None)).sum(1),1e-6)
    vis=a>.004;e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]])
    for _ in range(3 if gg!='osso' else 1):vis2=vis.copy();vis2[e[:,1]]|=vis[e[:,0]];vis2[e[:,0]]|=vis[e[:,1]];vis=vis2
    f=f[vis[f].any(1)]
    if len(f)<30:continue
    p,f,q=compatta(p,f,np.c_[W,a,N]);W,a,N=q[:,:nb_],q[:,nb_],q[:,nb_+1:]
    # fibre
    c=p.mean(0);uu,ss,vv=np.linalg.svd(p-c,full_matrices=0);nm_=N.mean(0);nm_=nm_/max(np.linalg.norm(nm_),1e-6) if np.linalg.norm(nm_)>.2 else vv[2];ax=vv[0]
    if nm in DIRF:ax=nz(np.array(DIRF[nm]))
    K=next((k for k_,k in FAN.items() if k_ in nm),None)
    if K is not None:
        e1=nz(c-K);nn=nz(nm_-e1*np.dot(nm_,e1));e2=np.cross(nn,e1);r0=np.linalg.norm(c-K);v_=np.arctan2((p-K)@e2,(p-K)@e1)*r0
    else:nn=nz(nm_-ax*np.dot(nm_,ax));e2=np.cross(nn,ax);v_=(p-c)@e2+.5*((p-c)@nn)
    v_=(v_-v_.min())*1000
    th=np.zeros(len(p));hit=ri.intersects_location(p-N*.0004,-N,multiple_hits=False);dd=np.full(len(p),.05);dd[hit[1]]=np.linalg.norm(hit[0]-(p-N*.0004)[hit[1]],axis=1)
    te=np.zeros(len(p));lim=gg in('bicipiti','tricipiti','avambracci','quadricipiti','femorali','polpacci','altro') and p[:,1].max()<1.5
    if lim:te=sm(.0062,.003,dd)
    if gg=='altro' and p[:,1].mean()<.6:te=np.maximum(te,sm(.27,.2,p[:,1]))
    if 'calcaneal' in nm:te[:]=1
    if 'latissimus' in nm:te=np.maximum(te,sm(.075,.045,p[:,0]+.35*np.clip(p[:,1]-1.13,0,1)))
    if 'trapezius' in nm:te=np.maximum(te,.9*sm(.012,.006,p[:,0]))
    if 'patella' in nm:gg='tendine'
    te=lisci(te,f,len(p),3);a=lisci(a,f,len(p),1)
    P_.append(p);N_.append(N);F_.append(f);W_.append(W);U_.append((gg,v_,te,a));print(gg,nm,len(f))
tot=sum(map(len,F_));rat=min(1,TG/tot);print('totale',tot,'riduzione',rat);fine=[]
for p,N,f,W,(gg,v_,te,a) in zip(P_,N_,F_,W_,U_):
    if len(f)*rat>40 and rat<1:
        pp,ff=fs.simplify(p.astype('f4'),f.astype('i4'),target_count=int(len(f)*rat*(1. if gg!='osso' else .6)));d,j=cKDTree(p).query(pp);p,f=np.asarray(pp,float),np.asarray(ff);N=normali(p,f);N=np.where((np.sum(N*N,1)>.5)[:,None],N*.6+_N[j]*.4 if 0 else N,0);W,v_,te,a=W[j],v_[j],te[j],a[j]
    b=np.abs(p[:,0])<3e-4;p[b,0]=0;fine.append((p,N,f,mezzi(W),np.c_[np.full(len(p),GI[gg]),np.clip(v_,0,255),te*255,np.sqrt(np.clip(a,0,1))*255]))
k=0;FF=[]
for q in fine:FF.append(q[2]+k);k+=len(q[0])
Pm=np.concatenate([q[0] for q in fine]);Um=np.concatenate([q[4] for q in fine]);Wq=np.concatenate([q[3] for q in fine]);Nq=np.concatenate([q[1] for q in fine]);Fq=np.concatenate(FF);o=np.argsort(np.where(Um[Fq[:,0],0]>14,99,Um[Fq[:,0],0]),kind='stable');Fq=Fq[o]
gr=Um[Fq[:,0],0].astype(int);dati_g=[[int((gr<i).sum()),int((gr==i).sum())] for i in range(15)]
pack('muscoli',Pm,Nq,Fq,Wq,Um,np.zeros((len(Pm),4)));dati['muscoli'].pop('c');dati['muscoli']['g']=dati_g
oc_=oc['l'];rest={b:[round(float(q),6) for q in R[b].T.ravel()] for b in BONES}
S_='/* Atleta anatomico, generato da strumenti/cuoci.py. Pelle: MakeHuman (CC0). Muscoli: BodyParts3D, (c) The Database Center for Life Science, CC BY-SA 2.1 JP. */\nconst CORPO='+json.dumps(dict(ossa=BONES,riposo=rest,occhio=[round(float(q),5) for q in eo],raggio=round(float(np.ptp(oc_,0).max()/2),5),m=dati),separators=(',',':'))+';\n'
open('/home/claude/app/corpo.js','w').write(S_);print(len(S_)//1024,'KB')
np.savez('/tmp/fin.npz',va=va,Tr=Tr,C=C,A=A,Pm=Pm,Fq=Fq,Um=Um,V2=V2,F2=F2,col=col,vb=vb)
