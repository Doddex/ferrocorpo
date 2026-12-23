from umano import *
from bp import leggi
from scipy.spatial import cKDTree
import scipy.sparse as sp,pickle
O=[(g,n,np.c_[v[:,0],v[:,2],-v[:,1]]/1000,f) for g,n,v,f in leggi()]
def sfera(p):
    A=np.c_[2*p,np.ones(len(p))];b=(p**2).sum(1);s=np.linalg.lstsq(A,b,rcond=None)[0];return s[:3]
D={n:v for g,n,v,f in O}
fe,hu,ti,ra,ul,ta=[D['left '+k] for k in('femur','humerus','tibia','radius','ulna','talus')]
t=fe[fe[:,1]>fe[:,1].max()-.045];H=sfera(t[t[:,0]<np.quantile(t[:,0],.35)])
c=fe[fe[:,1]<fe[:,1].min()+.035];K=np.array([(c[:,0].min()+c[:,0].max())/2,fe[:,1].min()+.022,np.quantile(c[:,2],.4)])
A=np.array([ta[:,0].mean(),ta[:,1].max()-.012,ti[ti[:,1]<ti[:,1].min()+.02][:,2].mean()])
t=hu[hu[:,1]>hu[:,1].max()-.045];S=sfera(t[t[:,0]<np.quantile(t[:,0],.5)]);
c=hu[hu[:,1]<hu[:,1].min()+.03];E=c.mean(0);C=c-c.mean(0);ax=np.linalg.svd(C,full_matrices=0)[2][0];ax*=np.sign(ax[0])
rw=ra[ra[:,1]<ra[:,1].min()+.02].mean(0);uw=ul[ul[:,1]<ul[:,1].min()+.02].mean(0);W=(rw*.6+uw*.4)
print('anca',H.round(3),'ginocchio',K.round(3),'caviglia',A.round(3),'spalla',S.round(3),'gomito',E.round(3),'polso',W.round(3),'asse',ax.round(2),'rad-ulna',(rw-uw).round(3))
v,F,w,R,Tm,oc,Vm,G=corpo(1);Tr=tri(F);w=w/w.sum(1,keepdims=True)
B=giunti(Vm)
# scala verticale del tronco: anca->1.0, spalla->1.44
ky=.44/(S[1]-H[1]);kx=(.185-.025)/(S[0]-.0);kx=1.06;kz=1.06;
ya=1-ky*H[1];AF=np.diag([kx,ky,kz,1.]);AF[1,3]=ya;AF[2,3]=-kz*H[2]
TB={b:AF.copy() for b in BONES}
# profondità: allinea il centro del tronco alla pelle
def fr(p,d,f):return base(p,d,f)
s0,e0,w0=R['ual'][:3,3],R['fal'][:3,3],R['fdl'][:3,3];front=np.cross(ax,(S-E)/np.linalg.norm(S-E));front*=np.sign(front[2])
pal=np.cross(rw-uw,nz(E-W));pal=pal*np.sign(pal[2])
M={'ual':fr(S,E-S,front),'fal':fr(E,W-E,front),'fdl':fr(W,W-E,pal),'thl':fr(H,K-H,np.array([0,0,1.])),'shl':fr(K,A-K,np.array([0,0,1.])),'ftl':fr(A,np.array([0,-1.,0]),np.array([.15,0,1.]))}
RR=dict(R);RR['fdl']=base(w0,w0-e0,R['hal'][:3,2]);X_=R['shl'][:3,3]
L={'ual':(.29/np.linalg.norm(E-S),1.12),'fal':(.27/np.linalg.norm(W-E),1.1),'fdl':(.27/np.linalg.norm(W-E),1.1),'thl':(.43/np.linalg.norm(K-H),1.06),'shl':(.43/np.linalg.norm(A-K),1.06),'ftl':(1.08,1.05)}
print({k:np.round(x,3) for k,x in L.items()},'ky',ky)
for k,(l,q) in L.items():TB[k]=RR[k]@np.diag([q,l,q,1])@np.linalg.inv(M[k])
sc=AF@np.r_[S,1];TB['cll']=tr(R['ual'][:3,3]-sc[:3])@AF
print('spalla tronco',sc.round(3))
TB['nek']=tr((0,.05,.02))@AF;TB['head']=tr((0,.1,.04))@AF;TB['dll']=TB['ual'];TB['hpl']=TB['thl'];TB['tol']=TB['ftl'];TB['hal']=TB['fdl']
left=v[:,0]>-1e-6
nr=[BI[b] for b in BONES if b[-1]=='r' and b!='']
Ti={b:np.linalg.inv(TB[b]) if b[-1]!='r' else np.eye(4) for b in BONES}
wl=w.copy();sk=deforma(v,wl,Ti)  # pelle nella posa dei dati anatomici
AL={'petto':['chest','cll','dll','ual'],'dorsali':['pelvis','abd','chest','cll','dll','ual'],'trapezio':['abd','chest','cll','nek','head'],'spalle':['chest','cll','dll','ual'],'bicipiti':['cll','dll','ual','fal'],'tricipiti':['cll','dll','ual','fal'],'avambracci':['ual','fal','fdl','hal'],'addome':['pelvis','abd','chest'],'obliqui':['pelvis','abd','chest'],'lombari':['pelvis','abd','chest'],'glutei':['pelvis','hpl','thl'],'quadricipiti':['pelvis','hpl','thl','shl'],'femorali':['pelvis','hpl','thl','shl'],'polpacci':['thl','shl','ftl'],'adduttori':['pelvis','hpl','thl','shl'],'altro':['chest','cll','nek','head','thl','shl','ftl','tol','pelvis','abd'],'tendine':['pelvis','abd','chest','hpl','thl','shl'],'osso':BONES}
OS={'left clavicle':'cll','left scapula':'cll','left humerus':'ual','left ulna':'fal','left radius':'fdl','left femur':'thl','left tibia':'shl','left fibula':'shl','left patella':'thl','left calcaneus':'ftl','left talus':'ftl','sacrum':'pelvis','left hip bone':'pelvis'}
Ns=normali(sk,Tr)
def lisci(W,f,n,it,k=.5):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);A_=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)).tocsr();A_.data[:]=1;d=np.maximum(np.asarray(A_.sum(1)).ravel(),1);A_=sp.diags(1/d)@A_
    for _ in range(it):W=W*(1-k)+(A_@W)*k
    return W
