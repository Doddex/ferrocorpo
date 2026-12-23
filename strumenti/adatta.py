from umano import *
from muscoli_u import lisci
import pickle
from scipy.spatial import cKDTree
out,v,F,w,R,oc=pickle.load(open('/tmp/m1.pkl','rb'));Tr=tri(F);n=normali(v,Tr);w=w/w.sum(1,keepdims=True)
# toglie l'aponeurosi dell'obliquo sopra il retto, così gli addominali si vedono
D={x[1]:x for x in out};ra=cKDTree(D['left rectus abdominis'][2])
def taglia(p,f,W,keep):
    ff=f[keep[f].all(1)];u,ix=np.unique(ff,return_inverse=True);return p[u],ix.reshape(-1,3),W[u]
g,nm,p,f,W=D['left external oblique'];d,_=ra.query(p);D['left external oblique']=(g,nm,*taglia(p,f,W,(d>.011)&(p[:,0]>.03)))
out=[list(D[x[1]]) for x in out if x[1] not in('left calcaneus','left talus')]
# decima, liscia le scalettature della tomografia
import fast_simplification as fs
from collections import defaultdict
def taubin(p,f,it=14):
    for i in range(it):p=lisci(p,f,len(p),1,.55);p=lisci(p,f,len(p),1,-.57)
    return p
for x in out:
    if len(x[3])<400:continue
    p0,W0=x[2],x[4];q=taubin(p0,x[3],10 if x[0]!='osso' else 3);ar=.5*np.linalg.norm(np.cross(q[x[3][:,1]]-q[x[3][:,0]],q[x[3][:,2]]-q[x[3][:,0]]),axis=1).sum();tg=int(min(len(x[3]),max(500,ar/(6.5e-6 if x[0]!='osso' else 2e-5))))
    if tg<len(x[3]):pp,ff=fs.simplify(q.astype('f4'),x[3].astype('i4'),target_count=tg);d,j=cKDTree(q).query(pp);x[2],x[3],x[4]=np.asarray(pp,float),np.asarray(ff),W0[j]
    else:x[2]=q
print('triangoli muscoli',sum(len(x[3]) for x in out))
su=np.where((v[:,0]>-1e-6)&(w[:,[BI[b] for b in('head','hal','ftl','tol')]].sum(1)<.35))[0]
def misura():
    P=np.concatenate([x[2] for x in out if x[0]!='osso' or 'stern' in x[1] or 'clav' in x[1] or 'patella' in x[1] or 'tibia' in x[1]]);t=cKDTree(P);g=np.full(len(v),np.nan);left=su.copy()
    for q in np.arange(.05,-.06,-.002):
        if not len(left):break
        d,_=t.query(v[left]+n[left]*q,distance_upper_bound=.0032);h=np.isfinite(d);g[left[h]]=q;left=left[~h]
    return g
def diffondi(g,it):
    ok=np.isfinite(g);a=np.where(ok,g,0.);b=ok.astype(float)+1e-6;M=lisci(np.c_[a,b],Tr,len(v),it);return M[:,0]/M[:,1]
for giro,(it,m) in enumerate(((200,.0035),(60,.0035),(20,.003))):
    g=misura();ok=np.isfinite(g);print('scarto medio mm',np.nanmean(g)*1e3,'p5/95',np.nanpercentile(g,[5,95])*1e3,'coperti',ok[su].mean())
    G=diffondi(np.clip(g,-.045,.045),it);T=cKDTree(v)
    for x in out:
        d,j=T.query(x[2],k=8);q=1/(d+.004)**2;q/=q.sum(1,keepdims=True);dv=-(G[j]+m)[...,None]*n[j];dv=(dv*q[...,None]).sum(1);s=np.sum((x[2]-(v[j]*q[...,None]).sum(1))*(n[j]*q[...,None]).sum(1),1);k=np.clip(1+(s+.01)/.07,.15,1);x[2]=x[2]+dv*k[:,None]
g=misura();print(np.nanpercentile(g,[5,50,95])*1e3)
pickle.dump((out,v,F,w,R,oc,g),open('/tmp/m2.pkl','wb'))