FUORI={'left scalenus medius','left scalenus anterior','left scalenus posterior','left iliopsoas','left psoas major','left iliacus','left subclavius','left supinator','left flexor digitorum profundus','left flexor pollicis longus','left tibialis posterior','left quadratus lumborum','left multifidus','left supraspinatus'}
out=[];hT=cKDTree(hu)
import time;t0=time.time()
for g,n,p,f in O:
    if n in FUORI:continue
    al=[BI[b] for b in AL[g]]
    if g=='osso':
        W_=np.zeros((len(p),len(BONES)));b=OS.get(n)
        if b:W_[:,BI[b]]=1
        elif 'rib' in n or 'stern' in n or 'process' in n:W_[:,BI['chest']]=1
        else:
            y=(AF@np.c_[p,np.ones(len(p))].T)[1].mean();b='pelvis' if y<1.06 else 'abd' if y<1.2 else 'chest' if y<1.5 else 'nek';W_[:,BI[b]]=1
        ff=f
    else:
        ok=left&(w[:,al].sum(1)>.6);idx=np.where(ok)[0];d,j=cKDTree(sk[idx]).query(p,k=6);W_=w[idx[j]];q=1/(d+.004)**2;W_=(W_*q[...,None]).sum(1);W0=np.zeros_like(W_);W0[:,al]=W_[:,al];W_=W0/np.maximum(W0.sum(1,keepdims=True),1e-9);
        SC={'left infraspinatus muscle','left teres minor','left teres major'}
        if g in('petto','dorsali') or n in SC or n=='left pectoralis minor':
            dh,_=hT.query(p);r0,r1=(.012,.05) if n in SC else (.02,.09) if g=='petto' else (.015,.06);a=np.clip((r1-dh)/(r1-r0),0,1)*(p[:,1]>1.12);a=a*a*(3-2*a)
            tr_=[BI[b] for b in('pelvis','abd','chest')];ok2=left&(w[:,tr_].sum(1)>.7);i2=np.where(ok2)[0];d,j=cKDTree(sk[i2]).query(p,k=6);q=1/(d+.004)**2;Wt=(w[i2[j]]*q[...,None]).sum(1);Wz=np.zeros_like(Wt);Wz[:,tr_]=Wt[:,tr_];Wz/=Wz.sum(1,keepdims=True)
            if n in SC:Wz*=.25;Wz[:,BI['cll']]+=.75
            Wz=Wz*(1-a)[:,None];Wz[:,BI['cll']]+=a*(1-a);Wz[:,BI['dll']]+=a*a;W_=Wz/Wz.sum(1,keepdims=True)
        W_=lisci(W_,f,len(p),60)
    pr=deforma(p,W_,TB);out.append((g,n,pr,f,W_))
print(time.time()-t0,'s');pickle.dump((out,v,F,w,R,oc),open('/tmp/m1.pkl','wb'))
